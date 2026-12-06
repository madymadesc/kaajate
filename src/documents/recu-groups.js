// Groupes de reçus : ISAGO, Énergie, TV/Média, Mobile Money (le groupe « Défaut » utilise le formulaire standard)
import { escapeHtml } from "../utils/utils.js";

const CLIENT = { id: "client", label: "Client", ph: "Nom du client", req: true };
const MONTANT = { id: "montant", label: "Montant (FCFA)", type: "number", req: true };
const FRAIS = { id: "fraisService", label: "Frais de service (FCFA)", type: "number", value: 0 };

export const GROUPS = {
    isago: { label: "ISAGO", quick: true, fields: [
        CLIENT,
        { id: "numAbonne", label: "N° d'abonné", req: true },
        MONTANT,
        { id: "volume", label: "Volume", ph: "Ex : 63.6 kWh" },
        { id: "codeCredit", label: "Code de crédit", ph: "7359 2220 8090 7707 0479", mono: true }] },
    energie: { label: "Énergie (EDM SA, SOMAGEP)", fields: [
        { id: "typeRecu", label: "Fournisseur", type: "select", options: ["EDM SA", "SOMAGEP SA"], req: true },
        CLIENT,
        { id: "numAbonne", label: "N° d'abonné", ph: "Ex : 80078061993", req: true },
        { id: "periode", label: "Période", ph: "Ex : Octobre 2026" },
        { id: "numFacture", label: "N° de facture", ph: "Ex : FAC-2026-001" },
        { id: "methodePaiement", label: "Méthode de paiement", type: "select", options: ["EDM Sarali", "Orange Money", "Wave", "Moov Money", "Sama Money"], req: true },
        FRAIS, MONTANT] },
    tv: { label: "TV / Média (CANAL+, Start Times…)", fields: [
        { id: "typeRecu", label: "Opérateur", type: "select", options: ["CANAL+", "Start Times", "Malivision"], req: true },
        CLIENT,
        { id: "numAbonne", label: "N° d'abonné", ph: "Ex : 0123456789", req: true },
        { id: "formule", label: "Formule", ph: "Ex : Access+, Évasion…" },
        { id: "periode", label: "Période", ph: "Ex : Octobre 2026" },
        { id: "methodePaiement", label: "Méthode de paiement", type: "select", options: ["Orange Money", "Moov Money", "Wave", "Sama Money", "Espèces"], req: true },
        FRAIS, MONTANT] },
    mobile: { label: "Mobile Money", fields: [
        { id: "typeRecu", label: "Service", type: "select", options: ["Orange Money", "Sama Money", "Wave", "Moov Money", "InTouch", "Ecobank Mobile"], req: true },
        { id: "typeTransfert", label: "Type de transfert", type: "select", options: ["National", "International"], req: true },
        { id: "expediteur", label: "Expéditeur", ph: "Nom de l'expéditeur", req: true },
        { id: "destinataire", label: "Destinataire", ph: "Nom du destinataire", req: true },
        { id: "idTransaction", label: "ID de transaction", ph: "Ex : TXN123456789", req: true },
        MONTANT] },
    defaut: { label: "Autre (articles, TVA…)", standard: true }
};

export function renderGroupFields(container, key, values = {}) {
    container.innerHTML = GROUPS[key].fields.map(f => {
        const v = values[f.id] !== undefined ? values[f.id] : (f.value !== undefined ? f.value : "");
        const label = `<label for="rf-${f.id}">${f.label}${f.req ? " *" : ""}</label>`;
        if (f.type === "select") {
            return `<div class="field">${label}<select id="rf-${f.id}" class="input"><option value="">Sélectionner…</option>${
                f.options.map(o => `<option value="${escapeHtml(o)}" ${o === v ? "selected" : ""}>${escapeHtml(o)}</option>`).join("")}</select></div>`;
        }
        return `<div class="field">${label}<input id="rf-${f.id}" class="input ${f.mono ? "mono" : ""}" type="${f.type || "text"}" ${f.type === "number" ? 'min="0" step="1" inputmode="numeric"' : ""}
                placeholder="${escapeHtml(f.ph || "")}" value="${escapeHtml(v)}" /></div>`;
    }).join("");
}

export function readGroupValues(key) {
    const v = {};
    GROUPS[key].fields.forEach(f => {
        const el = document.getElementById("rf-" + f.id);
        const raw = el ? el.value.trim() : "";
        v[f.id] = f.type === "number" ? (parseFloat(raw) || 0) : raw;
    });
    return v;
}

/** Message d'erreur (ou null) selon les champs obligatoires */
export function validateGroup(key, v) {
    for (const f of GROUPS[key].fields) {
        if (f.req && (f.type === "number" ? !(v[f.id] > 0) : !v[f.id])) return `${f.label} : champ requis`;
    }
    return null;
}

export function groupTotal(key, v) {
    return (v.montant || 0) + ((key === "energie" || key === "tv") ? (v.fraisService || 0) : 0);
}

/** Construit les champs spécifiques du document selon le groupe (même format que CSC Print) */
export function buildGroupDoc(key, v) {
    const montant = Math.round(v.montant);
    const frais = Math.round(v.fraisService || 0);
    const base = { groupe: key, typeRecu: v.typeRecu || "", tvaEnabled: false, tvaRate: 0, totalTVA: 0, isISAGO: key === "isago" };
    if (key === "isago") return Object.assign(base, {
        typeRecu: "ISAGO", client: v.client, numAbonne: v.numAbonne, volume: v.volume, codeCredit: v.codeCredit.toUpperCase(),
        articles: [{ description: `ISAGO N° ${v.numAbonne}`, quantite: 1, prixHT: montant }], extraLines: [], totalHT: montant, totalTTC: montant });
    if (key === "mobile") return Object.assign(base, {
        client: v.expediteur, typeTransfert: v.typeTransfert, expediteur: v.expediteur, destinataire: v.destinataire, idTransaction: v.idTransaction,
        articles: [{ description: `${v.typeRecu} - ${v.typeTransfert}`, quantite: 1, prixHT: montant }], extraLines: [], totalHT: montant, totalTTC: montant });
    const desc = key === "energie" ? `${v.typeRecu} - ${v.periode || "Facture"}` : `${v.typeRecu} - ${v.formule || v.periode || "Abonnement"}`;
    return Object.assign(base, {
        client: v.client, numAbonne: v.numAbonne, periode: v.periode, methodePaiement: v.methodePaiement, fraisService: frais,
        numFacture: v.numFacture, formule: v.formule,
        articles: [{ description: desc, quantite: 1, prixHT: montant }],
        extraLines: frais > 0 ? [{ type: "frais_service", montant: frais }] : [],
        totalHT: montant, totalTTC: montant + frais });
}

/** Saisie rapide ISAGO : détecte les infos dans un texte collé */
export function analyzeText(text) {
    const r = { client: "", telephone: "", numAbonne: "", codeCredit: "", montant: "", volume: "" };
    const t = text.replace(/\r\n/g, "\n").trim();
    const lines = t.split("\n").map(l => l.trim()).filter(Boolean);

    const code = t.match(/\b(\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{4})\b/) || t.match(/\b(\d{20})\b/);
    if (code) r.codeCredit = code[1].replace(/[-\s]/g, "").replace(/(\d{4})(?=\d)/g, "$1 ");

    const vol = t.match(/\b(\d+[.,]?\d*)\s*(kwh|kw)\b/i);
    if (vol) r.volume = `${vol[1].replace(",", ".")} kWh`;

    const numPatterns = [
        /compteur\s*[:=]?\s*(\d{11}|\d{13})(?!\d)/i,
        /(?:n°|numéro|num|no)\s*(?:abonné|abonne|compteur)\s*[:=]?\s*(\d{11}|\d{13})(?!\d)/i,
        /abonn[ée]\s*[:=]?\s*(\d{11}|\d{13})(?!\d)/i,
        /(?:n°|numéro|num|no)\s*[:=]?\s*(\d{11}|\d{13})(?!\d)/i
    ];
    for (const p of numPatterns) { const m = t.match(p); if (m) { r.numAbonne = m[1]; break; } }
    if (!r.numAbonne) {
        const skip = /client|nom|montant|total|code|volume|kwh|fcfa/i;
        const plain = r.codeCredit.replace(/\s/g, "");
        for (const line of lines) {
            if (skip.test(line)) continue;
            const m = (line.match(/\d{11,13}/g) || []).find(n => (n.length === 11 || n.length === 13) && n !== plain);
            if (m) { r.numAbonne = m; break; }
        }
    }

    const cm = t.match(/(?:client|nom)\s*:?\s*(.+?)(?:\s+TL\s+(\d+))?(?:\n|$)/i);
    if (cm) {
        r.client = cm[1].replace(/\s*TL\s*\d+$/i, "").trim();
        if (cm[2]) r.telephone = cm[2];
    }

    const montantPatterns = [
        /montant\s*(?:total|ttc)?\s*:?\s*(\d[\d\s]*(?:[.,]\d+)?)/i,
        /total\s*:?\s*(\d[\d\s]*(?:[.,]\d+)?)/i,
        /\b(\d[\d\s]*(?:[.,]\d+)?)\s*(?:fcfa|xof)\b/i,
        /\b(\d[\d\s]{0,20})\s*F\b/
    ];
    for (const p of montantPatterns) { const m = t.match(p); if (m) { r.montant = m[1].trim(); break; } }
    return r;
}

export function toAmount(raw) {
    const n = parseFloat(String(raw).replace(/\s/g, "").replace(",", ".").replace(/[^\d.]/g, ""));
    return isNaN(n) ? 0 : Math.round(n);
}

/** Remplit les champs ISAGO du formulaire à partir d'un texte collé ; renvoie les libellés détectés */
export function quickFillFields(text) {
    const r = analyzeText(text);
    const found = [];
    const set = (id, v, label) => { if (v) { const el = document.getElementById("rf-" + id); if (el) { el.value = v; found.push(label); } } };
    set("client", r.client, "Client");
    set("numAbonne", r.numAbonne, "N° abonné");
    set("volume", r.volume, "Volume");
    set("codeCredit", r.codeCredit, "Code");
    set("montant", r.montant ? toAmount(r.montant) || "" : "", "Montant");
    return found;
}
