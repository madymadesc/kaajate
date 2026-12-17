// Verrouillage : deux méthodes combinables qui se dépannent mutuellement
//  - le téléphone (empreinte, visage ou code d'écran, via WebAuthn)
//  - un code PIN propre à l'application
import { hashText } from "./utils.js";
import { isNative, plugin } from "./native.js";

const KEY = "appLock";

/** Configuration normalisée { delay, cred, pin } (lit aussi l'ancien format { method, cred|pin }) */
export function getLock() {
    let c;
    try { c = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { c = null; }
    if (!c) return null;
    if (c.method) c = { delay: c.delay, cred: c.method === "device" ? c.cred : null, pin: c.method === "pin" ? c.pin : null };
    return c.cred || c.pin ? c : null;
}
const save = (cfg) => { if (cfg && (cfg.cred || cfg.pin)) localStorage.setItem(KEY, JSON.stringify(cfg)); else localStorage.removeItem(KEY); };

const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

/** Vrai si le téléphone peut vérifier l'utilisateur (empreinte, visage ou code d'écran) */
export async function deviceLockAvailable() {
    if (isNative()) {   // application Android : empreinte, visage ou code du téléphone
        try { const r = await plugin("BiometricAuthNative").checkBiometry(); return !!(r.isAvailable || r.deviceIsSecure); } catch (e) { return false; }
    }
    try {
        return !!(window.isSecureContext && window.PublicKeyCredential && await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
    } catch (e) { return false; }
}

const nativeAuth = () => plugin("BiometricAuthNative").internalAuthenticate({ reason: "Déverrouiller KaaJate", cancelTitle: "Annuler", allowDeviceCredential: true, androidTitle: "KaaJate", androidSubtitle: "Vérifiez votre identité" });

async function createCredential() {
    if (isNative()) { await nativeAuth(); return "native"; }
    const cred = await navigator.credentials.create({ publicKey: {
        challenge: randomBytes(32), rp: { name: "KaaJate" },
        user: { id: randomBytes(16), name: "kaajate", displayName: "KaaJate" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        attestation: "none", timeout: 60000
    } });
    return toB64(cred.rawId);
}

async function verifyDevice(credId) {
    if (credId === "native") { await nativeAuth(); return; }
    await navigator.credentials.get({ publicKey: {
        challenge: randomBytes(32), userVerification: "required", timeout: 60000,
        allowCredentials: [{ type: "public-key", id: fromB64(credId), transports: ["internal"] }]
    } });
}

/**
 * Enregistre la configuration. device : true/false ; pin : nouveau code (chaîne), "" pour conserver l'actuel, null pour le retirer.
 * Lève une erreur si aucune méthode n'est choisie, si le PIN est invalide ou si le téléphone refuse.
 */
export async function applyLock({ device, pin, delay }) {
    const old = getLock() || {};
    const next = { delay, cred: old.cred || null, pin: old.pin || null };
    if (device && !next.cred) next.cred = await createCredential();
    if (!device) next.cred = null;
    if (pin === "" && !old.pin) throw new Error("Entrez un code PIN de 4 à 6 chiffres");
    if (pin === null) next.pin = null;
    else if (pin) {
        if (!/^\d{4,6}$/.test(pin)) throw new Error("Le code PIN doit contenir 4 à 6 chiffres");
        next.pin = hashText(pin);
    }
    if (!next.cred && !next.pin) throw new Error("Choisissez au moins une méthode de déverrouillage");
    save(next);
}
export function setDelay(delay) {
    const cfg = getLock();
    if (cfg) save(Object.assign({}, cfg, { delay }));
}
/** Désactive tout le verrouillage après vérification de l'utilisateur */
export async function disableLock() {
    const ok = await showLockScreen({ cancelable: true });
    if (ok) save(null);
    return ok;
}

let showing = null;
let resolveHidden = () => {};

/** Affiche l'écran de verrouillage ; la promesse vaut true une fois déverrouillé (false si annulé) */
export function showLockScreen({ cancelable = false } = {}) {
    if (showing) return showing;
    const cfg = getLock();
    if (!cfg) return Promise.resolve(true);
    showing = new Promise((resolve) => {
        const el = document.createElement("div");
        el.id = "lock-screen";
        el.className = "lock-screen";
        el.innerHTML = `
          <div class="lock-card">
            <div class="lock-icon"><i class="fas ${cfg.cred ? "fa-fingerprint" : "fa-lock"}"></i></div>
            <h2>KaaJate est verrouillé</h2>
            <p class="lock-status">${cfg.cred && cfg.pin ? "Utilisez votre téléphone ou votre code PIN." : cfg.cred ? "Utilisez l'empreinte, le visage ou le code de votre téléphone." : "Entrez votre code PIN."}</p>
            ${cfg.cred ? `<button class="button" data-device><i class="fas fa-fingerprint"></i> Empreinte, visage ou code du téléphone</button>` : ""}
            ${cfg.cred && cfg.pin ? `<div class="lock-or"><span>ou</span></div>` : ""}
            ${cfg.pin ? `<input class="input pin" type="password" inputmode="numeric" maxlength="6" placeholder="Code PIN" autocomplete="off" />
            <button class="button ${cfg.cred ? "button-outline" : ""}" data-pin><i class="fas fa-unlock"></i> Déverrouiller avec le code</button>` : ""}
            ${cancelable ? `<button class="button-outline" data-cancel>Annuler</button>` : ""}
          </div>`;
        document.body.appendChild(el);
        const status = el.querySelector(".lock-status");
        const done = (ok) => { el.remove(); showing = null; resolveHidden(); resolve(ok); };
        let busy = false;

        const tryDevice = async () => {
            if (busy) return;
            busy = true;
            try { await verifyDevice(cfg.cred); done(true); }
            catch (e) { status.textContent = cfg.pin ? "Vérification du téléphone impossible : utilisez votre code PIN." : "Vérification échouée. Touchez le bouton pour réessayer."; busy = false; }
        };
        const tryPin = () => {
            const input = el.querySelector("input");
            if (hashText(input.value.trim()) === cfg.pin) { done(true); return; }
            input.value = "";
            status.textContent = "Code incorrect, réessayez.";
        };

        const dev = el.querySelector("[data-device]");
        if (dev) dev.addEventListener("click", tryDevice);
        const pinBtn = el.querySelector("[data-pin]");
        if (pinBtn) pinBtn.addEventListener("click", tryPin);
        const input = el.querySelector("input");
        if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter") tryPin(); });
        const cancel = el.querySelector("[data-cancel]");
        if (cancel) cancel.addEventListener("click", () => done(false));
        if (cfg.cred) tryDevice();               // l'invite du téléphone s'ouvre tout de suite
        else if (input) setTimeout(() => input.focus(), 100);
    });
    return showing;
}

/** À appeler au démarrage : verrouille tout de suite, puis à chaque retour selon le délai choisi */
export function initLock() {
    if (getLock()) showLockScreen();
    let hiddenAt = 0;
    resolveHidden = () => { hiddenAt = 0; };
    document.addEventListener("visibilitychange", () => {
        if (showing) return;   // l'invite du téléphone passe l'application en arrière-plan : ne pas reverrouiller
        if (document.hidden) { hiddenAt = Date.now(); return; }
        const cfg = getLock();
        if (cfg && cfg.delay >= 0 && hiddenAt && Date.now() - hiddenAt >= cfg.delay * 60000) showLockScreen();
    });
}
