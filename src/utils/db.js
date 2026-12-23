import { cleanRecord, isSafeId } from "./security.js";
export const STORES = ["clients", "impayes", "rappels", "ca", "registre", "masters", "produits", "documents", "ussd", "services", "settings", "entetes", "ventes", "coffre", "epargne"];
const DB_NAME = "kaajate";
const DB_VERSION = 4;
let dbPromise = null;
function openDb() {
    if (!dbPromise) {
        dbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                STORES.forEach(s => {
                    if (!db.objectStoreNames.contains(s))
                        db.createObjectStore(s, { keyPath: "id" });
                });
                if (!db.objectStoreNames.contains("meta"))
                    db.createObjectStore("meta", { keyPath: "key" });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    return dbPromise;
}
function request(store, mode, fn) {
    return openDb().then(db => new Promise((resolve, reject) => {
        const t = db.transaction(store, mode);
        const r = fn(t.objectStore(store));
        t.oncomplete = () => resolve(r.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
    }));
}
export function uid() {
    const c = window.crypto;
    if (c && c.randomUUID)
        return c.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
function changed() {
    window.dispatchEvent(new Event("kaajate:changed"));
}
/** Enregistrements non supprimés */
export async function dbAll(store) {
    const all = await request(store, "readonly", s => s.getAll());
    return all.filter(r => !r.deleted);
}
/** Tous les enregistrements, y compris supprimés (pour la synchro) */
export function dbAllRaw(store) {
    return request(store, "readonly", s => s.getAll());
}
export function dbGet(store, id) {
    return request(store, "readonly", s => s.get(id));
}
/** Crée ou met à jour (id généré si absent) */
export async function dbPut(store, rec) {
    const now = Date.now();
    let full = Object.assign({}, rec);
    if (!isSafeId(full.id))
        full.id = uid();   // identifiant absent ou douteux : on en crée un nouveau
    full = cleanRecord(full) || { id: uid() };
    if (!full.createdAt)
        full.createdAt = now;
    full.updatedAt = now;
    full.deleted = false;
    await request(store, "readwrite", s => s.put(full));
    changed();
    return full;
}
export async function dbDelete(store, ids) {
    const list = Array.isArray(ids) ? ids : [ids];
    for (const id of list) {
        const rec = await dbGet(store, id);
        if (rec) {
            rec.deleted = true;
            rec.updatedAt = Date.now();
            await request(store, "readwrite", s => s.put(rec));
        }
    }
    changed();
}
/** Écriture brute pour la synchro (ne touche pas updatedAt, ne déclenche pas de synchro) */
export function dbPutRaw(store, rec) {
    const clean = cleanRecord(rec);   // refuse les identifiants et clés dangereux (données du cloud, sauvegarde importée)
    if (!clean || STORES.indexOf(store) === -1)
        return Promise.resolve();
    return request(store, "readwrite", s => s.put(clean));
}
export function dbClearAll() {
    return openDb().then(db => new Promise((resolve, reject) => {
        const t = db.transaction(STORES, "readwrite");
        STORES.forEach(s => t.objectStore(s).clear());
        t.oncomplete = () => { changed(); resolve(); };
        t.onerror = () => reject(t.error);
    }));
}
/* ---------- meta (session, curseurs de synchro, etc.) ---------- */
export async function metaGet(key) {
    const r = await request("meta", "readonly", s => s.get(key));
    return r ? r.value : undefined;
}
export function metaSet(key, value) {
    return request("meta", "readwrite", s => s.put({ key, value }));
}
export function metaDelete(key) {
    return request("meta", "readwrite", s => s.delete(key));
}
/* ---------- Migration depuis l'ancien localStorage (une seule fois) ---------- */
function readLS(key, fallback) {
    try {
        return JSON.parse(localStorage.getItem(key) || "null") || fallback;
    }
    catch (e) {
        return fallback;
    }
}
export async function migrateFromLocalStorage() {
    if (await metaGet("migrated"))
        return;
    const now = Date.now();
    const put = (store, rec) => request(store, "readwrite", s => s.put(Object.assign({ id: uid(), createdAt: now, updatedAt: now, deleted: false }, rec)));
    for (const c of readLS("clients", []))
        await put("clients", c);
    const imp = readLS("impayes", {});
    for (const client of Object.keys(imp)) {
        for (const l of imp[client])
            await put("impayes", { client, amount: l.amount, date: l.date || "", reason: l.reason || "" });
    }
    for (const r of readLS("rappels", []))
        await put("rappels", r);
    for (const e of readLS("ca-entries", []))
        await put("ca", e);
    for (const e of readLS("registre_entries", []))
        await put("registre", Object.assign({}, e, { createdAt: Number(e.id) || now }));
    for (const m of readLS("masters_v1", []))
        await put("masters", Object.assign({}, m, { createdAt: Number(m.id) || now }));
    await metaSet("migrated", true);
    // Les anciennes clés localStorage sont conservées comme sauvegarde.
}
