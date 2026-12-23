// Verrouillage : deux méthodes combinables qui se dépannent mutuellement
//  - le téléphone (empreinte, visage ou code d'écran, via WebAuthn)
//  - un code PIN propre à l'application
import { hashText } from "./utils.js";
import { makePinRecord, verifyPin, lockoutLeft, lockoutFail, lockoutReset, fmtWait } from "./security.js";
import { isNative, need } from "./native.js";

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
        try { const r = await need("BiometricAuthNative").checkBiometry(); return !!(r.isAvailable || r.deviceIsSecure); } catch (e) { return false; }
    }
    try {
        return !!(window.isSecureContext && window.PublicKeyCredential && await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
    } catch (e) { return false; }
}

const nativeAuth = () => need("BiometricAuthNative").internalAuthenticate({ reason: "Déverrouiller KaaJate", cancelTitle: "Annuler", allowDeviceCredential: true, androidTitle: "KaaJate", androidSubtitle: "Vérifiez votre identité" });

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
 * Enregistre la configuration. device : true/false ; pin : nouveau code (chaîne), null pour le retirer, undefined pour le conserver.
 * Sans aucune méthode, le verrouillage est supprimé.
 */
export async function applyLock({ device, pin, delay }) {
    const old = getLock() || {};
    const next = { delay: delay !== undefined ? delay : (old.delay !== undefined ? old.delay : 0), cred: old.cred || null, pin: old.pin || null };
    if (device === true && !next.cred) next.cred = await createCredential();
    if (device === false) next.cred = null;
    if (pin === null) next.pin = null;
    else if (pin) {
        if (!/^\d{4,6}$/.test(pin)) throw new Error("Le code PIN doit contenir 4 à 6 chiffres");
        next.pin = await makePinRecord(pin);
    }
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

/* Limite d'essais : après 5 erreurs, attente de plus en plus longue (voir security.js) */
const FAIL_KEY = "lockFails";
const waitLeft = () => lockoutLeft(FAIL_KEY);
const registerFail = () => lockoutFail(FAIL_KEY);
const resetFails = () => lockoutReset(FAIL_KEY);

const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Écran de verrouillage : code PIN au clavier (chiffres mélangés) et/ou icône d'empreinte ; la promesse vaut true une fois déverrouillé */
export function showLockScreen({ cancelable = false } = {}) {
    if (showing) return showing;
    const cfg = getLock();
    if (!cfg) return Promise.resolve(true);
    showing = new Promise((resolve) => {
        const digits = shuffle(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
        const key = (d) => `<button type="button" class="lock-key" data-k="${d}">${d}</button>`;
        const pad = cfg.pin ? `
            <div class="lock-pad">
              ${digits.slice(0, 8).map(key).join("")}
              ${digits.slice(8).map(key).join("")}
              <button type="button" class="lock-key lock-del" data-del aria-label="Effacer"><i class="fas fa-backspace"></i></button>
              <button type="button" class="lock-key lock-ok" data-ok>OK</button>
            </div>` : "";
        const el = document.createElement("div");
        el.id = "lock-screen";
        el.className = "lock-screen";
        el.innerHTML = `
          ${cancelable ? `<button type="button" class="lock-close" data-cancel aria-label="Annuler"><i class="fas fa-times"></i></button>` : ""}
          <div class="lock-body">
            <img class="lock-logo" src="assets/icon/logo.png" alt="KaaJate" />
            <p class="lock-title">${cfg.pin ? "Entrez votre code" : "Touchez l'empreinte"}</p>
            ${cfg.pin ? `<div class="lock-dots"></div>` : ""}
            <p class="lock-status" aria-live="polite"></p>
            ${cfg.cred ? `<button type="button" class="lock-finger ${cfg.pin ? "" : "lock-finger-big"}" data-device aria-label="Empreinte ou visage"><i class="fas fa-fingerprint"></i></button>` : ""}
            ${pad}
          </div>`;
        document.body.appendChild(el);
        const status = el.querySelector(".lock-status"), dotsEl = el.querySelector(".lock-dots");
        let entered = "", busy = false;
        const onKey = (e) => {
            if (/^\d$/.test(e.key)) press(e.key);
            else if (e.key === "Backspace") back();
            else if (e.key === "Enter") submit();
        };
        const done = (ok) => { document.removeEventListener("keydown", onKey); clearInterval(timer); el.remove(); showing = null; resolveHidden(); resolve(ok); };
        const drawDots = () => {
            if (!dotsEl) return;
            const n = Math.max(4, entered.length);
            dotsEl.innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i < entered.length ? "on" : ""}"></span>`).join("");
        };
        const wrong = (msg) => {
            entered = ""; drawDots();
            status.textContent = msg;
            el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake");
            try { if (navigator.vibrate) navigator.vibrate(150); } catch (e) { /* pas de vibreur */ }
        };
        let timer = null;
        const lockedMsg = () => `Trop d'essais. Attendez ${fmtWait(waitLeft())}`;
        const startCountdown = () => {
            clearInterval(timer);
            const tick = () => {
                if (waitLeft() <= 0) { clearInterval(timer); status.textContent = ""; return; }
                status.textContent = lockedMsg();
            };
            tick();
            timer = setInterval(tick, 1000);
        };
        function press(d) {
            if (!cfg.pin || entered.length >= 6 || busy) return;
            if (waitLeft() > 0) { startCountdown(); return; }
            entered += d; status.textContent = ""; drawDots();
            // le nombre de chiffres du code est connu : validation automatique, sinon bouton OK
            if (entered.length === (cfg.pin.n || 6)) submit();
        }
        function back() { if (busy) return; entered = entered.slice(0, -1); status.textContent = ""; drawDots(); }
        async function submit() {
            if (!cfg.pin || busy) return;
            if (waitLeft() > 0) { startCountdown(); return; }
            if (entered.length < 4) { status.textContent = "4 chiffres minimum"; return; }
            busy = true;
            let ok = false;
            try { ok = await verifyPin(entered, cfg.pin, hashText); }
            catch (e) { status.textContent = e.message; busy = false; return; }
            if (ok) {
                resetFails();
                clearInterval(timer);
                if (typeof cfg.pin === "string") { try { await applyLock({ pin: entered }); } catch (e) { /* ancien format conservé */ } }   // migration vers le hachage sécurisé
                done(true);
                return;
            }
            registerFail();
            busy = false;
            wrong(waitLeft() > 0 ? lockedMsg() : "Code incorrect");
            if (waitLeft() > 0) startCountdown();
        }
        const tryDevice = async () => {
            if (busy) return;
            busy = true;
            try { await verifyDevice(cfg.cred); done(true); }
            catch (e) { status.textContent = cfg.pin ? "Échec : entrez votre code" : "Échec, touchez pour réessayer"; busy = false; }
        };

        el.addEventListener("click", (e) => {
            const k = e.target.closest("[data-k]");
            if (k) return press(k.dataset.k);
            if (e.target.closest("[data-del]")) return back();
            if (e.target.closest("[data-ok]")) return submit();
            if (e.target.closest("[data-device]")) return tryDevice();
            if (e.target.closest("[data-cancel]")) done(false);
        });
        document.addEventListener("keydown", onKey);
        drawDots();
        if (cfg.cred && !cfg.pin) tryDevice();   // empreinte seule : l'invite s'ouvre tout de suite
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
