import { toast, confirmation, escapeHtml, formatNumber, todayStr, navigateTo, getDocSettings } from "../utils/utils.js";
import { dbAll, dbAllRaw, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { nextReference, getDefaultEntete, computeTotals } from "../documents/docdata.js";
import { enableSwipe } from "../utils/swipe.js";
import { openScanner } from "../utils/scanner.js";
import { paged, renderMore } from "../utils/more.js";

const $ = (id) => document.getElementById(id);
const CUR = "FCFA";
const PAY = { especes: "Espèces", mobile: "Mobile Money", credit: "À crédit" };

export class VenteModule {
    constructor() {
        this.viewId = null;
        this.filter = "";
        this.onPulled = () => this.renderList();
        this.setupEvents();
        this.renderList();
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }

    /* ---------- Liste ---------- */
    async renderList() {
        const list = $("v-list");
        if (!list) return;
        const period = $("v-period").value;
        const today = todayStr();
        const weekAgo = new Date(Date.now() - 6 * 86400000);
        const inPeriod = (v) => period === "all" || (period === "today" ? v.date === today : new Date(v.date + "T00:00:00") >= new Date(weekAgo.getFullYear(), weekAgo.getMonth(), weekAgo.getDate()));
        const f = this.filter.toLowerCase();

        const ventes = (await dbAll("ventes")).filter(inPeriod)
            .filter(v => (v.client || "").toLowerCase().includes(f) || v.number.toLowerCase().includes(f))
            .sort((a, b) => b.createdAt - a.createdAt);
        $("v-label").textContent = `${{ today: "Ventes du jour", week: "Ventes des 7 jours", all: "Toutes les ventes" }[period]} · ${ventes.length}`;
        $("v-total").textContent = formatNumber(ventes.reduce((s, v) => s + v.total, 0)) + " " + CUR;

        list.innerHTML = ventes.length ? "" : `<div class="empty-state">Aucune vente.<br/>Touchez + pour enregistrer une vente.</div>`;
        paged(this, ventes, period + "|" + this.filter).forEach(v => {
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.id = v.id;
            item.innerHTML = `
              <div class="item-main">
                <div class="item-title">${escapeHtml(v.client || "Client de passage")}</div>
                <div class="item-sub">${escapeHtml(v.number)} · ${new Date(v.date + "T00:00:00").toLocaleDateString("fr-FR")} · ${v.items.length} article(s)</div>
                <div class="item-sub"><span class="badge ${v.paiement === "credit" ? "badge-warn" : ""}">${PAY[v.paiement]}</span></div>
              </div>
              <div class="item-right">${formatNumber(v.total)} ${CUR}</div>`;
            list.appendChild(item);
        });
        renderMore(this, list, ventes.length, () => this.renderList());
    }

    setupEvents() {
        enableSwipe($("v-list"), { item: ".item", onTap: (el) => this.showView(el.dataset.id), onDelete: (el) => this.cancelSale(el.dataset.id) });
        $("v-period").addEventListener("change", () => this.renderList());
        $("v-search").addEventListener("input", (e) => { this.filter = e.target.value; this.renderList(); });
        $("v-add").addEventListener("click", () => this.openForm());
        $("v-close").addEventListener("click", () => $("v-form").classList.add("hidden"));
        $("v-view-close").addEventListener("click", () => $("v-view").classList.add("hidden"));
        $("v-find").addEventListener("input", () => this.searchProducts());
        // Lecteur USB / Bluetooth : le code est tapé puis validé par Entrée
        $("v-find").addEventListener("keydown", async (e) => {
            if (e.key !== "Enter") return;
            const msg = await this.addByBarcode($("v-find").value.trim());
            if (msg.startsWith("Code inconnu")) toast(msg, 2500, "warning"); else { $("v-find").value = ""; this.searchProducts(); }
        });
        $("v-scan").addEventListener("click", () => openScanner({
            title: "Scanner les articles", continuous: true, onCode: (code) => this.addByBarcode(code)
        }));
        $("v-free").addEventListener("click", () => this.addLine({ name: "", qty: 1, price: "" }));
        $("v-pay").addEventListener("change", () => this.updateTotal());
        $("v-remise").addEventListener("input", () => this.updateTotal());
        $("v-save").addEventListener("click", () => this.save());
        $("v-receipt").addEventListener("click", () => this.createReceipt());
        $("v-cancel").addEventListener("click", () => this.cancelSale());

        $("v-results").addEventListener("click", (e) => {
            const row = e.target.closest("[data-pid]");
            if (!row) return;
            this.addProduct(row.dataset.pid);
        });
        $("v-cart").addEventListener("input", () => this.updateTotal());
        $("v-cart").addEventListener("click", (e) => {
            const line = e.target.closest(".doc-line");
            if (!line) return;
            if (e.target.closest("[data-rm]")) { line.remove(); this.updateTotal(); }
            const step = e.target.closest("[data-step]");
            if (step) {
                const q = line.querySelector(".c-qty");
                q.value = Math.max(1, (parseInt(q.value) || 1) + Number(step.dataset.step));
                this.updateTotal();
            }
        });
    }

    /* ---------- Panier ---------- */
    async openForm() {
        $("v-client").value = "";
        $("v-find").value = "";
        $("v-results").innerHTML = "";
        $("v-cart").innerHTML = "";
        $("v-remise").value = "";
        $("v-pay").value = "especes";
        $("v-coffre").checked = false;
        $("v-clients").innerHTML = (await dbAll("clients")).map(c => `<option value="${escapeHtml(c.name)}"></option>`).join("");
        this.updateTotal();
        $("v-form").classList.remove("hidden");
        this.searchProducts();
    }

    async searchProducts() {
        const q = $("v-find").value.trim().toLowerCase();
        const prods = (await dbAll("produits")).filter(p => p.name.toLowerCase().includes(q) || (p.barcode || "").includes(q)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 6);
        $("v-results").innerHTML = prods.length ? prods.map(p => `
          <div class="item mini" data-pid="${p.id}">
            <div class="item-main"><div class="item-title">${escapeHtml(p.name)}</div><div class="item-sub">Stock : ${p.stock}</div></div>
            <div class="item-right">${formatNumber(p.price)} ${CUR}</div>
          </div>`).join("") : `<div class="item-sub">Aucun produit. Ajoutez-en dans « Produits » ou utilisez un article libre.</div>`;
    }

    /** Ajoute au panier le produit correspondant au code ; renvoie un message d'état */
    async addByBarcode(code) {
        const p = (await dbAll("produits")).find(x => x.barcode === code);
        if (!p) return `Code inconnu : ${code}`;
        if (p.stock <= 0) return `Rupture de stock : ${p.name}`;
        await this.addProduct(p.id);
        return `${p.name} ajouté au panier`;
    }

    async addProduct(pid) {
        const p = await dbGet("produits", pid);
        if (!p) return;
        const existing = Array.from($("v-cart").querySelectorAll(".doc-line")).find(l => l.dataset.pid === pid);
        if (existing) { const q = existing.querySelector(".c-qty"); q.value = (parseInt(q.value) || 0) + 1; }
        else this.addLine({ pid, name: p.name, qty: 1, price: p.price });
        this.updateTotal();
    }

    addLine(l) {
        const row = document.createElement("div");
        row.className = "doc-line cart-line";
        if (l.pid) row.dataset.pid = l.pid;
        row.innerHTML = `
          <input class="input c-name" placeholder="Article" ${l.pid ? "readonly" : ""} />
          <div class="stepper"><button type="button" data-step="-1">−</button><input class="input c-qty" type="number" min="1" inputmode="numeric" /><button type="button" data-step="1">+</button></div>
          <input class="input c-price" type="number" min="0" inputmode="numeric" placeholder="Prix" />
          <i class="fas fa-times" data-rm title="Retirer"></i>`;
        row.querySelector(".c-name").value = l.name;
        row.querySelector(".c-qty").value = l.qty;
        row.querySelector(".c-price").value = l.price;
        $("v-cart").appendChild(row);
        this.updateTotal();
    }

    readCart() {
        return Array.from($("v-cart").querySelectorAll(".doc-line")).map(r => ({
            pid: r.dataset.pid || "", name: r.querySelector(".c-name").value.trim(),
            qty: parseInt(r.querySelector(".c-qty").value) || 0, price: parseFloat(r.querySelector(".c-price").value) || 0
        })).filter(l => l.name && l.qty > 0);
    }

    totals() {
        const items = this.readCart();
        const sub = items.reduce((s, l) => s + l.qty * l.price, 0);
        const remise = Math.min(sub, parseFloat($("v-remise").value) || 0);
        return { items, sub, remise, total: Math.round(sub - remise) };
    }

    updateTotal() {
        $("v-sum").textContent = formatNumber(this.totals().total) + " " + CUR;
        $("v-coffre-row").classList.toggle("hidden", $("v-pay").value !== "especes");
    }

    /* ---------- Enregistrement ---------- */
    async save() {
        const { items, remise, total } = this.totals();
        if (!items.length) { toast("Le panier est vide", 3000, "error"); return; }
        const pay = $("v-pay").value;
        const client = $("v-client").value.trim();
        if (pay === "credit" && !client) { toast("Indiquez le nom du client pour une vente à crédit", 3500, "error"); return; }

        // Contrôle du stock avant toute écriture
        const prods = {};
        for (const l of items.filter(i => i.pid)) {
            const p = prods[l.pid] || (prods[l.pid] = await dbGet("produits", l.pid));
            const wanted = items.filter(i => i.pid === l.pid).reduce((s, i) => s + i.qty, 0);
            if (!p || p.stock < wanted) { toast(`Stock insuffisant : ${l.name} (${p ? p.stock : 0} disponible)`, 4000, "error"); return; }
        }

        const date = todayStr();
        const d = new Date(), p2 = (x) => String(x).padStart(2, "0");
        const day = `${p2(d.getDate())}${p2(d.getMonth() + 1)}${String(d.getFullYear()).slice(-2)}`;
        const seq = (await dbAllRaw("ventes")).filter(v => v.number.includes(`.${day}.`)).length + 1;
        const number = `V.${day}.${p2(seq)}`;

        const vente = { number, date, client, items, remise, total, paiement: pay };

        for (const pid of Object.keys(prods)) {
            const sold = items.filter(i => i.pid === pid).reduce((s, i) => s + i.qty, 0);
            await dbPut("produits", Object.assign({}, prods[pid], { stock: prods[pid].stock - sold }));
        }
        if (pay === "credit") {
            vente.impayeId = (await dbPut("impayes", { client, amount: total, date, reason: `Vente ${number}` })).id;
        } else {
            vente.caId = (await dbPut("ca", { label: `Vente ${number}`, amount: total, date })).id;
            if (pay === "especes" && $("v-coffre").checked) {
                vente.coffreId = (await dbPut("coffre", { kind: "entree", amount: total, label: `Vente ${number}`, date })).id;
            }
        }
        const saved = await dbPut("ventes", vente);
        $("v-form").classList.add("hidden");
        toast(`Vente ${number} enregistrée`, 3000, "success");
        await this.renderList();
        this.showView(saved.id);
    }

    /* ---------- Détail ---------- */
    async showView(id) {
        const v = await dbGet("ventes", id);
        if (!v) return;
        this.viewId = id;
        $("v-detail").innerHTML = `
          <h3>${escapeHtml(v.number)}</h3>
          <p class="item-sub">${new Date(v.date + "T00:00:00").toLocaleDateString("fr-FR")} · ${escapeHtml(v.client || "Client de passage")} · ${PAY[v.paiement]}</p>
          <table class="doc-table">
            <thead><tr><th>Article</th><th class="num">Qté</th><th class="num">Total</th></tr></thead>
            <tbody>${v.items.map(l => `<tr><td>${escapeHtml(l.name)}</td><td class="num">${l.qty}</td><td class="num">${formatNumber(l.qty * l.price)}</td></tr>`).join("")}</tbody>
          </table>
          ${v.remise ? `<p class="item-sub">Remise : −${formatNumber(v.remise)} ${CUR}</p>` : ""}
          <div class="doc-total"><span>Total</span><span>${formatNumber(v.total)} ${CUR}</span></div>`;
        $("v-view").classList.remove("hidden");
    }

    async createReceipt() {
        const v = await dbGet("ventes", this.viewId);
        if (!v) return;
        const rate = getDocSettings().tvaRate;
        const articles = v.items.map(l => ({ description: l.name, quantite: l.qty, prixHT: l.price }));
        const extraLines = v.remise ? [{ type: "remise", montant: -v.remise }] : [];
        const entete = await getDefaultEntete();
        await dbPut("documents", Object.assign({
            type: "recu", groupe: "defaut", typeRecu: "Vente", isISAGO: false, client: v.client || "Client de passage",
            date: v.date, reference: await nextReference("recu"), enteteId: entete ? entete.id : "",
            articles, extraLines, tvaEnabled: false, tvaRate: 0
        }, computeTotals(articles, extraLines, false, rate)));
        $("v-view").classList.add("hidden");
        toast("Reçu créé : ouvrez « Reçu » pour l'imprimer", 3500, "success");
        navigateTo("recu");
    }

    cancelSale(id = this.viewId) {
        confirmation("Annuler cette vente ? Le stock sera remis et les écritures liées supprimées.", async () => {
            const v = await dbGet("ventes", id);
            if (!v) return;
            for (const l of v.items.filter(i => i.pid)) {
                const p = await dbGet("produits", l.pid);
                if (p && !p.deleted) await dbPut("produits", Object.assign({}, p, { stock: p.stock + l.qty }));
            }
            if (v.caId) await dbDelete("ca", v.caId);
            if (v.impayeId) {
                const debt = await dbGet("impayes", v.impayeId);
                for (const p of (debt && debt.payments) || []) if (p.caId) await dbDelete("ca", p.caId);
                await dbDelete("impayes", v.impayeId);
            }
            if (v.coffreId) await dbDelete("coffre", v.coffreId);
            await dbDelete("ventes", v.id);
            $("v-view").classList.add("hidden");
            toast("Vente annulée", 2500, "info");
            this.renderList();
        });
    }
}
