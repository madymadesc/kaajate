// Aperçu (A4 jusqu'au ticket 58 mm) et partage du document en image
import { safeColor, safeImage } from "../utils/security.js";
import { escapeHtml, formatNumber, numberToLetters, loadScript, toast } from "../utils/utils.js";
import { VENDOR } from "../utils/vendor.js";
import { shareBlob } from "../utils/native.js";
import { TYPES, EXTRA_LINES } from "./docdata.js";
import { buildImageHeader, MODELES_IMAGES } from "./entete-images.js";
import { buildBanner, buildPeintureInner, modeleOf, PEINTURE_MODELES } from "./peinture.js";

const CUR = "FCFA";
const MM_PER_PX = 25.4 / 96;

// Du plus grand au plus petit ; les tickets ont une hauteur libre (rouleau)
export const FORMATS = {
    A4: { label: "A4", w: 210, h: 297, margin: 10, jspdf: "a4" },
    A5: { label: "A5", w: 148, h: 210, margin: 8, jspdf: "a5" },
    A6: { label: "A6", w: 105, h: 148, margin: 5, jspdf: "a6" },
    T80: { label: "Ticket 80 mm", w: 80, margin: 2 },
    T58: { label: "Ticket 58 mm", w: 58, margin: 2 }
};

const INFO_LABELS = [
    ["numAbonne", "N° Abonné"], ["periode", "Période"], ["formule", "Formule"], ["numFacture", "N° Facture"],
    ["methodePaiement", "Paiement"], ["typeTransfert", "Transfert"], ["expediteur", "Expéditeur"],
    ["destinataire", "Destinataire"], ["idTransaction", "ID transaction"]
];

/** En-tête : 6 modèles (classique, bandeau, élégant, minimal, encadré, latéral) */
export function buildHeader(e) {
    if (!e) return "";
    if (MODELES_IMAGES.includes(e.modele)) return buildImageHeader(e, e.modele);
    const modele = ["classique", "bandeau", "elegant", "minimal", "encadre", "lateral", "peinture"].includes(e.modele) ? e.modele : "classique";
    if (modele === "peinture") return buildBanner(e, Object.assign({}, PEINTURE_MODELES[0], safeColor(e.couleur) ? { band: safeColor(e.couleur) } : {}));
    const contacts = [e.telephone ? `Tél : ${escapeHtml(e.telephone)}` : "", e.adresse ? escapeHtml(e.adresse) : "", e.email ? escapeHtml(e.email) : ""].filter(Boolean);
    return `
      <div class="hd hd-${modele}">
        <div class="hd-id">
          ${safeImage(e.logo) ? `<img class="hd-logo" src="${safeImage(e.logo)}" alt="">` : ""}
          <div><div class="hd-nom">${escapeHtml(e.nom)}</div>${e.description ? `<div class="hd-desc">${escapeHtml(e.description).replace(/\n/g, "<br>")}</div>` : ""}</div>
        </div>
        ${contacts.length ? `<div class="hd-contact">${contacts.map(c => `<div>${c}</div>`).join("")}</div>` : ""}
      </div>`;
}

export function buildFooter(e, extraNote = "") {
    if (e && e.showFooter === false) return "";   // pied de page désactivé : aucun élément, donc aucune bordure ni fond
    const modele = (e && e.modele) || "classique";
    const message = e && e.footerMessage !== undefined ? e.footerMessage : "Merci de votre confiance";
    return `
      <div class="doc-footer ft-${modele}">
        ${message ? `<p class="doc-footer-message">${escapeHtml(message)}</p>` : ""}
        ${e && e.footerNote ? `<p class="doc-footer-note">${escapeHtml(e.footerNote).replace(/\n/g, "<br>")}</p>` : ""}
        ${extraNote ? `<p class="doc-footer-note">${escapeHtml(extraNote)}</p>` : ""}
        ${!e || e.showAuto !== false ? `<p class="doc-footer-auto">Document généré automatiquement</p>` : ""}
      </div>`;
}

function buildSignatures(sig) {
    if (!sig || (!sig.left && !sig.right)) return "";
    const cell = (text, side) => `<div class="sig-cell ${side}">${text
        ? `<span class="sig-label">${escapeHtml(text)}</span><div class="sig-space"></div><span class="sig-line"></span>` : ""}</div>`;
    return `<div class="doc-signatures">${cell(sig.left, "left")}${cell(sig.right, "right")}</div>`;
}

export function buildDocHtml(doc, entete, format) {
    if (doc.groupe === "peinture") {
        return `<div id="printPage" class="print-page format-${format}" style="--pa:${modeleOf(doc.peinture && doc.peinture.modele).band}"><div class="document-content">${buildPeintureInner(doc, entete)}</div></div>`;
    }
    const isago = doc.isISAGO || doc.typeRecu === "ISAGO";
    const tva = doc.tvaEnabled !== false && !isago && doc.tvaRate > 0;
    const wm = doc.type === "recu" && doc.typeRecu ? doc.typeRecu.trim() : "";
    const accent = safeColor(entete && entete.couleur) || safeColor(localStorage.getItem("accent")) || "#0f766e";

    const infos = [];
    if (doc.type === "recu") {
        INFO_LABELS.forEach(([k, label]) => { if (doc[k]) infos.push([label, doc[k]]); });
        if (isago && doc.volume) infos.push(["Volume", doc.volume]);
        if (isago) infos.push(["Montant", `${formatNumber(doc.totalTTC)} ${CUR}`]);
    }
    const infosHtml = infos.length ? `<div class="recu-infos">${infos.map(([l, v]) =>
        `<div class="info-item"><span class="label">${l}</span><span class="value">${escapeHtml(v)}</span></div>`).join("")}</div>` : "";
    const codeHtml = isago && doc.codeCredit
        ? `<div class="recu-code"><span class="recu-code-label">CODE DE CRÉDIT PRÉPAYÉ</span>${escapeHtml(doc.codeCredit)}</div>` : "";

    let table = "";
    if (!isago) {
        const rows = (doc.articles || []).map(a => `
          <tr><td class="col-desc">${escapeHtml(a.description)}</td><td class="col-qty">${a.quantite}</td>
          <td class="col-price">${formatNumber(a.prixHT)} ${CUR}</td><td class="col-total">${formatNumber(a.quantite * a.prixHT)} ${CUR}</td></tr>`).join("");
        const extras = (doc.extraLines || []).map(l => `
          <tr class="extra-line-row"><td colspan="3" class="extra-line-label">${escapeHtml(EXTRA_LINES[l.type] || l.type)}</td>
          <td class="extra-line-amount">${l.montant < 0 ? "-" : ""}${formatNumber(Math.abs(l.montant))} ${CUR}</td></tr>`).join("");
        table = `
          <table class="doc-table">
            <thead><tr><th class="col-desc">Désignation</th><th class="col-qty">Qté</th><th class="col-price">Prix unitaire</th><th class="col-total">Montant</th></tr></thead>
            <tbody>${rows}${extras}</tbody>
            <tfoot>
              <tr class="total-row"><td colspan="3" class="total-label"><strong>Total HT</strong></td><td class="total-value">${formatNumber(doc.totalHT)} ${CUR}</td></tr>
              ${tva ? `<tr class="total-row"><td colspan="3" class="total-label">TVA (${doc.tvaRate}%)</td><td class="total-value">${formatNumber(doc.totalTVA)} ${CUR}</td></tr>` : ""}
              <tr class="total-row total-final"><td colspan="3" class="total-label"><strong>Total TTC</strong></td><td class="total-value"><strong>${formatNumber(doc.totalTTC)} ${CUR}</strong></td></tr>
            </tfoot>
          </table>`;
    }

    const lettres = (doc.type === "devis" || doc.type === "facture") ? `
      <div class="montant-lettres"><strong>Arrêté le présent ${doc.type} à la somme de :</strong><br>
      <span class="montant-lettres-value">${numberToLetters(doc.totalTTC)} ${CUR} (${formatNumber(doc.totalTTC)} ${CUR})</span></div>` : "";

    return `
      <div id="printPage" class="print-page format-${format}" style="--pa:${accent}">
        <div class="document-content ${wm ? "watermark" : ""}" ${wm ? `data-watermark="${escapeHtml(wm)}"` : ""}>
          ${buildHeader(entete)}
          <div class="doc-title-bar">
            <h1 class="doc-title">${TYPES[doc.type].label}</h1>
            <div class="doc-meta-info"><p>${escapeHtml(doc.reference || "")}</p><p>${doc.date ? new Date(doc.date + "T00:00:00").toLocaleDateString("fr-FR") : ""}</p></div>
          </div>
          <div class="doc-client-info">
            <div><p><strong>Client :</strong> ${escapeHtml(doc.client)}</p>${wm ? `<p><strong>Type :</strong> ${escapeHtml(wm)}</p>` : ""}</div>
            <div class="doc-tva-info">${tva ? `<p>TVA ${doc.tvaRate}%</p>` : ""}</div>
          </div>
          ${infosHtml}${codeHtml}${table}${lettres}
          ${buildSignatures(doc.signatures)}
          ${buildFooter(entete, isago ? "Le frais de service est appliqué sur le montant" : "")}
        </div>
      </div>`;
}

export class PrintPreview {
    constructor() {
        this.doc = null;
        this.entete = null;
        this.opts = {};
        this.format = FORMATS[localStorage.getItem("printFormat")] ? localStorage.getItem("printFormat") : "A4";
        this.el = null;
    }

    open(doc, entete, opts = {}) {
        this.doc = doc;
        this.entete = entete;
        this.opts = opts;
        this.build();
        this.el.querySelector('[data-act="convert"]').classList.toggle("hidden", !opts.onConvert);
        this.el.classList.remove("hidden");
        this.render();
    }

    build() {
        if (this.el && this.el.isConnected) return;
        this.el = document.createElement("div");
        this.el.id = "print-modal";
        this.el.className = "popup hidden";
        this.el.innerHTML = `
          <div class="popup-box print-box">
            <i class="fas fa-times close-icon no-print" data-act="close" title="Fermer"></i>
            <h3 class="no-print">Aperçu</h3>
            <div class="format-selector no-print">
              <label for="print-format">Format</label>
              <select id="print-format" class="input" data-format-select>${Object.entries(FORMATS).map(([k, f]) =>
                `<option value="${k}">${f.label}</option>`).join("")}</select>
            </div>
            <div class="print-scroll"><div class="print-fit" id="print-fit"></div></div>
            <div class="popup-actions share-row no-print">
              <button class="button-outline hidden" data-act="convert"><i class="fas fa-file-invoice-dollar"></i> Créer la facture</button>
              <button class="share-btn" data-act="share" title="Partager" aria-label="Partager"><i class="fas fa-share-alt"></i></button>
            </div>
          </div>`;
        document.body.appendChild(this.el);
        this.el.addEventListener("change", (e) => {
            const sel = e.target.closest("[data-format-select]");
            if (sel && FORMATS[sel.value]) { this.format = sel.value; localStorage.setItem("printFormat", this.format); this.render(); }
        });
        this.el.addEventListener("click", (e) => {
            const act = e.target.closest("[data-act]");
            if (!act) return;
            const a = act.dataset.act;
            if (a === "close") this.el.classList.add("hidden");
            else if (a === "share") this.share(act);
            else if (a === "convert") { this.el.classList.add("hidden"); this.opts.onConvert(); }
        });
    }

    page() { return this.el.querySelector("#printPage"); }

    render() {
        this.el.querySelector("#print-fit").innerHTML = buildDocHtml(this.doc, this.entete, this.format);
        this.el.querySelector("[data-format-select]").value = this.format;
        this.fit();
        this.prepare();
    }

    /** Réduit la feuille pour qu'elle tienne à l'écran du téléphone */
    fit() {
        const fit = this.el.querySelector("#print-fit");
        const page = this.page();
        const s = Math.min(1, fit.parentElement.clientWidth / page.offsetWidth);
        page.style.transformOrigin = "top left";
        page.style.transform = `scale(${s})`;
        fit.style.height = page.offsetHeight * s + "px";
    }

    unscaled(run) {
        const page = this.page(), fit = this.el.querySelector("#print-fit");
        const t = page.style.transform, h = fit.style.height;
        page.style.transform = "none";
        fit.style.height = "auto";
        return Promise.resolve(run(page)).finally(() => { page.style.transform = t; fit.style.height = h; });
    }

    /** Taille de page en mm : fixe pour A4-A6, selon le contenu pour les tickets */
    pageSizeMm() {
        const f = FORMATS[this.format];
        return [f.w, f.h || Math.ceil(this.page().offsetHeight * MM_PER_PX) + f.margin * 2];
    }

    /** Image du document, dessinée hors écran à pleine taille (sans toucher à l'aperçu) */
    async makeBlob() {
        await loadScript(VENDOR.html2canvas);
        const holder = document.createElement("div");
        holder.style.cssText = "position:fixed;left:-10000px;top:0;";
        holder.innerHTML = buildDocHtml(this.doc, this.entete, this.format);
        document.body.appendChild(holder);
        try {
            const page = holder.firstElementChild;
            page.removeAttribute("id");
            // résolution élevée (texte net une fois zoomé ou envoyé par WhatsApp), limitée pour ne pas saturer la mémoire du téléphone
            const w = page.scrollWidth, h = page.scrollHeight;
            const scale = Math.min(Math.min(5, Math.max(3, Math.ceil(2000 / w))), Math.sqrt(12e6 / (w * h)));
            const canvas = await window.html2canvas(page, {
                scale, useCORS: true, backgroundColor: "#FFFFFF", scrollX: 0, scrollY: 0,
                windowWidth: Math.ceil(page.scrollWidth) + 40
            });
            return await new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error("image vide")), "image/png"));
        } finally { holder.remove(); }
    }

    /** Prépare l'image pendant que l'utilisateur regarde l'aperçu : le partage du navigateur exige un clic récent */
    prepare() {
        clearTimeout(this.prepTimer);
        this.ready = null;
        this.prepTimer = setTimeout(() => { this.getBlob().catch(() => { this.ready = null; }); }, 250);
    }
    getBlob() {
        clearTimeout(this.prepTimer);
        if (!this.ready) this.ready = this.makeBlob();
        return this.ready;
    }

    /** Ouvre le partage du téléphone avec l'image du document (WhatsApp, e-mail, enregistrer...) */
    async share(btn) {
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;
        try {
            const blob = await this.getBlob();
            const result = await shareBlob(blob, `${this.doc.reference}-${this.format}.png`, this.doc.reference);
            if (result === "saved") toast("Partage indisponible ici : image téléchargée", 3500, "info");
        } catch (e) {
            this.ready = null;
            toast("Partage impossible : " + (e && e.message ? e.message : e), 5000, "error");
        }
        btn.disabled = false;
        btn.innerHTML = old;
    }
}
