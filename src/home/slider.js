// Bandeau d'informations de l'accueil : impayés, stock, rappels (réglable dans Paramètres > Accueil)
import { dbAll } from "../utils/db.js";
import { escapeHtml, formatMoney, navigateTo, parseLocalDate } from "../utils/utils.js";
import { remainingOf } from "../impayes/dettes.js";

const KEY = "homeSlider";
const DAY = 86400000;
export const SLIDE_TYPES = [
    { key: "rappels", label: "Rappels en retard ou proches" },
    { key: "impayesRetard", label: "Impayés en retard (plus de 30 jours)" },
    { key: "impayesProches", label: "Impayés bientôt en retard (20 à 30 jours)" },
    { key: "rupture", label: "Produits en rupture de stock" },
    { key: "faible", label: "Produits à stock faible" }
];
const DEFAULTS = { enabled: true, position: "before", max: 5, autoplay: true, types: { rappels: true, impayesRetard: true, impayesProches: true, rupture: true, faible: true } };
const LOW_STOCK = 5;

export function getSliderPrefs() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { s = {}; }
    return Object.assign({}, DEFAULTS, s, { types: Object.assign({}, DEFAULTS.types, s.types || {}) });
}
export function setSliderPrefs(p) { localStorage.setItem(KEY, JSON.stringify(p)); window.dispatchEvent(new Event("kaajate:slider")); }

const names = (arr, f) => { const n = arr.map(f); return n.slice(0, 3).join(", ") + (n.length > 3 ? ` et ${n.length - 3} autre(s)` : ""); };

export async function computeSlides() {
    const p = getSliderPrefs(), now = Date.now(), out = [];
    if (p.types.rappels) {
        const list = (await dbAll("rappels")).filter(r => parseLocalDate(r.date).getTime() - now < 2 * DAY).sort((a, b) => parseLocalDate(a.date) - parseLocalDate(b.date));
        if (list.length) {
            const late = list.filter(r => parseLocalDate(r.date).getTime() <= now).length;
            out.push({ cls: late ? "danger" : "warn", icon: "fa-bell", title: late ? "Rappels en retard" : "Rappels à venir", count: list.length, text: names(list, r => r.text), route: "rappel", order: 0 });
        }
    }
    if (p.types.impayesRetard || p.types.impayesProches) {
        const open = (await dbAll("impayes")).filter(l => l.date && remainingOf(l) > 0).map(l => ({ l, age: (now - parseLocalDate(l.date).getTime()) / DAY }));
        const mk = (rows, title, cls, order) => {
            if (!rows.length) return;
            const total = rows.reduce((s, r) => s + remainingOf(r.l), 0);
            out.push({ cls, icon: "fa-money-bill-wave", title, count: rows.length, text: `${formatMoney(total)} · ${names(rows, r => r.l.client)}`, route: "impayes", order });
        };
        if (p.types.impayesRetard) mk(open.filter(r => r.age > 30), "Impayés en retard", "danger", 1);
        if (p.types.impayesProches) mk(open.filter(r => r.age > 20 && r.age <= 30), "Impayés bientôt en retard", "warn", 3);
    }
    if (p.types.rupture || p.types.faible) {
        const prods = await dbAll("produits");
        if (p.types.rupture) { const r = prods.filter(x => x.stock <= 0); if (r.length) out.push({ cls: "danger", icon: "fa-box-open", title: "Rupture de stock", count: r.length, text: names(r, x => x.name), route: "produits", order: 2 }); }
        if (p.types.faible) { const r = prods.filter(x => x.stock > 0 && x.stock <= LOW_STOCK); if (r.length) out.push({ cls: "warn", icon: "fa-box", title: "Stock faible", count: r.length, text: names(r, x => `${x.name} (${x.stock})`), route: "produits", order: 4 }); }
    }
    return out.sort((a, b) => a.order - b.order).slice(0, Math.max(1, Math.min(5, p.max)));
}

/** Gère l'affichage du bandeau dans l'accueil (deux emplacements : avant / après les favoris) */
export class HomeSlider {
    constructor() {
        this.timer = null;
        this.onChange = () => this.render();
        ["kaajate:changed", "kaajate:pulled", "kaajate:slider"].forEach(e => window.addEventListener(e, this.onChange));
        this.render();
    }
    destroy() {
        clearInterval(this.timer);
        ["kaajate:changed", "kaajate:pulled", "kaajate:slider"].forEach(e => window.removeEventListener(e, this.onChange));
    }
    async render() {
        clearInterval(this.timer);
        const p = getSliderPrefs();
        const before = document.getElementById("slider-before"), after = document.getElementById("slider-after");
        if (!before || !after) return;
        before.innerHTML = after.innerHTML = "";
        const slides = p.enabled ? await computeSlides() : [];
        if (!slides.length) return;
        const host = p.position === "after" ? after : before;
        host.innerHTML = `
          <div class="info-slider">
            <div class="slides">${slides.map(s => `
              <div class="slide slide-${s.cls}" data-route="${s.route}">
                <i class="fas ${s.icon} slide-icon"></i>
                <div class="slide-main"><div class="slide-title">${escapeHtml(s.title)}</div><div class="slide-text">${escapeHtml(s.text)}</div></div>
                <span class="slide-count">${s.count}</span>
              </div>`).join("")}</div>
            ${slides.length > 1 ? `<div class="slide-dots">${slides.map((_, i) => `<span class="${i ? "" : "on"}"></span>`).join("")}</div>` : ""}
          </div>`;
        const track = host.querySelector(".slides"), dots = host.querySelectorAll(".slide-dots span");
        track.addEventListener("click", (e) => { const s = e.target.closest(".slide"); if (s) navigateTo(s.dataset.route); });
        track.addEventListener("scroll", () => {
            const i = Math.round(track.scrollLeft / track.clientWidth);
            dots.forEach((d, k) => d.classList.toggle("on", k === i));
        });
        if (p.autoplay && slides.length > 1) {
            this.timer = setInterval(() => {
                if (!track.isConnected) { clearInterval(this.timer); return; }
                const i = (Math.round(track.scrollLeft / track.clientWidth) + 1) % slides.length;
                track.scrollTo({ left: i * track.clientWidth, behavior: "smooth" });
            }, 4500);
        }
    }
}
