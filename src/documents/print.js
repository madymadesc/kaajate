// Aperçu (A4 jusqu'au ticket 58 mm), impression, export PDF et image
import { escapeHtml, formatNumber, numberToLetters, loadScript, toast } from "../utils/utils.js";
import { TYPES, EXTRA_LINES } from "./docdata.js";
import { buildBanner, buildPeintureInner, modeleOf, PEINTURE_MODELES } from "./peinture.js";

const CUR = "FCFA";
const PDF_LIBS = ["https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js", "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"];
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
    const modele = e.modele || "classique";
    if (modele === "peinture") return buildBanner(e, Object.assign({}, PEINTURE_MODELES[0], e.couleur ? { band: e.couleur } : {}));
    const contacts = [e.telephone ? `Tél : ${escapeHtml(e.telephone)}` : "", e.adresse ? escapeHtml(e.adresse) : ""].filter(Boolean);
    return `
      <div class="hd hd-${modele}">
        <div class="hd-id">
          ${e.logo ? `<img class="hd-logo" src="${e.logo}" alt="">` : ""}
          <div><div class="hd-nom">${escapeHtml(e.nom)}</div>${e.description ? `<div class="hd-desc">${escapeHtml(e.description).replace(/\n/g, "<br>")}</div>` : ""}</div>
        </div>
        ${contacts.length ? `<div class="hd-contact">${contacts.map(c => `<div>${c}</div>`).join("")}</div>` : ""}
      </div>`;
}

export function buildFooter(e, extraNote = "") {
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
    const accent = (entete && entete.couleur) || localStorage.getItem("accent") || "#0f766e";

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
            <h3 class="no-print">Aperçu et impression</h3>
            <div class="format-selector no-print">${Object.entries(FORMATS).map(([k, f]) =>
                `<button class="choice" data-format="${k}"><i class="fas ${k[0] === "T" ? "fa-receipt" : "fa-file-alt"}"></i><span>${f.label}</span></button>`).join("")}</div>
            <div class="print-scroll"><div class="print-fit" id="print-fit"></div></div>
            <div class="popup-actions no-print">
              <button class="button" data-act="print"><i class="fas fa-print"></i> Imprimer</button>
              <button class="button-outline" data-act="pdf"><i class="fas fa-file-pdf"></i> PDF</button>
              <button class="button-outline" data-act="img"><i class="fas fa-image"></i> Image</button>
            </div>
            <div class="popup-actions no-print">
              <button class="button-outline hidden" data-act="convert"><i class="fas fa-file-invoice-dollar"></i> Créer la facture</button>
            </div>
          </div>`;
        document.body.appendChild(this.el);
        this.el.addEventListener("click", (e) => {
            const fmt = e.target.closest("[data-format]");
            const act = e.target.closest("[data-act]");
            if (fmt) { this.format = fmt.dataset.format; localStorage.setItem("printFormat", this.format); this.render(); }
            else if (act) {
                const a = act.dataset.act;
                if (a === "close") this.el.classList.add("hidden");
                else if (a === "print") this.print();
                else if (a === "pdf") this.exportPdf(act);
                else if (a === "img") this.exportImage(act);
                else if (a === "convert") { this.el.classList.add("hidden"); this.opts.onConvert(); }
            }
        });
    }

    page() { return this.el.querySelector("#printPage"); }

    render() {
        this.el.querySelector("#print-fit").innerHTML = buildDocHtml(this.doc, this.entete, this.format);
        this.el.querySelectorAll("[data-format]").forEach(b => b.classList.toggle("active", b.dataset.format === this.format));
        this.fit();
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

    print() {
        let st = document.getElementById("page-size");
        if (!st) { st = document.createElement("style"); st.id = "page-size"; document.head.appendChild(st); }
        const [w, h] = this.pageSizeMm();
        st.textContent = `@page { size: ${w}mm ${h}mm; margin: 0; }`;
        window.print();
    }

    async exportPdf(btn) {
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;
        try {
            for (const u of PDF_LIBS) await loadScript(u);
            const f = FORMATS[this.format];
            await this.unscaled(page => window.html2pdf().set({
                margin: f.margin,
                filename: `${this.doc.reference}-${this.format}.pdf`,
                image: { type: "jpeg", quality: 0.98 },
                html2canvas: { scale: 2, useCORS: true, backgroundColor: "#FFFFFF", scrollX: 0, scrollY: 0 },
                jsPDF: { unit: "mm", format: f.jspdf || this.pageSizeMm(), orientation: "portrait" },
                pagebreak: { mode: ["avoid-all", "css", "legacy"] }
            }).from(page).save());
            toast(`PDF ${f.label} exporté`, 2500, "success");
        } catch (e) {
            toast("Export PDF impossible : " + e.message, 4000, "error");
        }
        btn.disabled = false;
        btn.innerHTML = old;
    }

    async exportImage(btn) {
        const old = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = `<i class="fas fa-spinner fa-spin"></i>`;
        try {
            await loadScript(PDF_LIBS[0]);
            await this.unscaled(async page => {
                const canvas = await window.html2canvas(page, { scale: 2, useCORS: true, backgroundColor: "#FFFFFF", scrollX: 0, scrollY: 0 });
                const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `${this.doc.reference}-${this.format}.png`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            });
            toast(`Image ${FORMATS[this.format].label} exportée`, 2500, "success");
        } catch (e) {
            toast("Export image impossible : " + e.message, 4000, "error");
        }
        btn.disabled = false;
        btn.innerHTML = old;
    }
}
