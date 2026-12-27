// Compte Supabase + synchronisation. L'application reste 100 % utilisable sans compte.
import { STORES, dbAllRaw, dbGet, dbPutRaw, dbClearAll, metaGet, metaSet, metaDelete } from "./db.js";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";
import { isNative, need } from "./native.js";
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
        return "Mot de passe trop court ou trop simple";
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
async function storeSession(json, reset = true) {
    await setAuth({
        mode: "user",
        email: json.user && (json.user.email || (json.user.user_metadata && json.user.user_metadata.email) || ""),
        provider: json.user && json.user.app_metadata && json.user.app_metadata.provider || "email",   // email, google, facebook
        phone: json.user && json.user.user_metadata && json.user.user_metadata.phone,
        user_id: json.user && json.user.id,
        access_token: json.access_token,
        refresh_token: json.refresh_token,
        expires_at: Math.floor(Date.now() / 1000) + (json.expires_in || 3600)
    });
    // Nouvelle connexion sur l'appareil : tout renvoyer / tout récupérer
    if (reset) {
        await metaSet("lastPush", 0);
        await metaSet("lastPull", 0);
    }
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
/* ---------- Connexion avec Google / Facebook (flux PKCE : aucun jeton dans l'adresse de la page) ---------- */
export const OAUTH_PROVIDERS = ["google", "facebook"];
const NATIVE_REDIRECT = "com.kaajate.app://auth";
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Ouvre la page de connexion du fournisseur. Sur le site on quitte la page ; dans l'APK on ouvre le navigateur du téléphone (Google interdit la connexion dans une vue intégrée). */
export async function startOAuth(provider) {
    if (!OAUTH_PROVIDERS.includes(provider))
        throw new Error("Fournisseur inconnu");
    if (!isConfigured())
        throw new Error("Compte indisponible : Supabase n'est pas configuré");
    if (!navigator.onLine)
        throw new Error("Connexion internet requise");
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    localStorage.setItem("oauthVerifier", verifier);
    const redirect = isNative() ? NATIVE_REDIRECT : location.origin + "/";
    const url = `${SUPABASE_URL}/auth/v1/authorize?provider=${provider}&redirect_to=${encodeURIComponent(redirect)}&code_challenge=${challenge}&code_challenge_method=s256`;
    if (isNative())
        await need("Browser").open({ url });
    else
        location.href = url;
}
/** Retour du fournisseur : échange le code reçu contre la session du compte */
export async function finishOAuth(code) {
    const verifier = localStorage.getItem("oauthVerifier");
    if (!verifier)
        throw new Error("Connexion expirée, réessayez");
    localStorage.removeItem("oauthVerifier");
    const json = await authCall("token?grant_type=pkce", { auth_code: code, code_verifier: verifier });
    await storeSession(json);
}
/** Enregistre un nouveau mot de passe avec le jeton du lien « mot de passe oublié » */
export async function setPasswordWithToken(token, password) {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        method: "PUT",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ password })
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok)
        throw new Error(friendly(out.error_description || out.msg || out.message || out.error));
}

/** Change le mot de passe du compte connecté (après avoir vérifié l'ancien) */
export async function changePassword(current, next) {
    const auth = await getAuth();
    if (!auth || auth.mode !== "user")
        throw new Error("Connectez-vous pour modifier le mot de passe");
    // vérifie l'ancien mot de passe et obtient une session fraîche
    const json = await authCall("token?grant_type=password", { email: auth.email, password: current });
    await storeSession(json, false);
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
        mode: "user", email: auth.email, provider: auth.provider, phone: auth.phone, user_id: auth.user_id,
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
    const st = await metaGet("lastStats");
    const when = d.toDateString() === new Date().toDateString() ? "Synchronisé à " + hm : `Synchronisé le ${p2(d.getDate())}/${p2(d.getMonth() + 1)} à ${hm}`;
    return st ? `${when} · reçu ${st.received} · envoyé ${st.sent}` : when;
}
/** Retourne true si la synchro a réussi, false sinon (aucune exception levée) */
let lastError = "";
export const getSyncError = () => lastError;

/** Erreur HTTP de Supabase avec son code (ex. 42501 = accès refusé à la table) */
async function httpError(res, step) {
    let body = {};
    try { body = await res.json(); } catch (e) { /* corps vide */ }
    const err = new Error(`${step} ${res.status}`);
    err.status = res.status;
    err.code = body.code || "";
    err.detail = body.message || body.error_description || body.msg || "";
    return err;
}
/** Explication lisible de l'échec, avec l'action à faire */
function explain(e) {
    if (!navigator.onLine || e instanceof TypeError) return "pas de connexion à Internet";
    if (e.code === "42501" || e.status === 403) return "accès refusé à la table « records » : exécutez le script supabase.sql (GRANT) dans Supabase";
    if (e.code === "PGRST205" || e.code === "42P01" || e.status === 404) return "table « records » introuvable : exécutez le script supabase.sql dans Supabase";
    if (e.status === 401) return "session expirée : déconnectez-vous puis reconnectez-vous";
    return e.detail ? `${e.detail} (${e.status || ""} ${e.code || ""})`.trim() : (e.message || "erreur inconnue");
}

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
        // 1) Récupérer les changements distants (pagination par décalage : sûre même si plusieurs lignes ont la même date)
        const pulled = {};
        let maxPull = lastPull, received = 0;
        for (let offset = 0;; offset += 500) {
            const url = `${SUPABASE_URL}/rest/v1/records?select=store,id,data,updated_at&updated_at=gt.${lastPull}&order=updated_at.asc,store.asc,id.asc&limit=500&offset=${offset}`;
            const res = await fetch(url, { headers });
            if (!res.ok)
                throw await httpError(res, "pull");
            const rows = await res.json();
            for (const row of rows) {
                if (STORES.indexOf(row.store) === -1)
                    continue;
                const local = await dbGet(row.store, row.id);
                if (!local || local.updatedAt < row.updated_at) {
                    await dbPutRaw(row.store, row.data);
                    pulled[row.store + ":" + row.id] = true;
                    received++;
                }
                else if (local.updatedAt === row.updated_at)
                    pulled[row.store + ":" + row.id] = true;   // déjà identique
                // sinon la donnée locale est plus récente : elle sera renvoyée ci-dessous
                if (row.updated_at > maxPull)
                    maxPull = row.updated_at;
            }
            if (rows.length < 500)
                break;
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
                throw await httpError(res, "push");
        }
        await metaSet("lastPull", maxPull);
        await metaSet("lastPush", maxSeen);
        await metaSet("lastStats", { received, sent: toPush.length });
        await metaSet("lastSyncAt", Date.now());
        if (received)
            window.dispatchEvent(new Event("kaajate:pulled"));
        lastError = "";
        emit(await syncStatusText());
        return true;
    }
    catch (e) {
        console.warn("Synchro échouée :", e);
        lastError = explain(e);
        emit("Synchronisation impossible : " + lastError);
        return false;
    }
    finally {
        running = false;
    }
}
/** Retélécharge toutes les données du compte et renvoie toutes celles de cet appareil */
export async function resyncAll() {
    await metaSet("lastPull", 0);
    await metaSet("lastPush", 0);
    return syncNow();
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
