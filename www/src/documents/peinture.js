// Devis peinture : reproduit le modèle « Devis Estimatif / Travaux de Peinture »
import { escapeHtml, formatNumber, numberToLetters } from "../utils/utils.js";

const TRI = ["#2d7fe0", "#1b7792", "#8fb592", "#a7a4f2", "#3d3f5f", "#8a8a8a", "#fcf19a", "#ffda8f", "#fc8053"];

// Modèles : l'image fournie est le modèle « image » ; les autres changent seulement les couleurs
export const PEINTURE_MODELES = [
    { id: "image", label: "Modèle image (vert sombre)", band: "#305757", line: "#cfd9d9", roller: "#eef2f2", date: "#2a78b5", tri: TRI },
    { id: "bleu", label: "Bleu marine", band: "#1e3a8a", line: "#bfd0ff", roller: "#eef2ff", date: "#1e3a8a", tri: ["#60a5fa", "#38bdf8", "#818cf8", "#a5b4fc", "#93c5fd", "#c7d2fe"] },
    { id: "orange", label: "Orange chantier", band: "#9a3412", line: "#fed7aa", roller: "#fff7ed", date: "#c2410c", tri: ["#fb923c", "#fdba74", "#fbbf24", "#f97316", "#fde68a", "#ea580c"] },
    { id: "vert", label: "Vert nature", band: "#14532d", line: "#bbf7d0", roller: "#f0fdf4", date: "#15803d", tri: ["#4ade80", "#86efac", "#22c55e", "#a7f3d0", "#34d399", "#bef264"] },
    { id: "sobre", label: "Sobre (sans bannière)", band: "#334155", line: "", roller: "", date: "#334155", tri: null, plain: true }
];
export const modeleOf = (id) => PEINTURE_MODELES.find(m => m.id === id) || PEINTURE_MODELES[0];

/** Bannière : bandeau sombre, nom, métier, téléphone, adresse, rouleau et bande de triangles colorés */
export function buildBanner(e, pal) {
    const name = escapeHtml((e.nom || "").toUpperCase());
    const size = name.length <= 16 ? 56 : Math.max(30, Math.floor(56 * 16 / name.length));
    const lines = (e.description || "").split("\n").map(s => s.trim()).filter(Boolean).slice(0, 3);
    let tris = "";
    for (let i = 0, x = 0; x < 993; i++, x += 82) {
        tris += `<polygon points="${x},258 ${x + 82},258 ${x + 41},232" fill="${pal.tri[i % pal.tri.length]}"/>`;
        tris += `<polygon points="${x + 41},232 ${x + 123},232 ${x + 82},258" fill="${pal.tri[(i + 3) % pal.tri.length]}"/>`;
        tris += `<polygon points="${x},0 ${x + 64},0 ${x + 32},7" fill="${pal.tri[(i + 5) % pal.tri.length]}"/>`;
    }
    return `
      <svg class="pb" viewBox="0 0 993 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${name}">
        ${pal.tri ? tris : ""}
        <rect x="0" y="0" width="993" height="232" fill="${pal.band}"/>
        <line x1="0" y1="24" x2="748" y2="24" stroke="${pal.line}" stroke-width="3"/>
        <line x1="0" y1="210" x2="748" y2="210" stroke="${pal.line}" stroke-width="3"/>
        <rect x="748" y="20" width="62" height="168" rx="12" fill="${pal.roller}"/>
        <path d="M790 188 V222 H838 L878 126" fill="none" stroke="${pal.roller}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>
        <rect x="863" y="98" width="125" height="36" rx="10" fill="${pal.roller}"/>
        <g fill="#f4f7f7" font-family="'Arial Narrow','Roboto Condensed',Arial,sans-serif" font-weight="700">
          <text x="372" y="90" font-size="${size}" text-anchor="middle">${name}</text>
          ${lines.map((l, i) => `<text x="372" y="${124 + i * 24}" font-size="17" text-anchor="middle">${escapeHtml(l)}</text>`).join("")}
          ${e.telephone ? `<text x="60" y="190" font-size="29">${escapeHtml(e.telephone)}</text>` : ""}
          ${e.adresse ? `<text x="700" y="190" font-size="17" text-anchor="end">${escapeHtml(e.adresse.split("\n")[0])}</text>` : ""}
        </g>
      </svg>`;
}

const frDate = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString("fr-FR") : "");
const money = (n) => `${formatNumber(n)} CFA`;
const MIN_ROWS = 12; // le tableau est complété par des lignes vides, comme sur le modèle

/** Contenu du devis (sans la feuille) */
export function buildPeintureInner(doc, entete) {
    const p = doc.peinture || {};
    const pal = modeleOf(p.modele);
    const rows = (p.lignes || []).map(l => `
      <tr><td class="c-qty">${escapeHtml(l.qte)} ${escapeHtml(l.unite || "")}</td><td>${escapeHtml(l.designation)}</td>
      <td class="num">${formatNumber(l.prix)}</td><td class="num">${formatNumber(l.qte * l.prix)}</td></tr>`).join("");
    const blank = Math.max(0, MIN_ROWS - (p.lignes || []).length);
    const empty = `<tr class="blank"><td></td><td></td><td></td><td></td></tr>`.repeat(blank);
    const materiel = (p.lignes || []).reduce((s, l) => s + l.qte * l.prix, 0);
    const main = Number(p.mainOeuvre) || 0;
    const total = materiel + main;
    const words = numberToLetters(total);

    const head = entete
        ? (pal.plain
            ? `<div class="pt-plain"><div class="pt-plain-nom">${escapeHtml(entete.nom)}</div>${entete.description ? `<div>${escapeHtml(entete.description).replace(/\n/g, "<br>")}</div>` : ""}<div>${[entete.telephone, entete.adresse].filter(Boolean).map(escapeHtml).join(" · ")}</div></div>`
            : buildBanner(entete, pal))
        : "";

    return `
      <div class="pt" style="--pt:${pal.band}; --ptd:${pal.date}">
        ${head}
        <div class="pt-body">
          <div class="pt-date">${escapeHtml(p.ville || "")}${p.ville ? ", le " : "Le "}${frDate(doc.date)}</div>
          <div class="pt-title">${escapeHtml(p.titre || "Devis Estimatif")}</div>
          <div class="pt-sub">${escapeHtml(p.sousTitre || "")}</div>
          <div class="pt-doit"><b><em><u>Doit :</u></em></b><span>${escapeHtml(doc.client)}</span></div>
          <table class="pt-table">
            <thead><tr><th class="c-qty">Quantité</th><th>Désignation</th><th>Prix Unitaire</th><th>Montant</th></tr></thead>
            <tbody>${rows}${empty}</tbody>
            <tfoot>
              <tr class="dark"><td colspan="3">Total Matériels</td><td>${money(materiel)}</td></tr>
              ${main ? `<tr class="light"><td colspan="3">Main d'œuvre</td><td>${money(main)}</td></tr>` : ""}
              <tr class="dark"><td colspan="3">Total Général</td><td>${money(total)}</td></tr>
            </tfoot>
          </table>
          <p class="pt-words">Arrêté le présent devis à la somme de : <b><em>${escapeHtml(words.charAt(0).toUpperCase() + words.slice(1))} Francs CFA</em></b></p>
        </div>
        <div class="pt-sign"><u><b>${escapeHtml(p.signGauche || "")}</b></u><u><b>${escapeHtml(p.signDroite || "")}</b></u></div>
      </div>`;
}
