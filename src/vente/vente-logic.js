// Règles métier des ventes, partagées par le service Vente et l'historique des opérations
import { dbGet, dbPut, dbDelete } from "../utils/db.js";
import { getDocSettings } from "../utils/utils.js";
import { nextReference, getDefaultEntete, computeTotals } from "../documents/docdata.js";

/** Annule une vente : stock remis, écritures liées (CA, impayé, coffre) supprimées */
export async function cancelVente(id) {
    const v = await dbGet("ventes", id);
    if (!v) return;
    for (const l of v.items.filter(i => i.pid)) {
        const p = await dbGet("produits", l.pid);
        if (p && !p.deleted) await dbPut("produits", Object.assign({}, p, { stock: p.stock + l.qty }));
    }
    if (v.caId) await dbDelete("ca", v.caId);
    if (v.impayeId) {
        const debt = await dbGet("impayes", v.impayeId);
        for (const p of (debt && debt.payments) || []) if (p.caId) await dbDelete("ca", p.caId);
        await dbDelete("impayes", v.impayeId);
    }
    if (v.coffreId) await dbDelete("coffre", v.coffreId);
    await dbDelete("ventes", id);
}

/** Crée un reçu (service Reçu) à partir d'une vente */
export async function createReceiptFromVente(v) {
    const articles = v.items.map(l => ({ description: l.name, quantite: l.qty, prixHT: l.price }));
    const extraLines = v.remise ? [{ type: "remise", montant: -v.remise }] : [];
    const entete = await getDefaultEntete();
    return dbPut("documents", Object.assign({
        type: "recu", groupe: "defaut", typeRecu: "Vente", isISAGO: false, client: v.client || "Client de passage",
        date: v.date, reference: await nextReference("recu"), enteteId: entete ? entete.id : "",
        articles, extraLines, tvaEnabled: false, tvaRate: 0
    }, computeTotals(articles, extraLines, false, getDocSettings().tvaRate)));
}
