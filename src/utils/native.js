// Fonctions propres à l'application Android (Capacitor) ; sur le site elles retombent sur le navigateur
export const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

const plugins = new Map();
/** Plugin natif obligatoire : message clair s'il manque dans l'APK */
export function need(name) {
    const p = plugin(name);
    if (!p) throw new Error(`plugin natif « ${name} » indisponible`);
    return p;
}
/** Plugin Capacitor (ex : « Filesystem », « Share », « BiometricAuth », « Contacts ») ou null hors application */
export function plugin(name) {
    if (!isNative()) return null;
    const C = window.Capacitor;
    if (!plugins.has(name)) {
        if (C.registerPlugin) plugins.set(name, C.registerPlugin(name));
        else if (C.nativePromise) {
            // Capacitor sans bibliothèque JS : on appelle directement le pont natif
            plugins.set(name, new Proxy({}, { get: (_, method) => method === "then" ? undefined : (opts) => C.nativePromise(name, String(method), opts || {}) }));
        } else return null;
    }
    return plugins.get(name);
}

const toBase64 = (blob) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(r.error);
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.readAsDataURL(blob);
});

/** Enregistre un fichier : téléchargement sur le site, partage / enregistrement Android dans l'APK */
export async function saveBlob(blob, filename) {
    if (isNative()) {
        const written = await need("Filesystem").writeFile({ path: filename, data: await toBase64(blob), directory: "CACHE" });
        await need("Share").share({ title: filename, url: written.uri, dialogTitle: "Enregistrer ou partager" });
        return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const isCancel = (e) => e && (e.name === "AbortError" || /cancel/i.test(String(e.message || e)));

/** Ouvre le partage du téléphone avec un fichier. Retourne "shared", ou "saved" si seul le téléchargement a été possible. */
export async function shareBlob(blob, filename, title) {
    if (isNative()) {
        try {
            const written = await need("Filesystem").writeFile({ path: filename, data: await toBase64(blob), directory: "CACHE" });
            const S = need("Share");
            try { await S.share({ title: title || filename, files: [written.uri], dialogTitle: "Partager" }); }
            catch (e) { if (isCancel(e)) return "shared"; await S.share({ title: title || filename, url: written.uri, dialogTitle: "Partager" }); }
            return "shared";
        } catch (e) {
            if (isCancel(e)) return "shared";   // l'utilisateur a fermé le partage
            throw e;
        }
    }
    const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
    try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: title || filename });
            return "shared";
        }
    } catch (e) {
        if (isCancel(e)) return "shared";
        // partage refusé par le navigateur : on télécharge l'image à la place
    }
    await saveBlob(blob, filename);
    return "saved";
}
