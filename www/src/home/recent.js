// Les dernières opérations, tous services confondus (sans doublons avec les ventes)
import { dbAll } from "../utils/db.js";
import { TYPES } from "../documents/docdata.js";
import { remainingOf } from "../impayes/dettes.js";

const DOC_ICONS = { recu: "fa-receipt", facture: "fa-file-invoice-dollar", devis: "fa-file-signature" };

export async function getRecentOperations(limit = 5) {
    const [ventes, docs, impayes, ca, coffre, registre] =
        await Promise.all(["ventes", "documents", "impayes", "ca", "coffre", "registre"].map(s => dbAll(s)));

    // Une vente crée aussi une écriture de CA, d'impayé ou de coffre : on ne les compte pas deux fois
    const linked = new Set();
    ventes.forEach(v => [v.caId, v.impayeId, v.coffreId].forEach(id => id && linked.add(id)));
    impayes.forEach(l => (l.payments || []).forEach(p => p.caId && linked.add(p.caId)));

    const ops = [];
    ventes.forEach(v => ops.push({ at: v.createdAt, route: "vente", icon: "fa-cash-register", title: `Vente ${v.number}`,
        sub: v.client || "Client de passage", amount: v.total, kind: v.paiement === "credit" ? "neutral" : "in" }));
    docs.forEach(d => ops.push({ at: d.createdAt, route: d.type, icon: DOC_ICONS[d.type], title: `${TYPES[d.type].one} ${d.reference || d.number}`,
        sub: d.client, amount: d.totalTTC !== undefined ? d.totalTTC : d.total, kind: d.type === "recu" ? "in" : "neutral" }));
    impayes.filter(l => !linked.has(l.id)).forEach(l => ops.push({ at: l.createdAt, route: "impayes", icon: "fa-money-bill-wave",
        title: `Impayé : ${l.client}`, sub: l.reason || "À recevoir", amount: l.amount, kind: "neutral" }));
    impayes.forEach(l => (l.payments || []).forEach(p => ops.push({ at: p.at, route: "impayes", icon: "fa-hand-holding-usd",
        title: `Paiement : ${l.client}`, sub: remainingOf(l) === 0 ? "Dette soldée" : "Paiement partiel", amount: p.amount, kind: "in" })));
    ca.filter(e => !linked.has(e.id)).forEach(e => ops.push({ at: e.createdAt, route: "ca", icon: "fa-chart-line",
        title: e.label, sub: "Chiffre d'affaires", amount: e.amount, kind: "in" }));
    coffre.filter(m => !linked.has(m.id)).forEach(m => ops.push({ at: m.createdAt, route: "coffre", icon: "fa-lock",
        title: m.label, sub: m.kind === "entree" ? "Entrée au coffre" : "Sortie du coffre", amount: m.amount, kind: m.kind === "entree" ? "in" : "out" }));
    registre.forEach(r => ops.push({ at: r.createdAt, route: "registre", icon: "fa-book", title: r.designation,
        sub: "Registre", amount: r.montant, kind: "neutral" }));

    return ops.filter(o => o.at).sort((a, b) => b.at - a.at).slice(0, limit);
}

/** « Aujourd'hui 14:05 », « Hier 09:30 » ou la date */
export function whenLabel(ts) {
    const d = new Date(ts);
    const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 86400000);
    if (days <= 0) return `Aujourd'hui ${time}`;
    if (days === 1) return `Hier ${time}`;
    return d.toLocaleDateString("fr-FR");
}
