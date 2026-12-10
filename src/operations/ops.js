// Toutes les opérations (ventes, documents, impayés, paiements, CA, épargne, registre, coffre) et leurs actions
import { dbAll, dbGet, dbPut, dbDelete } from "../utils/db.js";
import { escapeHtml, formatMoney, formatNumber, navigateTo, confirmation, toast } from "../utils/utils.js";
import { openDetail } from "../utils/detail.js";
import { setPending } from "../utils/pending.js";
import { enableSwipe } from "../utils/swipe.js";
import { TYPES, normalizeDoc, convertToInvoice } from "../documents/docdata.js";
import { PrintPreview } from "../documents/print.js";
import { paidOf, remainingOf } from "../impayes/dettes.js";
import { cancelVente, createReceiptFromVente } from "../vente/vente-logic.js";

export const OP_FILTERS = [
    ["all", "Tous les services"], ["vente", "Ventes"], ["recu", "Reçus"], ["facture", "Factures"], ["devis", "Devis"],
    ["impayes", "Impayés"], ["paiement", "Paiements d'impayés"], ["ca", "Chiffre d'affaires"], ["epargne", "Épargne"],
    ["registre", "Registre"], ["coffre", "Coffre"]
];
const DOC_ICONS = { recu: "fa-receipt", facture: "fa-file-invoice-dollar", devis: "fa-file-signature" };
const two = (n) => String(n).padStart(2, "0");
const localDay = (ts) => { const d = new Date(ts || 0); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const dayOf = (r) => (typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(r.date) ? r.date.slice(0, 10) : localDay(r.createdAt));

/** « Aujourd'hui », « Hier » ou « 03 décembre 2026 » */
export function dayLabel(day, short = false) {
    const today = localDay(Date.now()), yesterday = localDay(Date.now() - 86400000);
    if (day === today) return "Aujourd'hui";
    if (day === yesterday) return "Hier";
    return new Date(day + "T00:00:00").toLocaleDateString("fr-FR", short ? { day: "2-digit", month: "2-digit", year: "numeric" } : { day: "2-digit", month: "long", year: "numeric" });
}

export async function getOperations() {
    const [ventes, docs, impayes, ca, coffre, registre, epargne] =
        await Promise.all(["ventes", "documents", "impayes", "ca", "coffre", "registre", "epargne"].map(s => dbAll(s)));
    // Une vente ou un paiement crée aussi une écriture de CA/impayé/coffre : on ne les compte pas deux fois
    const linked = new Set();
    ventes.forEach(v => [v.caId, v.impayeId, v.coffreId].forEach(id => id && linked.add(id)));
    impayes.forEach(l => (l.payments || []).forEach(p => p.caId && linked.add(p.caId)));

    const ops = [];
    const add = (o) => ops.push(Object.assign({ tone: "neutral" }, o));
    ventes.forEach(v => add({ kind: "vente", store: "ventes", id: v.id, route: "vente", icon: "fa-cash-register", title: `Vente ${v.number}`,
        sub: v.client || "Client de passage", amount: v.total, tone: v.paiement === "credit" ? "neutral" : "in", day: dayOf(v), at: v.createdAt }));
    docs.forEach(d => { const n = normalizeDoc(d); add({ kind: n.type, store: "documents", id: d.id, route: n.groupe === "peinture" ? "devispeinture" : n.type,
        icon: n.groupe === "peinture" ? "fa-paint-roller" : DOC_ICONS[n.type], title: `${TYPES[n.type].one} ${n.reference}`, sub: n.client,
        amount: n.totalTTC, tone: n.type === "recu" ? "in" : "neutral", day: dayOf(n), at: d.createdAt }); });
    impayes.forEach(l => {
        add({ kind: "impayes", store: "impayes", id: l.id, route: "impayes", icon: "fa-money-bill-wave", title: `Impayé : ${l.client}`, sub: l.reason || "À recevoir", amount: l.amount, day: dayOf(l), at: l.createdAt });
        (l.payments || []).forEach(p => add({ kind: "paiement", store: "impayes", id: l.id, payId: p.id, route: "impayes", icon: "fa-hand-holding-usd",
            title: `Paiement : ${l.client}`, sub: remainingOf(l) === 0 ? "Dette soldée" : "Paiement partiel", amount: p.amount, tone: "in", day: p.date || dayOf(l), at: p.at }));
    });
    ca.filter(e => !linked.has(e.id)).forEach(e => add({ kind: "ca", store: "ca", id: e.id, route: "ca", icon: "fa-chart-line", title: e.label,
        sub: "Chiffre d'affaires", amount: e.amount, tone: "in", day: dayOf(e), at: e.createdAt }));
    epargne.forEach(t => add({ kind: "epargne", store: "epargne", id: t.id, route: "epargne", icon: "fa-piggy-bank", title: `Épargne : ${t.client}`,
        sub: t.kind === "depot" ? "Dépôt" : "Retrait", amount: t.amount, tone: t.kind === "depot" ? "in" : "out", day: dayOf(t), at: t.createdAt }));
    registre.forEach(r => add({ kind: "registre", store: "registre", id: r.id, route: "registre", icon: "fa-book", title: r.designation, sub: "Registre",
        amount: r.montant, day: dayOf(r), at: r.createdAt }));
    if (!localStorage.getItem("coffrePin")) {   // un coffre verrouillé reste confidentiel
        coffre.filter(m => !linked.has(m.id)).forEach(m => add({ kind: "coffre", store: "coffre", id: m.id, route: "coffre", icon: "fa-lock", title: m.label,
            sub: m.kind === "entree" ? "Entrée au coffre" : "Sortie du coffre", amount: m.amount, tone: m.kind === "entree" ? "in" : "out", day: dayOf(m), at: m.createdAt }));
    }
    ops.forEach(o => { o.key = `${o.store}:${o.id}:${o.payId || ""}`; });
    return ops.filter(o => o.day).sort((a, b) => b.day.localeCompare(a.day) || (b.at || 0) - (a.at || 0));
}

/** Contenu d'une ligne d'opération (icône, titre, détail, montant signé) */
export function opItemHtml(op, withDay = false) {
    const sign = op.tone === "in" ? "+" : op.tone === "out" ? "−" : "";
    const time = op.at ? new Date(op.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
    return `
      <div class="op-icon ${op.tone}"><i class="fas ${op.icon}"></i></div>
      <div class="item-main"><div class="item-title">${escapeHtml(op.title)}</div>
        <div class="item-sub">${escapeHtml(op.sub)} · ${withDay ? dayLabel(op.day, true) + (time ? " " + time : "") : time}</div></div>
      <div class="item-right ${op.tone}">${sign}${formatNumber(op.amount)}</div>`;
}

let preview = null;
const getPreview = () => preview || (preview = new PrintPreview());

/* ---------------- Détail (toucher) ---------------- */
export async function viewOperation(op, onChange) {
    const act = { onEdit: () => editOperation(op, onChange), onDelete: () => deleteOperation(op, onChange) };
    if (op.kind === "recu" || op.kind === "facture" || op.kind === "devis") {
        const doc = await dbGet("documents", op.id);
        if (!doc) return;
        const entete = doc.enteteId ? await dbGet("entetes", doc.enteteId) : null;
        getPreview().open(normalizeDoc(doc), entete && !entete.deleted ? entete : null,
            op.kind === "devis" ? { onConvert: async () => { toast(`Facture ${await convertToInvoice(op.id)} créée`, 3000, "success"); if (onChange) onChange(); } } : {});
        return;
    }
    if (op.kind === "vente") {
        const v = await dbGet("ventes", op.id);
        if (!v) return;
        const pay = { especes: "Espèces", mobile: "Mobile Money", credit: "À crédit" }[v.paiement];
        openDetail({
            title: v.number,
            html: `<table class="doc-table"><thead><tr><th>Article</th><th class="num">Qté</th><th class="num">Total</th></tr></thead><tbody>${
                v.items.map(l => `<tr><td>${escapeHtml(l.name)}</td><td class="num">${l.qty}</td><td class="num">${formatNumber(l.qty * l.price)}</td></tr>`).join("")}</tbody></table>`,
            rows: [["Client", v.client || "Client de passage"], ["Paiement", pay], ["Remise", v.remise ? formatMoney(v.remise) : ""], ["Total", formatMoney(v.total)]],
            extra: [{ label: "Créer un reçu", icon: "fa-receipt", onClick: async () => { await createReceiptFromVente(v); toast("Reçu créé dans le service Reçu", 3000, "success"); if (onChange) onChange(); } }],
            onDelete: act.onDelete
        });
        return;
    }
    if (op.kind === "impayes" || op.kind === "paiement") {
        const l = await dbGet("impayes", op.id);
        if (!l) return;
        const p = op.payId ? (l.payments || []).find(x => x.id === op.payId) : null;
        openDetail({
            title: op.kind === "paiement" ? "Paiement d'impayé" : "Impayé",
            rows: p
                ? [["Client", l.client], ["Montant payé", formatMoney(p.amount)], ["Date", p.date], ["Note", p.note], ["Reste de la dette", formatMoney(remainingOf(l))]]
                : [["Client", l.client], ["Montant dû", formatMoney(l.amount)], ["Déjà payé", formatMoney(paidOf(l))], ["Reste", formatMoney(remainingOf(l))], ["Date", l.date], ["Motif", l.reason]],
            extra: [{ label: "Ouvrir dans Impayés", icon: "fa-money-bill-wave", onClick: () => { setPending("impayes", l.id, "line"); navigateTo("impayes"); } }],
            onEdit: p ? undefined : act.onEdit, onDelete: act.onDelete
        });
        return;
    }
    const rec = await dbGet(op.store, op.id);
    if (!rec) return;
    const rows = {
        ca: [["Libellé", rec.label], ["Montant", formatMoney(rec.amount)], ["Date", rec.date], ["Catégorie", rec.category]],
        epargne: [["Client", rec.client], ["Type", rec.kind === "depot" ? "Dépôt" : "Retrait"], ["Montant", formatMoney(rec.amount)], ["Date", rec.date], ["Note", rec.note]],
        registre: [["Désignation", rec.designation], ["Montant", formatMoney(rec.montant)], ["Date", rec.date]],
        coffre: [["Motif", rec.label], ["Type", rec.kind === "entree" ? "Entrée" : "Sortie"], ["Montant", formatMoney(rec.amount)], ["Date", rec.date]]
    }[op.kind];
    openDetail({ title: op.title, rows, ...act });
}

/* ---------------- Modification (glisser à gauche) ---------------- */
export function editOperation(op) {
    if (op.kind === "vente") { toast("Une vente ne se modifie pas : annulez-la (glisser à droite) puis refaites-la", 4000, "info"); return; }
    if (op.kind === "paiement") { setPending("impayes", op.id, "line"); navigateTo("impayes"); return; }
    if (op.store === "documents" && op.route === "devispeinture") sessionStorage.setItem("editPeinture", op.id);
    else setPending(op.store, op.id);
    navigateTo(op.route);
}

/* ---------------- Suppression (glisser à droite) ---------------- */
export function deleteOperation(op, onChange) {
    const messages = { vente: "Annuler cette vente ? Le stock et les écritures liées seront remis en état.", paiement: "Annuler ce paiement ? Le montant sera remis dans la dette." };
    confirmation(messages[op.kind] || "Supprimer cette opération ?", async () => {
        if (op.kind === "vente") await cancelVente(op.id);
        else if (op.kind === "paiement") {
            const l = await dbGet("impayes", op.id);
            const p = l && (l.payments || []).find(x => x.id === op.payId);
            if (!p) return;
            if (p.caId) await dbDelete("ca", p.caId);
            await dbPut("impayes", Object.assign({}, l, { payments: l.payments.filter(x => x.id !== op.payId) }));
        } else if (op.kind === "epargne") {
            const t = await dbGet("epargne", op.id);
            const bal = (await dbAll("epargne")).filter(x => x.client.toLowerCase() === t.client.toLowerCase() && x.id !== t.id).reduce((s, x) => s + (x.kind === "depot" ? x.amount : -x.amount), 0);
            if (t.kind === "depot" && bal < 0) { toast("Supprimez d'abord les retraits qui dépendent de ce dépôt", 4000, "error"); return; }
            await dbDelete("epargne", op.id);
        } else await dbDelete(op.store, op.id);
        toast("Opération supprimée", 2500, "info");
        if (onChange) onChange();
    });
}

/** Toucher / glisser à gauche / glisser à droite sur une liste d'opérations */
export function enableOpGestures(listEl, getOp, onChange) {
    enableSwipe(listEl, {
        item: ".item",
        onTap: (el) => { const op = getOp(el); if (op) viewOperation(op, onChange); },
        onEdit: (el) => { const op = getOp(el); if (op) editOperation(op); },
        onDelete: (el) => { const op = getOp(el); if (op) deleteOperation(op, onChange); }
    });
}
