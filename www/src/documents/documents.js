// Reçu, Facture, Devis : formulaire d'ajout direct ; l'historique se consulte dans « Opérations »
import { toast, escapeHtml, formatNumber, todayStr, getDocSettings, navigateTo } from "../utils/utils.js";
import { dbAll, dbPut, dbGet } from "../utils/db.js";
import { takePending } from "../utils/pending.js";
import { TYPES, EXTRA_LINES, signedExtra, nextReference, getEntetes, getDefaultEntete, computeTotals, normalizeDoc, convertToInvoice } from "./docdata.js";
import { GROUPS, renderGroupFields, readGroupValues, validateGroup, groupTotal, buildGroupDoc, quickFillFields } from "./recu-groups.js";
import { PrintPreview } from "./print.js";

const $ = (id) => document.getElementById(id);
const CUR = "FCFA";

export class DocumentsModule {
    constructor(type) {
        this.type = type;
        this.cfg = TYPES[type];
        this.editing = null;
        this.preview = new PrintPreview();
        $("doc-title").textContent = this.cfg.one;
        $("doc-hint").textContent = `Les ${this.cfg.title.toLowerCase()} enregistr${this.cfg.fem ? "ées" : "és"} se retrouvent dans « Opérations ».`;
        this.setupEvents();
        const p = takePending("documents");
        if (p) dbGet("documents", p.id).then(d => (d && d.type === type ? this.openForm(d.id) : this.openForm(null))); else this.openForm(null);
    }
    destroy() {
        const modal = document.getElementById("print-modal");
        if (modal) modal.remove();
    }

    setupEvents() {
        $("f-save").addEventListener("click", () => this.save());
        $("f-sig").addEventListener("change", () => $("f-sig-fields").classList.toggle("hidden", !$("f-sig").checked));
        $("f-group").addEventListener("change", () => this.onGroupChange());
        $("f-quick-btn").addEventListener("click", () => this.quickFill());
        $("f-add-article").addEventListener("click", () => this.addArticle());
        $("f-add-extra").addEventListener("click", () => this.addExtra({ type: $("f-extra-type").value, montant: 0 }));
        $("f-tva").addEventListener("change", () => this.refreshTotals());
        $("f-extra-type").innerHTML = Object.entries(EXTRA_LINES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
        $("doc-form").addEventListener("input", () => this.refreshTotals());
        $("doc-form").addEventListener("click", (e) => {
            const rm = e.target.closest("[data-rm]");
            if (rm) { rm.closest(".doc-line").remove(); this.refreshTotals(); }
        });
    }

    /* ---------------- Articles et lignes ---------------- */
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

    isStandard() { return this.type !== "recu" || $("f-group").value === "defaut"; }

    onGroupChange(values) {
        const key = $("f-group").value;
        const g = GROUPS[key];
        $("f-quick").classList.toggle("hidden", !(g && g.quick));
        $("f-group-fields").classList.toggle("hidden", !g || g.standard);
        const standard = this.type !== "recu" || (g && g.standard);
        $("f-standard").classList.toggle("hidden", !standard);
        $("f-std-options").classList.toggle("hidden", !standard);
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

    /* ---------------- Formulaire ---------------- */
    async openForm(id) {
        const raw = id ? await dbGet("documents", id) : null;
        const doc = raw ? normalizeDoc(raw) : null;
        if (doc && doc.groupe === "peinture") { sessionStorage.setItem("editPeinture", id); navigateTo("devispeinture"); return; }
        this.editing = doc;
        $("doc-form-title").textContent = doc ? `Modifier ${doc.reference}` : `${this.cfg.fem ? "Nouvelle" : "Nouveau"} ${this.cfg.one.toLowerCase()}`;
        $("f-tva-rate").textContent = getDocSettings().tvaRate;

        const entetes = await getEntetes();
        const def = await getDefaultEntete();
        const current = doc ? doc.enteteId : (def ? def.id : "");
        $("f-entete").innerHTML = `<option value="">Aucun en-tête</option>` + entetes.map(e =>
            `<option value="${e.id}" ${e.id === current ? "selected" : ""}>${escapeHtml(e.nom)}${e.parDefaut ? " (défaut)" : ""}</option>`).join("");

        $("f-group-wrap").classList.toggle("hidden", this.type !== "recu");
        if (this.type === "recu") {
            $("f-group").innerHTML = `<option value="">Sélectionner un type...</option>` +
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
        } else this.addArticle();
        this.onGroupChange(doc && !this.isStandard() ? Object.assign({}, doc, { montant: doc.groupe === "energie" || doc.groupe === "tv" ? doc.totalHT : doc.totalTTC }) : undefined);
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
        if (existing) { toast("Document modifié", 2500, "success"); history.back(); return; }
        toast("Document enregistré", 2500, "success");
        await this.openPreview(doc.id);
        this.openForm(null);   // prêt pour le suivant
    }

    async openPreview(id) {
        const doc = await dbGet("documents", id);
        const entete = doc.enteteId ? await dbGet("entetes", doc.enteteId) : null;
        this.preview.open(normalizeDoc(doc), entete && !entete.deleted ? entete : null,
            this.type === "devis" ? { onConvert: async () => toast(`Facture ${await convertToInvoice(id)} créée`, 3000, "success") } : {});
    }
}
