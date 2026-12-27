// Retour d'une connexion Google / Facebook ou d'un lien « mot de passe oublié » :
// le site web reçoit ?code=... dans son adresse, l'APK reçoit com.kaajate.app://auth?code=... (lien profond).
import { finishOAuth, setPasswordWithToken, syncNow, getSyncError } from "./sync.js";
import { isNative, plugin } from "./native.js";
import { toast, showPopup, bindPasswordEyes } from "./utils.js";

const DEEP_LINK = "com.kaajate.app://auth";

function recoveryPopup(token) {
    showPopup({
        title: "Nouveau mot de passe",
        content: `<p>Choisissez votre nouveau mot de passe.</p>
            <div class="pw-field"><input id="rp-new" type="password" class="input" placeholder="Nouveau mot de passe" autocomplete="new-password" /><button type="button" class="pw-eye" aria-label="Afficher le mot de passe"><i class="fas fa-eye"></i></button></div>
            <div class="pw-field"><input id="rp-new2" type="password" class="input" placeholder="Confirmer le mot de passe" autocomplete="new-password" /><button type="button" class="pw-eye" aria-label="Afficher le mot de passe"><i class="fas fa-eye"></i></button></div>
            <button type="button" id="rp-save" class="button">Enregistrer</button>`,
        onOpen: (close) => {
            bindPasswordEyes(document.querySelector(".popup-simple"));
            document.getElementById("rp-save").addEventListener("click", async () => {
                const a = document.getElementById("rp-new").value, b = document.getElementById("rp-new2").value;
                if (a.length < 8 || /^\d+$/.test(a) || /^(.)\1+$/.test(a)) { toast("8 caractères minimum, lettres et chiffres", 3500, "error"); return; }
                if (a !== b) { toast("Les deux mots de passe sont différents", 3000, "error"); return; }
                try {
                    await setPasswordWithToken(token, a);
                    toast("Mot de passe modifié. Connectez-vous.", 4000, "success");
                    close();
                    location.replace("#login");
                } catch (e) { toast(e.message, 4500, "error"); }
            });
        }
    });
}

/** Traite l'adresse reçue. Retourne true si elle contenait un retour de connexion. */
export async function handleAuthReturn(rawUrl = location.href) {
    const web = rawUrl === location.href;
    const u = new URL(rawUrl);
    const hash = new URLSearchParams(u.hash.replace(/^#/, ""));
    const code = u.searchParams.get("code");
    const error = u.searchParams.get("error_description") || u.searchParams.get("error") || hash.get("error_description") || hash.get("error");
    const recovery = hash.get("type") === "recovery" && hash.get("access_token");
    if (!code && !error && !recovery) return false;
    if (web) history.replaceState(null, "", location.pathname);   // l'adresse ne garde ni code ni jeton
    if (error) { toast("Connexion impossible : " + error.replace(/\+/g, " "), 6000, "error"); return true; }
    if (recovery) { recoveryPopup(hash.get("access_token")); return true; }
    if (!localStorage.getItem("oauthVerifier")) return false;   // pas de connexion en cours : on ignore
    try {
        await finishOAuth(code);
        toast("Connecté. Récupération de vos données…", 4000, "success");
        const ok = await syncNow();
        if (!ok) toast("Synchronisation impossible : " + (getSyncError() || "réessayez depuis le Profil"), 7000, "error");
        location.replace("#home");
    } catch (e) {
        toast(e.message, 5000, "error");
    }
    return true;
}

/** APK : reçoit le lien profond ouvert par le navigateur après la connexion */
export async function initAuthLinks() {
    if (!isNative()) return;
    const App = plugin("App");
    if (!App || !App.addListener) return;
    const onUrl = (url) => { if (typeof url === "string" && url.startsWith(DEEP_LINK)) handleAuthReturn(url); };
    App.addListener("appUrlOpen", (e) => onUrl(e && e.url));
    try { const l = await App.getLaunchUrl(); if (l && l.url) onUrl(l.url); } catch (e) { /* pas de lien de lancement */ }
}
