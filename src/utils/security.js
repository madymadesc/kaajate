// Outils de sécurité : validation et nettoyage de tout ce qui vient de l'extérieur
// (sauvegarde importée, données du cloud, saisie) avant de l'afficher ou de l'enregistrer.

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const IMG_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const FORBIDDEN_KEYS = ["__proto__", "constructor", "prototype"];

export const isSafeId = (id) => typeof id === "string" && ID_RE.test(id);

/** Couleur CSS sûre (#rgb, #rrggbb...) ou chaîne vide */
export const safeColor = (c) => (typeof c === "string" && COLOR_RE.test(c) ? c : "");

/** Image sûre : uniquement une image intégrée (data:image/...;base64,...) de moins de 2 Mo, sinon chaîne vide */
export const safeImage = (src) => (typeof src === "string" && src.length < 2800000 && IMG_RE.test(src) ? src : "");

/** Valeur choisie dans une liste fermée, sinon la valeur par défaut */
export const oneOf = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/**
 * Copie propre d'un enregistrement venant de l'extérieur : objet simple, sans clés dangereuses
 * (pollution de prototype), avec un identifiant valide. Retourne null si l'enregistrement est refusé.
 */
export function cleanRecord(rec) {
    if (!rec || typeof rec !== "object" || Array.isArray(rec)) return null;
    let copy;
    try {
        copy = JSON.parse(JSON.stringify(rec), (k, v) => (FORBIDDEN_KEYS.includes(k) ? undefined : v));
    } catch (e) {
        return null;
    }
    if (!isSafeId(copy.id)) return null;
    return copy;
}

/* ---------- Code PIN : hachage salé et lent (PBKDF2) ---------- */
const enc = new TextEncoder();
const toB64 = (u8) => btoa(String.fromCharCode(...u8));
const fromB64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const ITERATIONS = 150000;

async function pbkdf2(pin, salt) {
    if (!(window.crypto && window.crypto.subtle)) throw new Error("Contexte non sécurisé : utilisez la version HTTPS");
    const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
    return toB64(new Uint8Array(bits));
}

/** Enregistrement du code : sel aléatoire + empreinte (le code lui-même n'est jamais conservé) */
export async function makePinRecord(pin) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return { v: 2, s: toB64(salt), h: await pbkdf2(pin, salt), n: pin.length };
}

/** Vérifie un code. `legacy` sert à reconnaître l'ancien format (simple chaîne) pour le migrer. */
export async function verifyPin(pin, stored, legacy) {
    if (typeof stored === "string") return legacy ? legacy(pin) === stored : false;
    if (!stored || stored.v !== 2) return false;
    const h = await pbkdf2(pin, fromB64(stored.s));
    let diff = h.length ^ stored.h.length;   // comparaison à temps constant
    for (let i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ (stored.h.charCodeAt(i) || 0);
    return diff === 0;
}

/* ---------- Limite d'essais : après 5 erreurs, attente de plus en plus longue (30 s, 1 min, 2 min... 1 h) ---------- */
const readFails = (key) => { try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) { return {}; } };
/** Secondes restantes avant le prochain essai autorisé (0 = autorisé) */
export const lockoutLeft = (key) => Math.max(0, Math.ceil(((readFails(key).until || 0) - Date.now()) / 1000));
export function lockoutFail(key) {
    const n = (readFails(key).n || 0) + 1;
    const until = n >= 5 ? Date.now() + Math.min(3600, 30 * 2 ** (n - 5)) * 1000 : 0;
    localStorage.setItem(key, JSON.stringify({ n, until }));
}
export const lockoutReset = (key) => localStorage.removeItem(key);
export const fmtWait = (s) => (s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`);
