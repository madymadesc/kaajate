// Compte Supabase + synchronisation. L'application reste 100 % utilisable sans compte.
import { STORES, dbAllRaw, dbGet, dbPutRaw, dbClearAll, metaGet, metaSet, metaDelete } from "./db.js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";
export const isConfigured = () => !!SUPABASE_URL && !!SUPABASE_KEY;
export const getAuth = async () => (await metaGet("auth")) || null;
const setAuth = (a) => metaSet("auth", a);
function friendly(msg) {
    const m = (msg || "").toLowerCase();
    if (m.includes("invalid login"))
        return "Email ou mot de passe incorrect";
    if (m.includes("already registered"))
        return "Cet email a déjà un compte";
    if (m.includes("email not confirmed"))
        return "Confirmez d'abord votre email";
    if (m.includes("password should be"))
        return "Mot de passe trop court (6 caractères minimum)";
    if (m.includes("rate limit"))
        return "Trop de tentatives, réessayez plus tard";
    return msg || "Erreur inconnue";
}
async function authCall(path, body) {
    if (!isConfigured())
        throw new Error("Compte indisponible : Supabase n'est pas configuré");
    if (!navigator.onLine)
        throw new Error("Connexion internet requise");
    const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok)
        throw new Error(friendly(json.error_description || json.msg || json.message || json.error));
    return json;
}
async function storeSession(json) {
    await setAuth({
        mode: "user",
        email: json.user && json.user.email,
        phone: json.user && json.user.user_metadata && json.user.user_metadata.phone,
        user_id: json.user && json.user.id,
        access_token: json.access_token,
        refresh_token: json.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + (json.expires_in || 3600)
    });
    // Nouveau compte sur l'appareil : tout renvoyer / tout récupérer
    await metaSet("lastPush", 0);
    await metaSet("lastPull", 0);
}
export async function signIn(email, password) {
    const json = await authCall("token?grant_type=password", { email, password });
    await storeSession(json);
}
/** Retourne "confirm" si Supabase demande de confirmer l'email, sinon "ok" */
export async function signUp(email, password, phone) {
    const json = await authCall("signup", { email, password, data: phone ? { phone } : {} });
    if (!json.access_token)
        return "confirm";
    await storeSession(json);
    return "ok";
}
/** Change le mot de passe du compte connecté (après avoir vérifié l'ancien) */
export async function changePassword(current, next) {
    const auth = await getAuth();
    if (!auth || auth.mode !== "user")
        throw new Error("Connectez-vous pour modifier le mot de passe");
    // vérifie l'ancien mot de passe et obtient une session fraîche
    const json = await authCall("token?grant_type=password", { email: auth.email, password: current });
    await storeSession(json);
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: "PUT",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${json.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ password: next })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok)
        throw new Error(friendly(out.error_description || out.msg || out.message || out.error));
}
export async function resetPassword(email) {
    await authCall("recover", { email });
}
export async function continueAsGuest() {
    await setAuth({ mode: "guest" });
}
/** Déconnexion : synchronise d'abord, puis efface les données locales (appareil partagé). */
export async function signOut({ force = false } = {}) {
    // seules les modifications jamais envoyées nécessitent le réseau
    if (await hasPending()) {
        const r = await syncNow();
        if (!r && !force)
            return false; // pas de réseau / échec : rien n'est perdu sans l'accord de l'utilisateur
    }
    await dbClearAll();
    for (const k of ["auth", "lastPush", "lastPull", "lastSyncAt"])
        await metaDelete(k);
    return true;
}
/** Vrai s'il reste des modifications locales non envoyées */
export async function hasPending() {
    const lastPush = (await metaGet("lastPush")) || 0;
    for (const s of STORES)
        for (const r of await dbAllRaw(s))
            if (r.updatedAt > lastPush)
                return true;
    return false;
}
async function getValidToken(auth) {
    if (auth.expires_at && auth.expires_at - 60 > Date.now() / 1000 && auth.access_token)
        return auth.access_token;
    const json = await authCall("token?grant_type=refresh_token", { refresh_token: auth.refresh_token });
    await setAuth({
        mode: "user", email: auth.email, phone: auth.phone, user_id: auth.user_id,
        access_token: json.access_token,
        refresh_token: json.refresh_token || auth.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + (json.expires_in || 3600)
    });
    return json.access_token;
}
/* ---------- Synchronisation (dernière modification gagnante) ---------- */
let running = false;
function emit(text) {
    window.dispatchEvent(new CustomEvent("kaajate:sync", { detail: text }));
}
export async function syncStatusText() {
    const auth = await getAuth();
    if (!auth || auth.mode === "guest")
        return "Mode sans compte : données sur cet appareil";
    const last = await metaGet("lastSyncAt");
    if (!last)
        return "Pas encore synchronisé";
    const d = new Date(last), p2 = (n) => String(n).padStart(2, "0");
    const hm = p2(d.getHours()) + ":" + p2(d.getMinutes());
    return d.toDateString() === new Date().toDateString() ? "Synchronisé à " + hm : `Synchronisé le ${p2(d.getDate())}/${p2(d.getMonth() + 1)} à ${hm}`;
}
/** Retourne true si la synchro a réussi, false sinon (aucune exception levée) */
export async function syncNow() {
    if (running || !navigator.onLine || !isConfigured())
        return false;
    const auth = await getAuth();
    if (!auth || auth.mode !== "user")
        return false;
    running = true;
    emit("Synchronisation…");
    try {
        const token = await getValidToken(auth);
        const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
        const lastPull = (await metaGet("lastPull")) || 0;
        const lastPush = (await metaGet("lastPush")) || 0;
        // 1) Récupérer les changements distants
        const pulled = {};
        let cursor = lastPull;
        let maxPull = lastPull;
        for (;;) {
            const url = `${SUPABASE_URL}/rest/v1/records?select=store,id,data,updated_at&updated_at=gt.${cursor}&order=updated_at.asc&limit=500`;
            const res = await fetch(url, { headers });
            if (!res.ok)
                throw new Error("pull " + res.status);
            const rows = await res.json();
            for (const row of rows) {
                if (STORES.indexOf(row.store) === -1)
                    continue;
                const local = await dbGet(row.store, row.id);
                if (!local || local.updatedAt < row.updated_at) {
                    await dbPutRaw(row.store, row.data);
                }
                pulled[row.store + ":" + row.id] = true;
                if (row.updated_at > maxPull)
                    maxPull = row.updated_at;
            }
            if (rows.length < 500)
                break;
            cursor = rows[rows.length - 1].updated_at;
        }
        // 2) Envoyer les changements locaux
        const toPush = [];
        let maxSeen = lastPush;
        for (const s of STORES) {
            for (const r of await dbAllRaw(s)) {
                if (r.updatedAt > maxSeen)
                    maxSeen = r.updatedAt;
                if (r.updatedAt > lastPush && !pulled[s + ":" + r.id]) {
                    toPush.push({ user_id: auth.user_id, store: s, id: r.id, data: r, updated_at: r.updatedAt, deleted: !!r.deleted });
                }
            }
        }
        for (let i = 0; i < toPush.length; i += 200) {
            const res = await fetch(`${SUPABASE_URL}/rest/v1/records?on_conflict=user_id,store,id`, {
                method: "POST",
                headers: Object.assign({}, headers, { Prefer: "resolution=merge-duplicates,return=minimal" }),
                body: JSON.stringify(toPush.slice(i, i + 200))
            });
            if (!res.ok)
                throw new Error("push " + res.status);
        }
        await metaSet("lastPull", maxPull);
        await metaSet("lastPush", maxSeen);
        await metaSet("lastSyncAt", Date.now());
        if (Object.keys(pulled).length)
            window.dispatchEvent(new Event("kaajate:pulled"));
        emit(await syncStatusText());
        return true;
    }
    catch (e) {
        console.warn("Synchro échouée :", e);
        emit("Synchronisation impossible (réessai automatique)");
        return false;
    }
    finally {
        running = false;
    }
}
/* ---------- Fréquence de la synchronisation automatique ---------- */
export const SYNC_MODES = [
    ["live", "En continu (après chaque modification)"],
    ["1", "Chaque jour"],
    ["3", "Tous les 3 jours"],
    ["7", "Chaque semaine"],
    ["30", "Chaque mois"],
    ["off", "Jamais (bouton seulement)"]
];
export const getSyncMode = () => localStorage.getItem("autoSyncMode") || "live";
export function setSyncMode(mode) {
    localStorage.setItem("autoSyncMode", mode);
    autoSync();
}
async function isDue() {
    const mode = getSyncMode();
    if (mode === "off")
        return false;
    if (mode === "live")
        return true;
    const last = (await metaGet("lastSyncAt")) || 0;
    return Date.now() - last >= Number(mode) * 86400000;
}
async function autoSync() {
    if (await isDue())
        syncNow();
}
/** À appeler une seule fois au démarrage */
export function initAutoSync() {
    let timer = null;
    const later = () => { clearTimeout(timer); if (getSyncMode() === "live")
        timer = setTimeout(syncNow, 3000); };
    window.addEventListener("kaajate:changed", later);
    window.addEventListener("online", autoSync);
    document.addEventListener("visibilitychange", () => { if (!document.hidden)
        autoSync(); });
    setInterval(autoSync, 2 * 60 * 1000);
    autoSync();
}
