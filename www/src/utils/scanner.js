// Scanner de codes-barres par la caméra (BarcodeDetector du navigateur, sinon ZXing chargé à la demande)
import { loadScript } from "./utils.js";
import { VENDOR } from "./vendor.js";

const ZXING = VENDOR.zxing;
const WANTED = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code"];
let audio = null, beepEl = null;

/** Petit fichier son (sinusoïde) généré une fois : lu par un élément audio, plus fiable que WebAudio dans l'APK */
function makeBeepUrl() {
    const rate = 22050, n = Math.floor(rate * 0.16), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
        const env = Math.min(1, i / 200, (n - i) / 400);
        v.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 1800 * i / rate) * 0.85 * env * 32767, true);
    }
    return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

/** À appeler lors d'un geste de l'utilisateur (ouverture du scanner) pour autoriser le son */
function unlockSound() {
    try {
        if (!beepEl) { beepEl = new Audio(makeBeepUrl()); beepEl.volume = 1; beepEl.preload = "auto"; }
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === "suspended") audio.resume();
    } catch (e) { /* pas de son */ }
}

function beep() {
    let played = false;
    try { if (beepEl) { beepEl.currentTime = 0; const p = beepEl.play(); if (p && p.catch) p.catch(() => webBeep()); played = true; } } catch (e) { /* repli ci-dessous */ }
    if (!played) webBeep();
    try { if (navigator.vibrate) navigator.vibrate([80]); } catch (e) { /* pas de vibreur */ }
}
function webBeep() {
    try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        if (audio.state === "suspended") audio.resume();
        const osc = audio.createOscillator(), gain = audio.createGain();
        osc.type = "square";
        osc.frequency.value = 1800;
        gain.gain.value = 0.4;
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start();
        osc.stop(audio.currentTime + 0.15);
    } catch (e) { /* pas de son */ }
}

/**
 * onCode(code) peut renvoyer (ou promettre) un message affiché dans le scanner.
 * continuous = true : le scanner reste ouvert pour enchaîner les articles.
 */
export function openScanner({ title = "Scanner un code-barres", continuous = false, onCode }) {
    unlockSound();
    const el = document.createElement("div");
    el.className = "scanner";
    el.innerHTML = `
      <video playsinline muted></video>
      <div class="scanner-frame"></div>
      <div class="scanner-bar">
        <div class="scanner-title">${title}</div>
        <div class="scanner-status">Placez le code dans le cadre</div>
        <div class="scanner-manual">
          <input class="input" type="text" inputmode="numeric" placeholder="Ou saisissez le code" />
          <button class="button" data-ok><i class="fas fa-check"></i></button>
        </div>
        <button class="button-outline" data-close><i class="fas fa-times"></i> ${continuous ? "Terminer" : "Fermer"}</button>
      </div>`;
    document.body.appendChild(el);

    const video = el.querySelector("video");
    const input = el.querySelector("input");
    const status = (t) => { const s = el.querySelector(".scanner-status"); if (s) s.textContent = t; };
    let stream = null, reader = null, stopped = false, last = "", lastAt = 0, busy = false;

    const stop = () => {
        stopped = true;
        if (reader) { try { reader.reset(); } catch (e) { /* déjà arrêté */ } }
        if (stream) stream.getTracks().forEach(t => t.stop());
        el.remove();
    };
    const handle = async (raw) => {
        const code = String(raw || "").trim();
        const now = Date.now();
        if (!code || busy || (code === last && now - lastAt < 2000)) return;
        busy = true;
        last = code;
        lastAt = now;
        beep();
        try {
            const msg = await onCode(code);
            if (!continuous) { stop(); return; }
            if (msg) status(msg);
        } finally { busy = false; }
    };

    el.querySelector("[data-close]").addEventListener("click", stop);
    el.querySelector("[data-ok]").addEventListener("click", () => { handle(input.value); input.value = ""; });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { handle(input.value); input.value = ""; } });

    (async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            status("Caméra indisponible (connexion sécurisée https requise) : saisissez le code.");
            return;
        }
        try {
            if ("BarcodeDetector" in window) {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
                if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
                video.srcObject = stream;
                await video.play();
                let formats = WANTED;
                if (window.BarcodeDetector.getSupportedFormats) {
                    const ok = await window.BarcodeDetector.getSupportedFormats();
                    formats = WANTED.filter(f => ok.includes(f));
                }
                const detector = new window.BarcodeDetector(formats.length ? { formats } : undefined);
                const tick = async () => {
                    if (stopped) return;
                    try { const found = await detector.detect(video); if (found.length) await handle(found[0].rawValue); } catch (e) { /* image pas prête */ }
                    setTimeout(tick, 150);
                };
                tick();
            } else {
                await loadScript(ZXING);
                reader = new window.ZXing.BrowserMultiFormatReader();
                await reader.decodeFromVideoDevice(null, video, (result) => { if (result) handle(result.getText()); });
            }
        } catch (e) {
            status(e && e.name === "NotAllowedError" ? "Accès à la caméra refusé : saisissez le code." : "Scan indisponible sur cet appareil : saisissez le code.");
        }
    })();
    return stop;
}
