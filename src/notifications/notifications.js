// Centre de notifications : calculé à partir des données (rappels, stock, impayés)
import { dbAll } from "../utils/db.js";
import { escapeHtml, formatMoney, navigateTo, parseLocalDate } from "../utils/utils.js";
import { remainingOf } from "../impayes/dettes.js";
import { isNative, plugin } from "../utils/native.js";

const PREF_KEY = "notifPrefs", SEEN_KEY = "notifSeen", PUSHED_KEY = "notifPushed";
const DEFAULT_PREFS = { rappels: true, stock: true, impayes: true, push: false };
const LOW_STOCK = 5;
let current = [];

export function getPrefs() {
    try { return Object.assign({}, DEFAULT_PREFS, JSON.parse(localStorage.getItem(PREF_KEY) || "{}")); }
    catch (e) { return Object.assign({}, DEFAULT_PREFS); }
}
export function setPrefs(prefs) {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
    refreshNotifications();
}
const readList = (k) => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; } };

async function computeNotifications() {
    const prefs = getPrefs();
    const now = Date.now();
    const out = [];

    if (prefs.rappels) {
        for (const r of await dbAll("rappels")) {
            const diff = parseLocalDate(r.date).getTime() - now;
            if (diff <= 0) out.push({ id: `r:${r.id}:${r.date}:late`, type: "danger", icon: "fa-bell", title: "Rappel en retard", text: r.text, route: "rappel", order: 0 });
            else if (diff < 86400000) out.push({ id: `r:${r.id}:${r.date}`, type: "warn", icon: "fa-clock", title: "Rappel dans moins de 24 h", text: r.text, route: "rappel", order: 1 });
        }
    }
    if (prefs.stock) {
        for (const p of await dbAll("produits")) {
            if (p.stock <= 0) out.push({ id: `p:${p.id}:0`, type: "danger", icon: "fa-box-open", title: "Rupture de stock", text: p.name, route: "produits", order: 2 });
            else if (p.stock <= LOW_STOCK) out.push({ id: `p:${p.id}:${p.stock}`, type: "warn", icon: "fa-box-open", title: "Stock faible", text: `${p.name} : ${p.stock} restant(s)`, route: "produits", order: 3 });
        }
    }
    if (prefs.impayes) {
        const old = (await dbAll("impayes")).filter(l => l.date && remainingOf(l) > 0 && now - parseLocalDate(l.date).getTime() > 30 * 86400000);
        if (old.length) {
            const total = old.reduce((s, l) => s + remainingOf(l), 0);
            out.push({ id: `i:${old.length}:${total}`, type: "warn", icon: "fa-money-bill-wave", title: `${old.length} impayé(s) de plus de 30 jours`, text: formatMoney(total), route: "impayes", order: 4 });
        }
    }
    return out.sort((a, b) => a.order - b.order);
}

const unseen = () => { const seen = readList(SEEN_KEY); return current.filter(n => !seen.includes(n.id)); };

function updateBadge() {
    const n = unseen().length;
    document.querySelectorAll(".notif-badge").forEach(b => {
        b.textContent = n > 9 ? "9+" : String(n);
        b.classList.toggle("hidden", n === 0);
    });
}

const numId = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 2000000000 + 1; };

/** Application Android : autorisation puis notifications locales (Notification web indisponible dans l'APK) */
export async function requestNotifPermission() {
    if (isNative()) {
        const L = plugin("LocalNotifications");
        let perm = await L.checkPermissions();
        if (perm.display !== "granted") perm = await L.requestPermissions();
        return perm.display === "granted";
    }
    if (!("Notification" in window)) return false;
    return (await Notification.requestPermission()) === "granted";
}
const pushAllowed = async () => {
    if (isNative()) { try { return (await plugin("LocalNotifications").checkPermissions()).display === "granted"; } catch (e) { return false; } }
    return "Notification" in window && Notification.permission === "granted";
};

/** Programme les rappels à venir : ils sonnent même si l'application est fermée */
async function scheduleRappels() {
    if (!isNative()) return;
    const L = plugin("LocalNotifications");
    try {
        const pending = await L.getPending();
        if (pending.notifications && pending.notifications.length) await L.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
        if (!getPrefs().push || !getPrefs().rappels) return;
        const list = (await dbAll("rappels")).filter(r => parseLocalDate(r.date).getTime() > Date.now());
        if (!list.length) return;
        await L.schedule({ notifications: list.slice(0, 60).map(r => ({
            id: numId("rappel:" + r.id), title: "Rappel", body: r.text,
            schedule: { at: parseLocalDate(r.date), allowWhileIdle: true }
        })) });
    } catch (e) { /* planification impossible */ }
}

async function systemNotify(n) {
    if (isNative()) {
        try { await plugin("LocalNotifications").schedule({ notifications: [{ id: numId(n.id), title: n.title, body: n.text, schedule: { at: new Date(Date.now() + 1000), allowWhileIdle: true } }] }); } catch (e) { /* refusé */ }
        return;
    }
    const opts = { body: n.text, icon: "assets/icon/icon-192.png", tag: n.id };
    try {
        if (navigator.serviceWorker && navigator.serviceWorker.controller) {
            const reg = await navigator.serviceWorker.ready;
            return reg.showNotification(n.title, opts);
        }
        new Notification(n.title, opts);
    } catch (e) { /* notification système indisponible */ }
}

async function pushNew() {
    if (!getPrefs().push || !(await pushAllowed())) return;
    const pushed = readList(PUSHED_KEY);
    const fresh = unseen().filter(n => !pushed.includes(n.id));
    fresh.forEach(systemNotify);
    const keep = current.map(n => n.id).filter(id => pushed.includes(id) || fresh.some(f => f.id === id));
    localStorage.setItem(PUSHED_KEY, JSON.stringify(keep));
}

export async function refreshNotifications() {
    try { current = await computeNotifications(); } catch (e) { current = []; }
    updateBadge();
    pushNew();
    scheduleRappels();
}

/** Ajoute la cloche en haut à droite de l'en-tête de la page affichée */
export function attachBell(root) {
    const header = root.querySelector(".app-header");
    if (!header) return;
    header.insertAdjacentHTML("beforeend",
        `<div class="menu-toggle notif-btn" data-notif role="button" aria-label="Notifications" title="Notifications">
           <i class="fas fa-bell"></i><span class="notif-badge hidden"></span></div>`);
    updateBadge();
}

function openPanel() {
    let panel = document.getElementById("notif-panel");
    if (!panel) {
        panel = document.createElement("div");
        panel.id = "notif-panel";
        panel.className = "popup hidden";
        document.body.appendChild(panel);
        panel.addEventListener("click", (e) => {
            const item = e.target.closest(".notif-item");
            if (e.target === panel || e.target.closest("[data-close]")) panel.classList.add("hidden");
            else if (item) { panel.classList.add("hidden"); navigateTo(item.dataset.route); }
        });
    }
    const seen = readList(SEEN_KEY);
    const rows = current.map(n => `
      <div class="notif-item ${seen.includes(n.id) ? "" : "unseen"}" data-route="${n.route}">
        <i class="fas ${n.icon} notif-${n.type}"></i>
        <div class="item-main"><div class="item-title">${escapeHtml(n.title)}</div><div class="item-sub">${escapeHtml(n.text)}</div></div>
      </div>`).join("");
    panel.innerHTML = `
      <div class="popup-box">
        <i class="fas fa-times close-icon" data-close></i>
        <h3>Notifications</h3>
        ${current.length ? `<div class="list">${rows}</div>` : `<div class="empty-state">Aucune notification.<br/>Tout est à jour </div>`}
        <button class="button-outline" data-close>Fermer</button>
      </div>`;
    panel.classList.remove("hidden");
    localStorage.setItem(SEEN_KEY, JSON.stringify(current.map(n => n.id)));
    updateBadge();
}

export function initNotifications() {
    document.addEventListener("click", (e) => { if (e.target.closest("[data-notif]")) openPanel(); });
    let timer = null;
    const later = () => { clearTimeout(timer); timer = setTimeout(refreshNotifications, 500); };
    window.addEventListener("kaajate:changed", later);
    window.addEventListener("kaajate:pulled", later);
    setInterval(refreshNotifications, 60000);
    refreshNotifications();
}
