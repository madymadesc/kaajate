import { safeColor } from "./security.js";
export function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value).replace(/[&<>"']/g, m => {
        switch (m) {
            case "&": return "&amp;";
            case "<": return "&lt;";
            case ">": return "&gt;";
            case '"': return "&quot;";
            default: return "&#039;";
        }
    });
}
export function toast(message, duration = 3000, type = "info") {
    let container = document.getElementById("toast-container");
    if (!container) {
        container = document.createElement("div");
        container.id = "toast-container";
        document.body.appendChild(container);
    }
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    const ICONS = { success: "fa-check-circle", error: "fa-exclamation-circle", warning: "fa-exclamation-triangle", info: "fa-info-circle" };
    el.innerHTML = `<i class="fas ${ICONS[type]}"></i><span></span>`;
    el.querySelector("span").textContent = message;
    container.appendChild(el);
    setTimeout(() => el.remove(), duration);
}
/** Ajoute l'œil afficher / masquer à tous les champs « .pw-field » de la page */
export function bindPasswordEyes(root = document) {
    root.querySelectorAll(".pw-eye").forEach(b => b.addEventListener("click", () => {
        const input = b.parentElement.querySelector("input");
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        b.querySelector("i").className = show ? "fas fa-eye-slash" : "fas fa-eye";
        b.setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe");
    }));
}
export function showPopup(options) {
    const overlay = document.createElement("div");
    overlay.className = "popup-overlay";
    const popup = document.createElement("div");
    popup.className = "popup-simple";
    popup.innerHTML = `
    <h3>${escapeHtml(options.title)}</h3>
    <div class="popup-simple-body">${options.content}</div>
    <button type="button" class="button-outline popup-close">Fermer</button>`;
    overlay.appendChild(popup);
    document.body.appendChild(overlay);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.remove(); });
    const close = () => overlay.remove();
    popup.querySelector(".popup-close").addEventListener("click", close);
    if (options.onOpen)
        options.onOpen(close);
    return close;
}
export function navigateTo(route) {
    location.hash = `#${route}`;
}
export function confirmation(message, onConfirm, onCancel) {
    let container = document.getElementById("confirm-container");
    if (!container) {
        container = document.createElement("div");
        container.id = "confirm-container";
        document.body.appendChild(container);
    }
    const box = container;
    box.innerHTML = `
    <div class="confirm-box">
      <i class="fas fa-question-circle confirm-icon"></i>
      <div class="confirm-message">${escapeHtml(message)}</div>
      <div class="confirm-actions">
        <button class="confirm-btn confirm-yes">Confirmer</button>
        <button class="confirm-btn confirm-no">Annuler</button>
      </div>
    </div>`;
    box.querySelector(".confirm-yes").addEventListener("click", () => { box.innerHTML = ""; onConfirm(); });
    box.querySelector(".confirm-no").addEventListener("click", () => { box.innerHTML = ""; if (onCancel)
        onCancel(); });
}
export function formatMoney(n) {
    return (Number(n) || 0).toLocaleString("fr-FR") + " FCFA";
}
/** Date locale AAAA-MM-JJ (et non UTC, qui décale d'un jour le soir) */
export function todayStr() {
    const d = new Date();
    const p = (x) => String(x).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function parseLocalDate(s) {
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T00:00:00") : new Date(s);
}
/** Réduit une image (max 600px, JPEG) pour ne pas alourdir la base ni la synchro */
export function resizeImage(file, max = 600, quality = 0.75, type = "image/jpeg") {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error);
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error("Image illisible"));
            img.onload = () => {
                const ratio = Math.min(1, max / Math.max(img.width, img.height));
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(img.width * ratio);
                canvas.height = Math.round(img.height * ratio);
                canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL(type, quality));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

/* ---------- Apparence : thème, couleur, style des cartes ---------- */
const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c) => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (hex, other, t) => { const a = hexToRgb(hex), b = hexToRgb(other); return toHex(a.map((v, i) => v + (b[i] - v) * t)); };
const luminance = (hex) => { const [r, g, b] = hexToRgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export function applyTheme() {
    const pref = localStorage.getItem("theme") || "auto";
    const dark = pref === "dark" || (pref === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    const root = document.documentElement;
    root.dataset.theme = dark ? "dark" : "light";
    root.dataset.cards = localStorage.getItem("cardStyle") || "grid";

    const accent = safeColor(localStorage.getItem("accent"));
    const vars = ["--primary", "--primary-strong", "--primary-soft", "--on-primary", "--header"];
    let strong = null, header = null;
    if (!accent) {
        vars.forEach(v => root.style.removeProperty(v));
    } else {
        const base = dark ? mix(accent, "#ffffff", 0.35) : accent;
        strong = dark ? mix(accent, "#ffffff", 0.15) : mix(accent, "#000000", 0.25);
        const [r, g, b] = hexToRgb(base);
        root.style.setProperty("--primary", base);
        root.style.setProperty("--primary-strong", strong);
        root.style.setProperty("--primary-soft", dark ? `rgba(${r}, ${g}, ${b}, .16)` : mix(accent, "#ffffff", 0.88));
        root.style.setProperty("--on-primary", luminance(base) > 0.5 ? "#0b1211" : "#ffffff");
        header = dark ? mix(accent, "#000000", 0.7) : mix(accent, "#000000", 0.4);
        root.style.setProperty("--header", header);
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", header || (dark ? "#1c1d2b" : "#34344f"));
}

/* ---------- Nombres, réglages des documents, chargement à la demande ---------- */
export function formatNumber(n) {
    n = Number(n);
    if (!isFinite(n)) return "0";
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

const DOC_DEFAULTS = { sigle: "CSC", tvaRate: 18, perPage: 10 };
export function getDocSettings() {
    try { return Object.assign({}, DOC_DEFAULTS, JSON.parse(localStorage.getItem("docSettings") || "{}")); }
    catch (e) { return Object.assign({}, DOC_DEFAULTS); }
}
export function setDocSettings(s) { localStorage.setItem("docSettings", JSON.stringify(s)); }

const loadedScripts = {};
export function loadScript(url) {
    if (!loadedScripts[url]) {
        loadedScripts[url] = new Promise((resolve, reject) => {
            const el = document.createElement("script");
            el.src = url;
            el.onload = resolve;
            el.onerror = () => { delete loadedScripts[url]; reject(new Error("Chargement impossible (vérifiez la connexion)")); };
            document.head.appendChild(el);
        });
    }
    return loadedScripts[url];
}

/** Verrou léger (pas du chiffrement) : empreinte simple, identique sur http et https */
export function hashText(text) {
    let h = 5381;
    const s = "kaajate:" + text;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return "h" + (h >>> 0).toString(36);
}

/** Montant en lettres (français) : 200 000 → « deux cent mille » */
export function numberToLetters(n) {
    n = Math.round(Number(n) || 0);
    if (n === 0) return "zéro";
    if (n < 0) return "moins " + numberToLetters(-n);
    const U = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
    const T = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];
    const below100 = (x) => {
        if (x < 20) return U[x];
        const t = Math.floor(x / 10), u = x % 10;
        if (t <= 6) return T[t] + (u === 0 ? "" : u === 1 ? " et un" : "-" + U[u]);
        if (t === 7) return "soixante" + (u === 1 ? " et onze" : "-" + U[10 + u]);
        if (t === 8) return "quatre-vingt" + (u === 0 ? "s" : "-" + U[u]);
        return "quatre-vingt-" + U[10 + u];
    };
    // final = le nombre termine la phrase (accord : « deux cents », « quatre-vingts »)
    const below1000 = (x, final) => {
        const h = Math.floor(x / 100), r = x % 100;
        let s = "";
        if (h > 0) {
            s = h === 1 ? "cent" : U[h] + " cent";
            if (h > 1 && r === 0 && final) s += "s";
            if (r > 0) s += " ";
        }
        if (r > 0) s += (r === 80 && !final) ? "quatre-vingt" : below100(r);
        return s;
    };
    const parts = [];
    const bn = Math.floor(n / 1e9), mn = Math.floor((n % 1e9) / 1e6), th = Math.floor((n % 1e6) / 1e3), rest = n % 1e3;
    if (bn) parts.push(below1000(bn, false) + " milliard" + (bn > 1 ? "s" : ""));
    if (mn) parts.push(below1000(mn, false) + " million" + (mn > 1 ? "s" : ""));
    if (th) parts.push(th === 1 ? "mille" : below1000(th, false) + " mille");
    if (rest) parts.push(below1000(rest, true));
    return parts.join(" ");
}
