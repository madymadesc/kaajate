// Fonctions propres à l'application Android (Capacitor) ; sur le site elles retombent sur le navigateur
export const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

const plugins = new Map();
/** Plugin Capacitor (ex : « Filesystem », « Share », « BiometricAuth », « Contacts ») ou null hors application */
export function plugin(name) {
    if (!isNative() || !window.Capacitor.registerPlugin) return null;
    if (!plugins.has(name)) plugins.set(name, window.Capacitor.registerPlugin(name));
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
        const written = await plugin("Filesystem").writeFile({ path: filename, data: await toBase64(blob), directory: "CACHE" });
        await plugin("Share").share({ title: filename, url: written.uri, dialogTitle: "Enregistrer ou partager" });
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

/** Ouvre le partage du téléphone avec un fichier (WhatsApp, e-mail, Drive, enregistrer, imprimer...) */
export async function shareBlob(blob, filename, title) {
    try {
        if (isNative()) {
            const written = await plugin("Filesystem").writeFile({ path: filename, data: await toBase64(blob), directory: "CACHE" });
            const S = plugin("Share");
            try { await S.share({ title: title || filename, files: [written.uri], dialogTitle: "Partager" }); }
            catch (e) { if (isCancel(e)) return; await S.share({ title: title || filename, url: written.uri, dialogTitle: "Partager" }); }
            return;
        }
        const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: title || filename });
            return;
        }
    } catch (e) {
        if (isCancel(e)) return;   // l'utilisateur a fermé le partage
        throw e;
    }
    await saveBlob(blob, filename);   // navigateur sans partage de fichiers (ordinateur) : téléchargement
}
