// Données communes aux reçus, factures et devis
import { dbAll, dbAllRaw, dbGet, dbPut } from "../utils/db.js";
import { getDocSettings, todayStr } from "../utils/utils.js";

export const TYPES = {
    recu: { title: "Reçus", one: "Reçu", label: "REÇU", prefix: "R" },
    facture: { title: "Factures", one: "Facture", label: "FACTURE", prefix: "F", fem: true },
    devis: { title: "Devis", one: "Devis", label: "DEVIS", prefix: "D" }
};
export const EXTRA_LINES = {
    remise: "Remise", ristourne: "Ristourne", main_oeuvre: "Main d'œuvre", frais_service: "Frais de service",
    transport: "Frais de transport", emballage: "Frais d'emballage", autre: "Autre"
};
const NEGATIVE_EXTRAS = ["remise", "ristourne"]; // toujours retranchées
export const signedExtra = (type, montant) => NEGATIVE_EXTRAS.includes(type) ? -Math.abs(montant) : montant;

/** Référence : SIGLE.JJMMAA.HHMM.F01 (numéro du jour, par type) */
export async function nextReference(type) {
    const d = new Date();
    const p = (x) => String(x).padStart(2, "0");
    const day = `${p(d.getDate())}${p(d.getMonth() + 1)}${String(d.getFullYear()).slice(-2)}`;
    const count = (await dbAllRaw("documents")).filter(x => x.type === type && (x.reference || "").includes(`.${day}.`)).length;
    return `${getDocSettings().sigle}.${day}.${p(d.getHours())}${p(d.getMinutes())}.${TYPES[type].prefix}${p(count + 1)}`;
}

export async function getEntetes() {
    return (await dbAll("entetes")).sort((a, b) => a.nom.localeCompare(b.nom));
}
export async function getDefaultEntete() {
    const all = await getEntetes();
    return all.find(e => e.parDefaut) || all[0] || null;
}

export function computeTotals(articles, extraLines, tvaEnabled, tvaRate) {
    const sub = articles.reduce((s, a) => s + a.quantite * a.prixHT, 0);
    const extra = extraLines.reduce((s, l) => s + l.montant, 0);
    const ht = sub + extra;
    const tva = tvaEnabled ? ht * tvaRate / 100 : 0;
    return { totalHT: Math.round(ht), totalTVA: Math.round(tva), totalTTC: Math.round(ht + tva) };
}

/** Anciens documents (version précédente de KaaJate) → format actuel */
export function normalizeDoc(d) {
    if (d.articles) return d;
    return Object.assign({}, d, {
        reference: d.reference || d.number,
        articles: (d.items || []).map(l => ({ description: l.label, quantite: l.qty, prixHT: l.price })),
        extraLines: [], tvaEnabled: false, tvaRate: 0, groupe: d.groupe || "defaut",
        totalHT: d.total, totalTVA: 0, totalTTC: d.total
    });
}

/** Transforme un devis en facture (les devis peinture deviennent des factures standard) ; renvoie la référence */
export async function convertToInvoice(id) {
    const d = normalizeDoc(await dbGet("documents", id));
    const copy = Object.assign({}, d, { type: "facture", reference: await nextReference("facture"), date: todayStr() });
    delete copy.id; delete copy.createdAt; delete copy.updatedAt; delete copy.deleted;
    if (copy.groupe === "peinture") {
        copy.articles = copy.articles.map(a => a.unite ? Object.assign({}, a, { description: `${a.description} (${a.unite})` }) : a);
        delete copy.peinture;
        copy.groupe = undefined;
    }
    await dbPut("documents", copy);
    return copy.reference;
}
