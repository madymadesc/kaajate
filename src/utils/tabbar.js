// Barre d'onglets configurable : nombre d'icônes, services et style
import { SERVICES } from "./services.js";

const KEY = "tabbar";
export const TAB_STYLES = [
    { id: "classic", label: "Classique", icon: "fa-grip-lines" },
    { id: "float", label: "Flottante", icon: "fa-window-minimize" },
    { id: "icons", label: "Icônes seules", icon: "fa-ellipsis-h" }
];
const PRESETS = {
    3: ["home", "vente", "menu"],
    4: ["home", "vente", "menu", "impayes"],
    5: ["home", "vente", "operations", "menu", "impayes"]
};
export const defaultItems = (count) => PRESETS[count].slice();

/** Destinations possibles : Accueil, Menu et tous les services */
export const TAB_CHOICES = [
    { route: "home", label: "Accueil", short: "Accueil", icon: "fa-home" },
    { route: "menu", label: "Menu", short: "Menu", icon: "fa-th-large" }
].concat(SERVICES);

export function getTabConfig() {
    let c;
    try { c = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { c = null; }
    if (!c || !PRESETS[c.count]) c = { count: 4, style: "classic", items: defaultItems(4) };
    const valid = (r) => TAB_CHOICES.some(x => x.route === r);
    c.items = (c.items || []).filter(valid);
    while (c.items.length < c.count) c.items.push(defaultItems(c.count).find(r => !c.items.includes(r)) || "menu");
    c.items = c.items.slice(0, c.count);
    return c;
}
export const setTabConfig = (c) => localStorage.setItem(KEY, JSON.stringify(c));

/** Barre d'onglets activée (par défaut) ou désactivée */
export const isTabBarEnabled = () => localStorage.getItem("tabbarOn") !== "0";
export function setTabBarEnabled(on) {
    localStorage.setItem("tabbarOn", on ? "1" : "0");
    applyTabBarState();
}
/** Marque la page (réserve ou non la place de la barre en bas) */
export function applyTabBarState() {
    document.documentElement.dataset.tabbar = isTabBarEnabled() ? "on" : "off";
}

export function buildTabBar() {
    const c = getTabConfig();
    return `<nav class="tab-bar" data-style="${c.style}" data-count="${c.count}">${c.items.map(r => {
        const t = TAB_CHOICES.find(x => x.route === r);
        return `<a href="#${r}" class="tab-item" data-tab="${r}"><i class="fas ${t.icon}"></i><span>${t.short || t.label}</span></a>`;
    }).join("")}</nav>`;
}
/** La barre s'affiche sur Accueil, Menu et sur les services choisis */
export const showsTabBar = (route) => isTabBarEnabled() && (route === "home" || route === "menu" || getTabConfig().items.includes(route));
