// En-têtes pleine largeur (filet, courbes, sobre, vague) : dessinés en SVG sur 1280 unités de large,
// pour être identiques dans l'aperçu, sur la feuille et sur l'image partagée.
import { escapeHtml } from "../utils/utils.js";
import { safeColor, safeImage } from "../utils/security.js";

export const MODELES_IMAGES = ["filet", "courbes", "sobre", "vague"];
const NAVY = "#022055";

const tint = (hex, t) => {
    const h = hex.length < 6 ? [...hex.slice(1, 4)].map(c => c + c).join("") : hex.slice(1, 7);
    return "#" + [0, 2, 4].map(i => { const v = parseInt(h.slice(i, i + 2), 16); return Math.round(v + (255 - v) * t).toString(16).padStart(2, "0"); }).join("");
};

/** Texte SVG, resserré automatiquement s'il dépasse la largeur maximale */
function text(value, x, y, size, max, attrs = "", ratio = .56) {
    if (!value) return "";
    const fit = value.length * size * ratio > max ? ` textLength="${max}" lengthAdjust="spacingAndGlyphs"` : "";
    return `<text x="${x}" y="${y}" font-size="${size}" ${attrs}${fit}>${escapeHtml(value)}</text>`;
}

const ICONS = {
    tel: "M-7-9c2-2 4-2 5 0l2 4-3 3c2 4 4 6 8 8l3-3 4 2c2 1 2 3 0 5s-5 3-10 0S-7 2-9-3s0-4 2-6z",
    mail: "M-10-7h20v14h-20zM-10-7l10 8 10-8",
    lieu: "M0 11C-5 4-8 0-8-4a8 8 0 0 1 16 0c0 4-3 8-8 15zM0-7a3 3 0 1 0 .1 0z"
};
const icon = (k, x, y, color, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="${ICONS[k]}" fill="${k === "mail" ? "none" : color}" fill-rule="evenodd" stroke="${k === "mail" ? color : "none"}" stroke-width="2"/>`;

const contactsOf = (e) => [["tel", e.telephone], ["mail", e.email], ["lieu", (e.adresse || "").replace(/\s*\n\s*/g, ", ")]].filter(c => c[1]);

/** Contacts alignés sur une seule ligne, réduits au besoin */
function contactRow(e, x0, width, y, color, round) {
    const list = contactsOf(e);
    if (!list.length) return "";
    const pad = round ? 58 : 36, gap = 34;
    const chars = list.reduce((s, c) => s + c[1].length, 0);
    const size = Math.min(22, (width - list.length * pad - (list.length - 1) * gap) / (chars * .56));
    const free = width - list.length * pad - chars * size * .56;
    const space = list.length > 1 ? Math.min(60, free / (list.length - 1)) : 0;
    let x = x0 + Math.max(0, (free - space * (list.length - 1)) / 2);
    return list.map(([k, v]) => {
        const w = v.length * size * .56;
        const out = (round ? `<circle cx="${x + 22}" cy="${y}" r="22" fill="${color}"/>${icon(k, x + 22, y, "#fff", 1.05)}` : icon(k, x + 12, y, color))
            + `<text x="${x + pad}" y="${y + size * .35}" font-size="${size}" fill="${NAVY}" textLength="${w}" lengthAdjust="spacingAndGlyphs">${escapeHtml(v)}</text>`;
        x += pad + w + space;
        return out;
    }).join("");
}

export function buildImageHeader(e, modele) {
    const c = safeColor(e.couleur) || safeColor(localStorage.getItem("accent")) || NAVY;
    const soft = c.toLowerCase() === NAVY ? "#d1c5f0" : tint(c, .75);      // couleur claire assortie
    const mid = c.toLowerCase() === NAVY ? "#8a63e0" : tint(c, .4);
    const logo = safeImage(e.logo);
    const img = (x, y, w, h) => logo ? `<image href="${logo}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>` : "";
    const nom = (e.nom || "").trim();
    const [first = "", ...others] = nom.split(/\s+/);
    const rest = others.join(" ");
    const slogan = (e.description || "").split("\n").map(s => s.trim()).filter(Boolean).join(" · ");
    const script = `font-family="'Dancing Script','Great Vibes',cursive" font-style="italic"`;
    let h = 430, art = "";

    if (modele === "filet") {
        const x = logo ? 295 : 50;
        const stacked = contactsOf(e).map(([k, v], i) => `<circle cx="864" cy="${191 + i * 50}" r="18" fill="none" stroke="${c}" stroke-width="1.5"/>${icon(k, 864, 191 + i * 50, c, .9)}${text(v, 894, 198 + i * 50, 21, 360, `fill="${NAVY}"`, .5)}`).join("");
        art = `${img(48, 130, 228, 200)}
          ${text(first.toUpperCase(), x, 228, 94, 800 - x, `font-weight="800" fill="${c}"`, .68)}
          ${text(rest, x + 6, 277, 40, 800 - x, `fill="${c}" letter-spacing="5"`, .68)}
          ${text(slogan, x + 4, 325, 31, 800 - x, `fill="${c}" ${script}`, .45)}
          ${stacked}
          <rect x="46" y="410" width="1188" height="14" fill="${c}"/><path d="M948 414h286v10h-160z" fill="${mid}"/>`;
        h = 440;
    } else if (modele === "courbes") {
        h = 515;
        art = `<defs><linearGradient id="hg-${c.slice(1)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs>
          <path d="M0 512C190 440 330 330 430 240S600 60 685 0H640C560 90 500 180 380 265S150 420 0 455z" fill="${soft}"/>
          <path d="M0 0H645C600 80 520 165 400 250S160 385 0 435z" fill="url(#hg-${c.slice(1)})"/>
          <path d="M0 370C200 345 340 270 450 170S560 40 590 0H555C500 130 270 340 0 395z" fill="#fff" opacity=".3"/>
          <path d="M715 122C760 80 800 40 832 0H935C860 50 780 100 726 126zM772 123C880 70 960 35 1020 0H1098C990 40 880 80 772 123z" fill="url(#hg-${c.slice(1)})"/>
          ${img(52, 58, 285, 237)}
          ${rest
            ? text(first, 950, 282, 104, 420, `font-weight="800" fill="${NAVY}" text-anchor="end"`, .55) + text(rest, 966, 280, 40, 266, `font-weight="700" fill="${NAVY}"`, .52)
            : text(first, 1230, 282, 104, 620, `font-weight="800" fill="${NAVY}" text-anchor="end"`, .55)}
          ${text(slogan, 1230, 328, 31, 640, `fill="${mid}" font-style="italic" text-anchor="end"`, .5)}
          ${slogan ? `<rect x="792" y="346" width="330" height="3" fill="${mid}"/>` : ""}
          <rect x="140" y="412" width="1092" height="66" fill="#fff" opacity=".93"/>
          <path d="M140 412H1232M140 478H1232" stroke="${soft}" stroke-width="1.5"/>
          ${contactRow(e, 148, 1076, 445, c, true)}`;
    } else if (modele === "sobre") {
        const x = logo ? 292 : 78;
        const phones = (e.telephone || "").split("/").map(s => s.trim()).filter(Boolean).map(v => ["tel", v]);
        const lines = phones.concat(contactsOf(e).filter(l => l[0] !== "tel"));
        const right = lines.map(([k, v], i) => {
            const y = 117 + i * 36, w = Math.min(330, v.length * 19 * .56);
            return `${icon(k, 1198 - w - 26, y - 6, "#888", .85)}<text x="1198" y="${y}" font-size="19" fill="#444" text-anchor="end" textLength="${w}" lengthAdjust="spacingAndGlyphs">${escapeHtml(v)}</text>`;
        }).join("");
        const big = first.toUpperCase();
        art = `${img(60, 88, 172, 143)}${logo ? `<rect x="259" y="82" width="1.5" height="165" fill="#ddd"/>` : ""}
          ${text(big, x, 168, 72, 500, `font-weight="700" fill="${c}" letter-spacing="14"`, .86)}
          ${text(rest.toUpperCase(), x + 6, 212, 23, 500, `fill="${c}" letter-spacing="10"`, 1.05)}
          ${right}
          ${text(slogan, 640, 312, 24, 1100, `fill="#555" font-family="Georgia,'Times New Roman',serif" font-style="italic" text-anchor="middle"`, .48)}
          <rect x="78" y="362" width="1123" height="2" fill="#bbb"/>`;
        h = 380;
    } else {
        h = 385;
        const cx = logo ? 745 : 640, size = Math.min(62, (logo ? 880 : 1100) / (first.length * .7 + rest.length * .56 + 1));
        const title = `<text x="${cx}" y="143" text-anchor="middle" fill="#fff" font-size="${size}"><tspan font-weight="800">${escapeHtml(first.toUpperCase())}</tspan>${rest ? `<tspan fill="${soft}" font-weight="300" dx="${size * .35}">|</tspan><tspan dx="${size * .35}" font-size="${size * .72}" letter-spacing="4">${escapeHtml(rest.toUpperCase())}</tspan>` : ""}</text>`;
        art = `<rect width="1280" height="374" fill="${soft}"/>
          <path d="M0 0H1040C1190 30 1215 160 1280 215V225C1150 270 950 285 760 285H0z" fill="${c}"/>
          <path d="M1280 320C1262 355 1250 374 1215 374H1280z" fill="#fff"/>
          <path d="M895 8C1050 20 1140 60 1200 135M0 228C150 268 330 285 470 283M780 281C980 272 1150 245 1280 200" fill="none" stroke="${soft}" stroke-width="2"/>
          ${logo ? `<rect x="38" y="43" width="211" height="190" rx="28" fill="#fff"/>${img(48, 63, 191, 150)}` : ""}
          ${title}
          ${text(slogan, cx, 200, 36, logo ? 880 : 1100, `fill="#fff" ${script} text-anchor="middle"`, .46)}
          ${slogan ? `<rect x="${cx - 200}" y="224" width="385" height="3" fill="${soft}"/>` : ""}
          ${contactRow(e, 50, 1170, 332, c, false)}`;
    }

    // version texte pour les tickets 58 / 80 mm, où le dessin serait illisible
    const ticket = `<div class="hm-ticket">${logo ? `<img class="hd-logo" src="${logo}" alt="">` : ""}<div class="hd-nom">${escapeHtml(nom)}</div>${slogan ? `<div>${escapeHtml(slogan)}</div>` : ""}${contactsOf(e).map(l => `<div>${escapeHtml(l[1])}</div>`).join("")}</div>`;
    return `<div class="hm hm-${modele}"><svg class="hm-svg" viewBox="0 0 1280 ${h}" width="1280" height="${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeHtml(nom)}" font-family="Arial,Helvetica,sans-serif">${art}</svg>${ticket}</div>`;
}
