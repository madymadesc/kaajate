import { toast, confirmation, escapeHtml, formatMoney, formatNumber, todayStr } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { openDetail, askText } from "../utils/detail.js";
import { paged, renderMore } from "../utils/more.js";
import { takePending } from "../utils/pending.js";

const $ = (id) => document.getElementById(id);
const effect = (t) => (t.kind === "depot" ? 1 : -1) * (Number(t.amount) || 0);
const dayLabel = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("fr-FR") : "Sans date");

export class EpargneModule {
    constructor() {
        this.selected = null;
        this.search = "";
        this.editingId = null;
        this.onPulled = () => this.refresh();
        this.setupEvents();
        this.refresh();
        window.addEventListener("kaajate:pulled", this.onPulled);
        const p = takePending("epargne");
        if (p) dbGet("epargne", p.id).then(t => { if (t) this.openForm(t); });
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }
    onBack() { if (!this.selected) return false; this.selected = null; this.refresh(); return true; }

    async groups() {
        const map = {};
        (await dbAll("epargne")).forEach(t => {
            const key = t.client.trim().toLowerCase();
            const g = map[key] || (map[key] = { name: t.client.trim(), txs: [], balance: 0, deposits: 0, withdrawals: 0, last: "" });
            g.txs.push(t);
            g.balance += effect(t);
            if (t.kind === "depot") g.deposits += t.amount; else g.withdrawals += t.amount;
            if ((t.date || "") > g.last) g.last = t.date || "";
        });
        return Object.keys(map).map(k => map[k]).sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    }

    async refresh() {
        const groups = await this.groups();
        $("ep-main").classList.toggle("hidden", !!this.selected);
        $("ep-detail").classList.toggle("hidden", !this.selected);
        if (this.selected) {
            const g = groups.find(x => x.name.toLowerCase() === this.selected.toLowerCase());
            if (!g) { this.selected = null; this.refresh(); return; }
            this.renderDetail(g);
        } else this.renderMain(groups);
    }

    renderMain(groups) {
        $("ep-total").textContent = formatMoney(groups.reduce((s, g) => s + g.balance, 0));
        $("ep-label").textContent = `Épargne détenue · ${groups.length} client${groups.length > 1 ? "s" : ""}`;
        const f = this.search.toLowerCase();
        const found = groups.filter(g => g.name.toLowerCase().includes(f));
        const list = $("ep-list");
        list.innerHTML = found.length ? "" : `<div class="empty-state">Aucune épargne.<br/>Touchez + pour enregistrer un dépôt.</div>`;
        paged(this, found, this.search).forEach(g => {
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.client = g.name;
            item.innerHTML = `
              <div class="op-icon"><i class="fas fa-piggy-bank"></i></div>
              <div class="item-main"><div class="item-title">${escapeHtml(g.name)}</div>
                <div class="item-sub">Dernière opération : ${dayLabel(g.last)}</div></div>
              <div class="item-right ${g.balance > 0 ? "in" : "neutral"}">${formatNumber(g.balance)}</div>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.refresh());
    }

    renderDetail(g) {
        $("ep-client-name").textContent = g.name;
        $("ep-balance").textContent = formatMoney(g.balance);
        $("ep-hero-sub").textContent = `Déposé ${formatMoney(g.deposits)} · Retiré ${formatMoney(g.withdrawals)}`;
        $("ep-withdraw").classList.toggle("hidden", g.balance <= 0);
        const list = $("ep-history");
        list.innerHTML = "";
        g.txs.sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt).forEach(t => {
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.id = t.id;
            item.innerHTML = `
              <div class="op-icon ${t.kind === "depot" ? "" : "out"}"><i class="fas fa-arrow-${t.kind === "depot" ? "down" : "up"}"></i></div>
              <div class="item-main"><div class="item-title">${t.kind === "depot" ? "Dépôt" : "Retrait"}</div>
                <div class="item-sub">${dayLabel(t.date)}${t.note ? " · " + escapeHtml(t.note) : ""}</div></div>
              <div class="item-right ${t.kind === "depot" ? "in" : "out"}">${t.kind === "depot" ? "+" : "−"}${formatNumber(t.amount)}</div>`;
            list.appendChild(item);
        });
    }

    /* ---- formulaire ---- */
    async balanceOf(client, excludeId) {
        return (await dbAll("epargne")).filter(t => t.client.trim().toLowerCase() === client.trim().toLowerCase() && t.id !== excludeId)
            .reduce((s, t) => s + effect(t), 0);
    }

    async openForm(tx, kind = "depot", client = "") {
        this.editingId = tx ? tx.id : null;
        $("ep-form-title").textContent = tx ? "Modifier l'opération" : kind === "depot" ? "Nouveau dépôt" : "Nouveau retrait";
        $("ep-kind").value = tx ? tx.kind : kind;
        $("ep-client").value = tx ? tx.client : client;
        $("ep-amount").value = tx ? tx.amount : "";
        $("ep-date").value = tx ? tx.date || "" : todayStr();
        $("ep-note").value = tx ? tx.note || "" : "";
        const names = new Set((await this.groups()).map(g => g.name));
        (await dbAll("clients")).forEach(c => names.add(c.name));
        $("ep-clients").innerHTML = Array.from(names).map(n => `<option value="${escapeHtml(n)}"></option>`).join("");
        this.updateInfo();
        $("ep-form").classList.remove("hidden");
    }

    async updateInfo() {
        const client = $("ep-client").value.trim();
        if (!client) { $("ep-info").textContent = ""; return; }
        const bal = await this.balanceOf(client, this.editingId);
        $("ep-info").textContent = `Solde actuel : ${formatMoney(bal)}`;
    }

    async save() {
        const kind = $("ep-kind").value, client = $("ep-client").value.trim();
        const amount = Math.round(parseFloat($("ep-amount").value));
        if (!client || isNaN(amount) || amount <= 0) { toast("Client et montant (supérieur à 0) requis", 3000, "error"); return; }
        const bal = await this.balanceOf(client, this.editingId);
        if (kind === "retrait" && amount > bal) { toast(`Retrait impossible : solde disponible ${formatMoney(bal)}`, 4000, "error"); return; }
        const known = (await this.groups()).find(g => g.name.toLowerCase() === client.toLowerCase());
        const existing = this.editingId ? await dbGet("epargne", this.editingId) : null;
        await dbPut("epargne", Object.assign({}, existing || {}, { client: known ? known.name : client, kind, amount, date: $("ep-date").value, note: $("ep-note").value.trim() }));
        $("ep-form").classList.add("hidden");
        toast(kind === "depot" ? "Dépôt enregistré" : "Retrait enregistré", 2500, "success");
        if (this.selected) this.selected = known ? known.name : client;
        this.refresh();
    }

    async removeTx(id) {
        const t = await dbGet("epargne", id);
        if (!t) return;
        // supprimer un dépôt ne doit pas rendre le solde négatif
        if (t.kind === "depot" && (await this.balanceOf(t.client, id)) < 0) { toast("Supprimez d'abord les retraits qui dépendent de ce dépôt", 4000, "error"); return; }
        confirmation("Supprimer cette opération ?", async () => { await dbDelete("epargne", id); toast("Opération supprimée", 2500, "info"); this.refresh(); });
    }

    async showTx(id) {
        const t = await dbGet("epargne", id);
        if (!t) return;
        openDetail({ title: t.kind === "depot" ? "Dépôt" : "Retrait", rows: [["Client", t.client], ["Montant", formatMoney(t.amount)], ["Date", dayLabel(t.date)], ["Note", t.note]],
            onEdit: () => this.openForm(t), onDelete: () => this.removeTx(id) });
    }

    setupEvents() {
        enableSwipe($("ep-list"), {
            item: ".item",
            onTap: (el) => { this.selected = el.dataset.client; this.refresh(); },
            onEdit: (el) => askText({ title: "Renommer le client", label: "Nom du client", value: el.dataset.client, onOk: async (name) => {
                for (const t of (await dbAll("epargne")).filter(x => x.client.trim().toLowerCase() === el.dataset.client.toLowerCase())) await dbPut("epargne", Object.assign({}, t, { client: name }));
                toast("Client renommé", 2500, "success"); this.refresh();
            } }),
            onDelete: (el) => confirmation(`Supprimer toute l'épargne de ${el.dataset.client} ?`, async () => {
                await dbDelete("epargne", (await dbAll("epargne")).filter(t => t.client.trim().toLowerCase() === el.dataset.client.toLowerCase()).map(t => t.id));
                toast("Épargne supprimée", 2500, "info"); this.refresh();
            })
        });
        enableSwipe($("ep-history"), {
            item: ".item",
            onTap: (el) => this.showTx(el.dataset.id),
            onEdit: async (el) => this.openForm(await dbGet("epargne", el.dataset.id)),
            onDelete: (el) => this.removeTx(el.dataset.id)
        });
        $("ep-search").addEventListener("input", (e) => { this.search = e.target.value; this.refresh(); });
        $("ep-add").addEventListener("click", () => this.openForm(null, "depot"));
        $("ep-back").addEventListener("click", () => this.onBack());
        $("ep-deposit").addEventListener("click", () => this.openForm(null, "depot", this.selected));
        $("ep-withdraw").addEventListener("click", () => this.openForm(null, "retrait", this.selected));
        $("ep-form-close").addEventListener("click", () => $("ep-form").classList.add("hidden"));
        $("ep-client").addEventListener("input", () => this.updateInfo());
        $("ep-save").addEventListener("click", () => this.save());
    }
}
