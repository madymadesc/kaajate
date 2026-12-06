import { toast, confirmation, escapeHtml, formatNumber, todayStr } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { paged, renderMore } from "../utils/more.js";
import { nextReference, getEntetes, getDefaultEntete } from "../documents/docdata.js";
import { PEINTURE_MODELES } from "../documents/peinture.js";
import { PrintPreview } from "../documents/print.js";

const $ = (id) => document.getElementById(id);
const DEFAULTS = { titre: "Devis Estimatif", sousTitre: "Travaux de Peinture", ville: "Bamako", signGauche: "Propriétaire", signDroite: "Peintre" };

export class PeintureModule {
    constructor() {
        this.editing = null;
        this.filter = "";
        this.preview = new PrintPreview();
        this.onPulled = () => this.renderList();
        this.setupEvents();
        this.renderList();
        window.addEventListener("kaajate:pulled", this.onPulled);
        const pending = sessionStorage.getItem("editPeinture");   // ouvert depuis le service Devis
        if (pending) { sessionStorage.removeItem("editPeinture"); this.openForm(pending); }
    }
    destroy() {
        window.removeEventListener("kaajate:pulled", this.onPulled);
        const modal = document.getElementById("print-modal");
        if (modal) modal.remove();
    }

    async renderList() {
        const list = $("pt-list");
        if (!list) return;
        const all = (await dbAll("documents")).filter(d => d.type === "devis" && d.groupe === "peinture").sort((a, b) => b.createdAt - a.createdAt);
        $("pt-label").textContent = `${all.length} devis peinture · total`;
        $("pt-total").textContent = formatNumber(all.reduce((s, d) => s + (d.totalTTC || 0), 0)) + " CFA";
        const f = this.filter.toLowerCase();
        const found = all.filter(d => [d.client, d.reference].some(x => (x || "").toLowerCase().includes(f)));
        list.innerHTML = found.length ? "" : `<div class="empty-state">${f ? "Aucun résultat." : "Aucun devis peinture.<br/>Touchez + pour en créer un."}</div>`;
        paged(this, found, this.filter).forEach(d => {
            const item = document.createElement("div");
            item.className = "item doc-card";
            item.dataset.id = d.id;
            item.innerHTML = `
              <div class="item-main">
                <div class="item-title">${escapeHtml(d.client)}</div>
                <div class="item-sub">${escapeHtml(d.reference)} · ${d.date ? new Date(d.date + "T00:00:00").toLocaleDateString("fr-FR") : ""}</div>
                <div class="item-sub"><span class="badge">${escapeHtml((PEINTURE_MODELES.find(m => m.id === (d.peinture || {}).modele) || PEINTURE_MODELES[0]).label)}</span></div>
                <div class="item-right">${formatNumber(d.totalTTC)} CFA</div>
              </div>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.renderList());
    }

    setupEvents() {
        enableSwipe($("pt-list"), {
            item: ".doc-card",
            onTap: (el) => this.openPreview(el.dataset.id),
            onEdit: (el) => this.openForm(el.dataset.id),
            onDelete: (el) => confirmation("Supprimer ce devis ?", async () => {
                await dbDelete("documents", el.dataset.id);
                toast("Devis supprimé", 2500, "info");
                this.renderList();
            })
        });
        $("pt-search").addEventListener("input", (e) => { this.filter = e.target.value; this.renderList(); });
        $("pt-add").addEventListener("click", () => this.openForm(null));
        $("pt-close").addEventListener("click", () => $("pt-form").classList.add("hidden"));
        $("pt-add-line").addEventListener("click", () => this.addLine());
        $("pt-save").addEventListener("click", () => this.save());
        $("pt-form").addEventListener("input", () => this.refreshTotals());
        $("pt-form").addEventListener("click", (e) => { const rm = e.target.closest("[data-rm]"); if (rm) { rm.closest(".doc-line").remove(); this.refreshTotals(); } });
        $("pt-lines").addEventListener("change", (e) => this.fillPrice(e.target));
    }

    addLine(l = { qte: 1, unite: "", designation: "", prix: "" }) {
        const row = document.createElement("div");
        row.className = "doc-line pt-line";
        row.innerHTML = `
          <input class="input l-qte" type="number" min="0" step="any" inputmode="decimal" placeholder="Qté" />
          <input class="input l-unite" type="text" list="pt-units" placeholder="Unité" />
          <i class="fas fa-times" data-rm title="Retirer"></i>
          <input class="input l-desig" type="text" list="pt-designs" placeholder="Désignation" />
          <input class="input l-prix" type="number" min="0" step="1" inputmode="numeric" placeholder="Prix unitaire" />`;
        row.querySelector(".l-qte").value = l.qte;
        row.querySelector(".l-unite").value = l.unite || "";
        row.querySelector(".l-desig").value = l.designation;
        row.querySelector(".l-prix").value = l.prix;
        $("pt-lines").appendChild(row);
    }

    async fillPrice(input) {
        if (!input.classList.contains("l-desig")) return;
        const row = input.closest(".doc-line"), price = row.querySelector(".l-prix");
        if (price.value) return;
        const p = (await dbAll("produits")).find(x => x.name.toLowerCase() === input.value.trim().toLowerCase());
        if (p) { price.value = p.price; this.refreshTotals(); }
    }

    readLines() {
        return Array.from($("pt-lines").querySelectorAll(".doc-line")).map(r => ({
            qte: parseFloat(r.querySelector(".l-qte").value) || 0, unite: r.querySelector(".l-unite").value.trim(),
            designation: r.querySelector(".l-desig").value.trim(), prix: parseFloat(r.querySelector(".l-prix").value) || 0
        })).filter(l => l.designation && l.qte > 0 && l.prix > 0);
    }

    refreshTotals() {
        const mat = this.readLines().reduce((s, l) => s + l.qte * l.prix, 0);
        const main = parseFloat($("pt-main").value) || 0;
        $("pt-totals").innerHTML = `<p>Total Matériels : ${formatNumber(mat)} CFA</p><p>Main d'œuvre : ${formatNumber(main)} CFA</p>
          <p class="total-ttc">Total Général : ${formatNumber(mat + main)} CFA</p>`;
    }

    async openForm(id) {
        const doc = id ? await dbGet("documents", id) : null;
        this.editing = doc;
        const p = (doc && doc.peinture) || {};
        $("pt-form-title").textContent = doc ? `Modifier ${doc.reference}` : "Nouveau devis peinture";
        const entetes = await getEntetes(), def = await getDefaultEntete();
        const current = doc ? doc.enteteId : (def ? def.id : "");
        $("pt-entete").innerHTML = `<option value="">Aucun en-tête</option>` + entetes.map(e => `<option value="${e.id}" ${e.id === current ? "selected" : ""}>${escapeHtml(e.nom)}</option>`).join("");
        $("pt-modele").innerHTML = PEINTURE_MODELES.map(m => `<option value="${m.id}" ${m.id === (p.modele || "image") ? "selected" : ""}>${m.label}</option>`).join("");
        $("pt-client").value = doc ? doc.client : "";
        $("pt-ville").value = p.ville !== undefined ? p.ville : DEFAULTS.ville;
        $("pt-date").value = doc ? doc.date : todayStr();
        $("pt-titre").value = p.titre || DEFAULTS.titre;
        $("pt-soustitre").value = p.sousTitre !== undefined ? p.sousTitre : DEFAULTS.sousTitre;
        $("pt-main").value = p.mainOeuvre || "";
        $("pt-sig-left").value = p.signGauche !== undefined ? p.signGauche : DEFAULTS.signGauche;
        $("pt-sig-right").value = p.signDroite !== undefined ? p.signDroite : DEFAULTS.signDroite;
        $("pt-designs").innerHTML = (await dbAll("produits")).map(x => `<option value="${escapeHtml(x.name)}"></option>`).join("");
        $("pt-lines").innerHTML = "";
        (p.lignes && p.lignes.length ? p.lignes : [undefined]).forEach(l => this.addLine(l));
        this.refreshTotals();
        $("pt-form").classList.remove("hidden");
    }

    async save() {
        const client = $("pt-client").value.trim();
        const lignes = this.readLines();
        if (!client) { toast("Le nom du client est requis", 3000, "error"); return; }
        if (!lignes.length) { toast("Ajoutez au moins une ligne (quantité, désignation, prix)", 3500, "error"); return; }
        const mainOeuvre = Math.round(parseFloat($("pt-main").value) || 0);
        const materiel = lignes.reduce((s, l) => s + l.qte * l.prix, 0);
        const total = Math.round(materiel + mainOeuvre);
        const existing = this.editing;
        const doc = await dbPut("documents", Object.assign({}, existing || {}, {
            type: "devis", groupe: "peinture", typeRecu: undefined, isISAGO: false, client,
            date: $("pt-date").value || todayStr(), enteteId: $("pt-entete").value || "",
            reference: existing ? existing.reference : await nextReference("devis"),
            peinture: { modele: $("pt-modele").value, ville: $("pt-ville").value.trim(), titre: $("pt-titre").value.trim(), sousTitre: $("pt-soustitre").value.trim(),
                mainOeuvre, signGauche: $("pt-sig-left").value.trim(), signDroite: $("pt-sig-right").value.trim(), lignes },
            // champs communs : le devis apparaît aussi dans le service Devis, avec son total
            articles: lignes.map(l => ({ description: l.designation, quantite: l.qte, unite: l.unite, prixHT: l.prix })),
            extraLines: mainOeuvre ? [{ type: "main_oeuvre", montant: mainOeuvre }] : [],
            tvaEnabled: false, tvaRate: 0, totalHT: total, totalTVA: 0, totalTTC: total
        }));
        $("pt-form").classList.add("hidden");
        toast(existing ? "Devis modifié" : "Devis enregistré", 2500, "success");
        await this.renderList();
        this.openPreview(doc.id);
    }

    async openPreview(id) {
        const doc = await dbGet("documents", id);
        if (!doc) return;
        const entete = doc.enteteId ? await dbGet("entetes", doc.enteteId) : null;
        this.preview.open(doc, entete && !entete.deleted ? entete : null, { onConvert: () => this.convert(id) });
    }

    async convert(id) {
        const d = await dbGet("documents", id);
        const copy = Object.assign({}, d, { type: "facture", reference: await nextReference("facture"), date: todayStr(), groupe: undefined,
            articles: d.articles.map(a => a.unite ? Object.assign({}, a, { description: `${a.description} (${a.unite})` }) : a) });
        delete copy.peinture; delete copy.id; delete copy.createdAt; delete copy.updatedAt; delete copy.deleted;
        await dbPut("documents", copy);
        toast(`Facture ${copy.reference} créée`, 3000, "success");
    }
}
