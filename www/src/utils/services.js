// Catalogue des services : utilisé par le menu, les favoris de l'accueil et les notifications
import { dbGet, dbPut } from "./db.js";

export const SERVICES = [
    { route: "vente", label: "Vente", icon: "fa-cash-register" },
    { route: "operations", label: "Opérations", icon: "fa-history" },
    { route: "impayes", label: "Impayés", icon: "fa-money-bill-wave" },
    { route: "epargne", label: "Épargne", icon: "fa-piggy-bank" },
    { route: "produits", label: "Produits", icon: "fa-box-open" },
    { route: "contact", label: "Contact", icon: "fa-address-book" },
    { route: "recu", label: "Reçu", icon: "fa-receipt" },
    { route: "devispeinture", label: "Devis peinture", short: "Peinture", icon: "fa-paint-roller" },
    { route: "isago", label: "Reçu ISAGO", short: "ISAGO", icon: "fa-bolt" },
    { route: "energie", label: "Reçu EDM / SOMAGEP", short: "EDM", icon: "fa-lightbulb" },
    { route: "facture", label: "Facture", icon: "fa-file-invoice-dollar" },
    { route: "devis", label: "Devis", icon: "fa-file-signature" },
    { route: "entetes", label: "En-têtes & pieds de page", short: "En-têtes", icon: "fa-heading" },
    { route: "coffre", label: "Coffre", icon: "fa-lock" },
    { route: "registre", label: "Registre", icon: "fa-book" },
    { route: "ca", label: "Chiffre d'affaires", short: "CA", icon: "fa-chart-line" },
    { route: "rappel", label: "Rappels", icon: "fa-bell" }
];
export const DEFAULT_FAVORITES = ["vente", "produits", "recu", "facture", "devis", "contact"];

export const cardHtml = (s) =>
    `<div class="card" data-page="${s.route}"><i class="fas ${s.icon}"></i><span>${s.label}</span></div>`;

/** Favoris enregistrés dans le compte (synchronisés), sinon liste par défaut */
export async function getFavorites() {
    const prefs = await dbGet("settings", "prefs");
    if (!prefs || !Array.isArray(prefs.favorites)) return DEFAULT_FAVORITES;
    // anciens services regroupés dans « Contact »
    const mapped = prefs.favorites.map(r => ["client", "master", "ussd", "service"].includes(r) ? "contact" : r);
    return mapped.filter((r, i) => mapped.indexOf(r) === i);
}
export async function setFavorites(favorites) {
    const prefs = (await dbGet("settings", "prefs")) || { id: "prefs" };
    await dbPut("settings", Object.assign({}, prefs, { favorites }));
}
