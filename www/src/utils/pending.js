// Modification demandée depuis « Opérations » : le service ciblé ouvre directement l'élément
export function setPending(store, id, mode = "") { sessionStorage.setItem("pendingEdit", JSON.stringify({ store, id, mode })); }
export function takePending(...stores) {
    try {
        const p = JSON.parse(sessionStorage.getItem("pendingEdit") || "null");
        if (p && stores.includes(p.store)) { sessionStorage.removeItem("pendingEdit"); return p; }
    } catch (e) { /* ignoré */ }
    return null;
}
