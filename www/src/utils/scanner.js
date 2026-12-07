// Scanner de codes-barres par la caméra (BarcodeDetector du navigateur, sinon ZXing chargé à la demande)
import { loadScript } from "./utils.js";

const ZXING = "https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js";
const WANTED = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code"];
let audio = null;

function beep() {
    try {
        audio = audio || new (window.AudioContext || window.webkitAudioContext)();
        const osc = audio.createOscillator(), gain = audio.createGain();
        osc.frequency.value = 880;
        gain.gain.value = 0.08;
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start();
        setTimeout(() => osc.stop(), 120);
    } catch (e) { /* pas de son */ }
    if (navigator.vibrate) navigator.vibrate(60);
}

/**
 * onCode(code) peut renvoyer (ou promettre) un message affiché dans le scanner.
 * continuous = true : le scanner reste ouvert pour enchaîner les articles.
 */
export function openScanner({ title = "Scanner un code-barres", continuous = false, onCode }) {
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
