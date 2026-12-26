// Mise à jour de l'APK : compare la version installée à celle annoncée dans update.json (dépôt GitHub),
// puis télécharge l'APK depuis la release GitHub correspondante.
import { isNative } from "./native.js";
import { APP_VERSION } from "./version.js";
import { GITHUB_REPO } from "./config.js";
import { showPopup, escapeHtml } from "./utils.js";

const UPDATE_JSON = `https://raw.githubusercontent.com/${GITHUB_REPO}/HEAD/update.json`;
const DOWNLOAD_PREFIX = `https://github.com/${GITHUB_REPO}/releases/download/`;
const CACHE_KEY = "updateInfo", EVERY = 6 * 3600 * 1000;

const parse = (v) => (typeof v === "string" && /^\d+\.\d+\.\d+$/.test(v) ? v.split(".").map(Number) : null);
/** Vrai si la version a est plus récente que b */
export function isNewer(a, b) {
    const x = parse(a), y = parse(b);
    if (!x || !y) return false;
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
}

async function getJson(url, headers) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    try {
        const r = await fetch(url, { cache: "no-store", signal: ctl.signal, headers });
        if (!r.ok) throw new Error("HTTP " + r.status);
        return await r.json();
    } finally { clearTimeout(t); }
}
const readCache = () => { try { const c = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); return c && c.forVersion === APP_VERSION ? c : null; } catch (e) { return null; } };

/**
 * Retourne { version, notes, mandatory, url } s'il existe une version plus récente déjà publiée, sinon null.
 * Seule l'application Android vérifie (le site web se met à jour tout seul).
 */
export async function checkForUpdate({ force = false } = {}) {
    if (!isNative()) return null;
    const cached = readCache();
    if (!force && cached && Date.now() - cached.at < EVERY) return cached.update;
    try {
        const cfg = await getJson(UPDATE_JSON);
        let update = null;
        if (isNewer(cfg.version, APP_VERSION)) {
            // l'annonce n'est prise en compte que lorsque la release (et son APK) existe réellement
            const rel = await getJson(`https://api.github.com/repos/${GITHUB_REPO}/releases/tags/v${cfg.version}`, { Accept: "application/vnd.github+json" });
            const asset = (rel.assets || []).find(a => /\.apk$/i.test(a.name));
            if (asset && typeof asset.browser_download_url === "string" && asset.browser_download_url.startsWith(DOWNLOAD_PREFIX)) {
                update = {
                    version: cfg.version,
                    mandatory: cfg.mandatory === true,
                    notes: Array.isArray(cfg.notes) ? cfg.notes.slice(0, 10).map(n => String(n).slice(0, 160)) : [],
                    url: asset.browser_download_url
                };
            }
        }
        localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), forVersion: APP_VERSION, update }));
        return update;
    } catch (e) {
        return cached ? cached.update : null;   // hors ligne ou GitHub indisponible : on garde la dernière réponse
    }
}

/** Fenêtre « Mise à jour disponible » avec le bouton de téléchargement */
export function showUpdatePopup(update) {
    const notes = update.notes.length ? `<ul class="update-notes">${update.notes.map(n => `<li>${escapeHtml(n)}</li>`).join("")}</ul>` : "";
    showPopup({
        title: "Mise à jour disponible",
        content: `<p>Version <b>${escapeHtml(update.version)}</b> (vous avez la ${escapeHtml(APP_VERSION)})</p>
            ${notes}
            <a class="button" href="${escapeHtml(update.url)}" target="_blank" rel="noopener noreferrer"><i class="fas fa-download"></i> Télécharger la mise à jour</a>
            <p>Une fois téléchargé, ouvrez le fichier pour l'installer. Si Android le demande, autorisez l'installation depuis votre navigateur. Vos données sont conservées.</p>`
    });
}
