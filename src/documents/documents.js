import { toast, confirmation, escapeHtml, formatNumber, todayStr, getDocSettings, navigateTo } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { TYPES, EXTRA_LINES, signedExtra, nextReference, getEntetes, getDefaultEntete, computeTotals, normalizeDoc } from "./docdata.js";
import { GROUPS, renderGroupFields, readGroupValues, validateGroup, groupTotal, buildGroupDoc, quickFillFields } from "./recu-groups.js";
import { PrintPreview } from "./print.js";
import { enableSwipe } from "../utils/swipe.js";
import { paged, renderMore } from "../utils/more.js";

const $ = (id) => document.getElementById(id);
const CUR = "FCFA";

export class DocumentsModule {
    constructor(type) {
        this.type = type;
        this.cfg = TYPES[type];
        this.editing = null;      // document en cours de modification
        this.filter = "";
        this.docs = [];
        this.entetes = [];
        this.preview = new PrintPreview();
        this.onPulled = () => this.renderList();
        $("doc-title").textContent = this.cfg.title;
        this.setupEvents();
        this.renderList();
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() {
        window.removeEventListener("kaajate:pulled", this.onPulled);
        const modal = document.getElementById("print-modal");
        if (modal) modal.remove();
    }

    /* ---------------- Liste ---------------- */
    async renderList() {
        const list = $("doc-list");
        if (!list) return;
        this.entetes = await getEntetes();
        this.docs = (await dbAll("documents")).filter(d => d.type === this.type).map(normalizeDoc).sort((a, b) => b.createdAt - a.createdAt);
        $("doc-count").textContent = `${this.docs.length} ${this.cfg.title.toLowerCase()} · total`;
        $("doc-total").textContent = formatNumber(this.docs.reduce((s, d) => s + (d.totalTTC || 0), 0)) + " " + CUR;

        const f = this.filter.toLowerCase();
        const found = this.docs.filter(d => [d.client, d.reference, d.typeRecu].some(x => (x || "").toLowerCase().includes(f)));
        const shown = paged(this, found, this.type + "|" + this.filter);

        list.innerHTML = shown.length ? "" : `<div class="empty-state">${f ? "Aucun résultat." : `Aucun ${this.cfg.one.toLowerCase()} enregistré.<br/>Touchez + pour commencer.`}</div>`;
        shown.forEach(d => {
            const entete = this.entetes.find(e => e.id === d.enteteId);
            const tvaBadge = d.type === "recu" ? "" : d.tvaEnabled !== false && d.tvaRate ? `<span class="badge">TVA ${d.tvaRate}%</span>` : `<span class="badge badge-warn">HT</span>`;
            const item = document.createElement("div");
            item.className = "item doc-card";
            item.dataset.id = d.id;
            item.innerHTML = `
              <div class="item-main">
                <div class="item-title">${escapeHtml(d.client)}</div>
                <div class="item-sub">${escapeHtml(d.reference)}</div>
                <div class="item-sub">${d.date ? new Date(d.date + "T00:00:00").toLocaleDateString("fr-FR") : ""} · ${(d.articles || []).length} article(s)${entete ? " · " + escapeHtml(entete.nom) : ""}</div>
                <div class="item-sub">${d.typeRecu ? `<span class="badge"><i class="fas fa-tag"></i> ${escapeHtml(d.typeRecu)}</span> ` : ""}${tvaBadge}
                  ${d.codeCredit ? `<span class="badge"><i class="fas fa-key"></i> ${escapeHtml(d.codeCredit)}</span>` : ""}</div>
                <div class="item-right">${formatNumber(d.totalTTC)} ${CUR}</div>
              </div>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.renderList());
    }

    setupEvents() {
        enableSwipe($("doc-list"), {
            item: ".doc-card",
            onTap: (el) => this.openPreview(el.dataset.id),
            onEdit: (el) => this.openForm(el.dataset.id),
            onDelete: (el) => this.remove(el.dataset.id)
        });
        $("doc-search").addEventListener("input", (e) => { this.filter = e.target.value; this.renderList(); });
        $("doc-add").addEventListener("click", () => this.openForm(null));
        $("doc-form-close").addEventListener("click", () => $("doc-form").classList.add("hidden"));
        $("f-save").addEventListener("click", () => this.save());
        $("f-sig").addEventListener("change", () => $("f-sig-fields").classList.toggle("hidden", !$("f-sig").checked));

        $("f-group").addEventListener("change", () => this.onGroupChange());
        $("f-quick-btn").addEventListener("click", () => this.quickFill());
        $("f-add-article").addEventListener("click", () => { this.addArticle(); });
        $("f-add-extra").addEventListener("click", () => this.addExtra({ type: $("f-extra-type").value, montant: 0 }));
        $("f-tva").addEventListener("change", () => this.refreshTotals());
        $("f-extra-type").innerHTML = Object.entries(EXTRA_LINES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");

        $("doc-form").addEventListener("input", () => this.refreshTotals());
        $("doc-form").addEventListener("click", (e) => {
            const rm = e.target.closest("[data-rm]");
            if (rm) { rm.closest(".doc-line").remove(); this.refreshTotals(); }
        });
    }

    /* ---------------- Formulaire ---------------- */
    articleRow(a) {
        const row = document.createElement("div");
        row.className = "doc-line";
        row.innerHTML = `
          <input class="input a-desc" placeholder="Désignation" />
          <input class="input a-qty" type="number" min="1" step="1" inputmode="numeric" />
          <input class="input a-price" type="number" min="0" step="1" inputmode="numeric" placeholder="Prix" />
          <i class="fas fa-times" data-rm title="Retirer"></i>`;
        row.querySelector(".a-desc").value = a ? a.description : "";
        row.querySelector(".a-qty").value = a ? a.quantite : 1;
        row.querySelector(".a-price").value = a ? a.prixHT : "";
        return row;
    }
    addArticle(a) { $("f-articles").appendChild(this.articleRow(a)); }
    addExtra(l) {
        const row = document.createElement("div");
        row.className = "doc-line extra";
        row.dataset.type = l.type;
        row.innerHTML = `<span class="extra-name">${escapeHtml(EXTRA_LINES[l.type] || l.type)}</span>
          <input class="input e-amount" type="number" step="1" inputmode="numeric" placeholder="Montant" /><i class="fas fa-times" data-rm title="Retirer"></i>`;
        row.querySelector(".e-amount").value = l.montant ? (["remise", "ristourne"].includes(l.type) ? Math.abs(l.montant) : l.montant) : "";
        $("f-extras").appendChild(row);
    }

    readArticles() {
        return Array.from($("f-articles").querySelectorAll(".doc-line")).map(r => ({
            description: r.querySelector(".a-desc").value.trim(),
            quantite: parseInt(r.querySelector(".a-qty").value) || 0,
            prixHT: parseFloat(r.querySelector(".a-price").value) || 0
        })).filter(a => a.description && a.quantite > 0 && a.prixHT > 0);
    }
    readExtras() {
        return Array.from($("f-extras").querySelectorAll(".doc-line")).map(r => {
            const type = r.dataset.type;
            return { type, montant: signedExtra(type, parseFloat(r.querySelector(".e-amount").value) || 0) };
        }).filter(l => l.montant !== 0);
    }

    groupKey() { return this.type === "recu" ? $("f-group").value : "standard"; }
    isStandard() { return this.type !== "recu" || $("f-group").value === "defaut"; }

    onGroupChange(values) {
        const key = $("f-group").value;
        const g = GROUPS[key];
        $("f-quick").classList.toggle("hidden", !(g && g.quick));
        $("f-group-fields").classList.toggle("hidden", !g || g.standard);
        $("f-standard").classList.toggle("hidden", !(this.type !== "recu" || (g && g.standard)));
        $("f-typeRecu-wrap").classList.toggle("hidden", this.type !== "recu");
        if (g && !g.standard) renderGroupFields($("f-group-fields"), key, values || {});
        else $("f-group-fields").innerHTML = "";
        this.refreshTotals();
    }

    refreshTotals() {
        const box = $("f-totals");
        if (!box) return;
        const rate = getDocSettings().tvaRate;
        if (this.type === "recu" && !this.isStandard()) {
            const key = $("f-group").value;
            if (!key) { box.innerHTML = ""; return; }
            const v = readGroupValues(key);
            box.innerHTML = (key === "energie" || key === "tv")
                ? `<p>Montant : ${formatNumber(v.montant)} ${CUR}</p><p>Frais de service : ${formatNumber(v.fraisService)} ${CUR}</p>` : "";
            box.innerHTML += `<p class="total-ttc">Total : ${formatNumber(groupTotal(key, v))} ${CUR}</p>`;
            return;
        }
        if (this.type === "recu" && !$("f-group").value) { box.innerHTML = ""; return; }
        const t = computeTotals(this.readArticles(), this.readExtras(), $("f-tva").checked, rate);
        box.innerHTML = `<p>Total HT : ${formatNumber(t.totalHT)} ${CUR}</p>
          ${$("f-tva").checked ? `<p>TVA (${rate}%) : ${formatNumber(t.totalTVA)} ${CUR}</p>` : ""}
          <p class="total-ttc">Total TTC : ${formatNumber(t.totalTTC)} ${CUR}</p>`;
    }

    quickFill() {
        const text = $("f-quick-text").value.trim();
        if (!text) { toast("Collez d'abord le texte du reçu", 3000, "warning"); return; }
        const found = quickFillFields(text);
        if (!found.length) { toast("Aucune donnée reconnue", 3000, "warning"); return; }
        toast(`Détecté : ${found.join(", ")}`, 3000, "success");
        this.refreshTotals();
    }

    async openForm(id) {
        const doc = id ? normalizeDoc(await dbGet("documents", id)) : null;
        if (doc && doc.groupe === "peinture") { sessionStorage.setItem("editPeinture", id); navigateTo("devispeinture"); return; }
        this.editing = doc;
        $("doc-form-title").textContent = doc ? `Modifier ${doc.reference}` : `Nouveau ${this.cfg.one.toLowerCase()}`;
        $("f-tva-rate").textContent = getDocSettings().tvaRate;

        const entetes = await getEntetes();
        const def = await getDefaultEntete();
        const current = doc ? doc.enteteId : (def ? def.id : "");
        $("f-entete").innerHTML = `<option value="">Aucun en-tête</option>` + entetes.map(e =>
            `<option value="${e.id}" ${e.id === current ? "selected" : ""}>${escapeHtml(e.nom)}${e.parDefaut ? " (défaut)" : ""}</option>`).join("");

        $("f-group-wrap").classList.toggle("hidden", this.type !== "recu");
        if (this.type === "recu") {
            $("f-group").innerHTML = `<option value="">Sélectionner un type…</option>` +
                Object.entries(GROUPS).map(([k, g]) => `<option value="${k}">${g.label}</option>`).join("");
            $("f-group").value = doc ? doc.groupe || "defaut" : "";
        }
        $("f-client").value = doc && this.isStandard() ? doc.client : "";
        $("f-typeRecu").value = doc && doc.groupe === "defaut" ? doc.typeRecu : "";
        $("f-date").value = doc ? doc.date : todayStr();
        $("f-quick-text").value = "";
        const pref = JSON.parse(localStorage.getItem("sigPref") || "{}");
        const sig = doc ? doc.signatures : null;
        $("f-sig").checked = doc ? !!sig : !!pref.on;
        $("f-sig-left").value = sig ? sig.left : (pref.left !== undefined ? pref.left : "Le client");
        $("f-sig-right").value = sig ? sig.right : (pref.right !== undefined ? pref.right : "Le responsable");
        $("f-sig-fields").classList.toggle("hidden", !$("f-sig").checked);
        $("f-articles").innerHTML = "";
        $("f-extras").innerHTML = "";
        $("f-tva").checked = doc ? doc.tvaEnabled !== false && doc.tvaRate > 0 : true;

        if (doc && this.isStandard()) {
            (doc.articles.length ? doc.articles : [null]).forEach(a => this.addArticle(a));
            (doc.extraLines || []).forEach(l => this.addExtra(l));
        } else {
            this.addArticle();
        }
        this.onGroupChange(doc && !this.isStandard() ? Object.assign({}, doc, { montant: doc.groupe === "energie" || doc.groupe === "tv" ? doc.totalHT : doc.totalTTC }) : undefined);
        $("doc-form").classList.remove("hidden");
    }

    async save() {
        const date = $("f-date").value || todayStr();
        const rate = getDocSettings().tvaRate;
        let partial;

        if (this.type === "recu" && !$("f-group").value) { toast("Choisissez un type de reçu", 3000, "error"); return; }

        if (this.type === "recu" && !this.isStandard()) {
            const key = $("f-group").value;
            const v = readGroupValues(key);
            const err = validateGroup(key, v);
            if (err) { toast(err, 3500, "error"); return; }
            partial = buildGroupDoc(key, v);
        } else {
            const client = $("f-client").value.trim();
            const articles = this.readArticles();
            if (!client) { toast("Le nom du client est requis", 3000, "error"); return; }
            if (!articles.length) { toast("Ajoutez au moins un article valide (désignation, quantité, prix)", 3500, "error"); return; }
            const extraLines = this.readExtras();
            const tvaEnabled = $("f-tva").checked;
            partial = Object.assign({ client, articles, extraLines, tvaEnabled, tvaRate: tvaEnabled ? rate : 0, groupe: this.type === "recu" ? "defaut" : undefined,
                typeRecu: this.type === "recu" ? ($("f-typeRecu").value.trim() || "Reçu divers") : undefined, isISAGO: false },
                computeTotals(articles, extraLines, tvaEnabled, rate));
        }

        const sigOn = $("f-sig").checked;
        const signatures = sigOn ? { left: $("f-sig-left").value.trim(), right: $("f-sig-right").value.trim() } : null;
        localStorage.setItem("sigPref", JSON.stringify({ on: sigOn, left: $("f-sig-left").value.trim(), right: $("f-sig-right").value.trim() }));
        const existing = this.editing;
        const doc = await dbPut("documents", Object.assign({}, existing || {}, partial, {
            type: this.type, date, enteteId: $("f-entete").value || "", signatures,
            reference: existing ? existing.reference : await nextReference(this.type)
        }));
        $("doc-form").classList.add("hidden");
        toast(existing ? "Document modifié" : "Document enregistré", 2500, "success");
        await this.renderList();
        this.openPreview(doc.id);
    }

    remove(id) {
        confirmation(`Supprimer ce ${this.cfg.one.toLowerCase()} ?`, async () => {
            await dbDelete("documents", id);
            toast("Document supprimé", 2500, "info");
            this.renderList();
        });
    }

    /* ---------------- Aperçu, conversion ---------------- */
    async openPreview(id) {
        const doc = await dbGet("documents", id);
        if (!doc) return;
        const entete = doc.enteteId ? await dbGet("entetes", doc.enteteId) : null;
        this.preview.open(normalizeDoc(doc), entete && !entete.deleted ? entete : null,
            this.type === "devis" ? { onConvert: () => this.convertToInvoice(id) } : {});
    }

    async convertToInvoice(id) {
        const d = normalizeDoc(await dbGet("documents", id));
        const copy = Object.assign({}, d, { type: "facture", reference: await nextReference("facture"), date: todayStr() });
        delete copy.id; delete copy.createdAt; delete copy.updatedAt; delete copy.deleted;
        if (copy.groupe === "peinture") {   // la facture reprend les lignes du devis peinture, présentées en format standard
            copy.articles = copy.articles.map(a => a.unite ? Object.assign({}, a, { description: `${a.description} (${a.unite})` }) : a);
            delete copy.peinture;
            copy.groupe = undefined;
        }
        await dbPut("documents", copy);
        toast(`Facture ${copy.reference} créée`, 3000, "success");
    }
}
