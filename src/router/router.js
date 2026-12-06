import { LoginModule } from "../login/login.js";
import { HomeModule } from "../home/home.js";
import { ImpayesModule } from "../impayes/impayes.js";
import { RappelModule } from "../rappel/rappel.js";
import { CaModule } from "../ca/ca.js";
import { RegistreModule } from "../registre/registre.js";
import { ContactModule } from "../contact/contact.js";
import { RecuRapideModule } from "../recu-rapide/recu-rapide.js";
import { PeintureModule } from "../peinture/peinture.js";
import { ProduitsModule } from "../produits/produits.js";
import { DocumentsModule } from "../documents/documents.js";
import { ProfileModule } from "../profile/profile.js";
import { SettingsModule } from "../settings/settings.js";
import { EntetesModule } from "../entetes/entetes.js";
import { VenteModule } from "../vente/vente.js";
import { CoffreModule } from "../coffre/coffre.js";
import { getAuth } from "../utils/sync.js";
import { MenuModule } from "../menu/menu.js";
import { attachBell } from "../notifications/notifications.js";
import { toast, navigateTo } from "../utils/utils.js";

const TAB_BAR = `
<nav class="tab-bar">
  <a href="#home" class="tab-item" data-tab="home"><i class="fas fa-home"></i><span>Accueil</span></a>
  <a href="#vente" class="tab-item" data-tab="vente"><i class="fas fa-cash-register"></i><span>Vente</span></a>
  <a href="#menu" class="tab-item" data-tab="menu"><i class="fas fa-th-large"></i><span>Menu</span></a>
  <a href="#impayes" class="tab-item" data-tab="impayes"><i class="fas fa-money-bill-wave"></i><span>Impayés</span></a>
</nav>`;

const ROUTES = {
    login: { html: "src/login/login.html", make: () => new LoginModule() },
    home: { html: "src/home/home.html", tabs: true, make: () => new HomeModule() },
    vente: { html: "src/vente/vente.html", tabs: true, make: () => new VenteModule() },
    menu: { html: "src/menu/menu.html", tabs: true, make: () => new MenuModule() },
    impayes: { html: "src/impayes/impayes.html", tabs: true, make: () => new ImpayesModule() },
    rappel: { html: "src/rappel/rappel.html", make: () => new RappelModule() },
    ca: { html: "src/ca/ca.html", make: () => new CaModule() },
    registre: { html: "src/registre/registre.html", make: () => new RegistreModule() },
    contact: { html: "src/contact/contact.html", make: () => new ContactModule() },
    isago: { html: "src/recu-rapide/recu-rapide.html", make: () => new RecuRapideModule("isago") },
    energie: { html: "src/recu-rapide/recu-rapide.html", make: () => new RecuRapideModule("energie") },
    devispeinture: { html: "src/peinture/peinture.html", make: () => new PeintureModule() },
    produits: { html: "src/produits/produits.html", make: () => new ProduitsModule() },
    recu: { html: "src/documents/documents.html", make: () => new DocumentsModule("recu") },
    facture: { html: "src/documents/documents.html", make: () => new DocumentsModule("facture") },
    devis: { html: "src/documents/documents.html", make: () => new DocumentsModule("devis") },
    entetes: { html: "src/entetes/entetes.html", make: () => new EntetesModule() },
    coffre: { html: "src/coffre/coffre.html", make: () => new CoffreModule() },
    profile: { html: "src/profile/profile.html", make: () => new ProfileModule() },
    settings: { html: "src/settings/settings.html", make: () => new SettingsModule() }
};

// Anciennes adresses : les 4 services sont regroupés dans « Contact »
const ALIASES = { client: "contact", master: "contact", ussd: "contact", service: "contact" };

const setLoader = (visible) => document.getElementById("loader")?.classList.toggle("hidden", !visible);

export class RouterModule {
    constructor() {
        this.app = document.getElementById("app");
        this.current = null;
        this.navToken = 0;
        this.lastRoute = "";
        this.suppress = false;
        this.trail = []; // pages visitées, pour que « retour » revienne vraiment en arrière

        // Navigation par cartes (data-page) et bouton retour, pour toutes les pages
        this.app.addEventListener("click", (e) => {
            const card = e.target.closest("[data-page]");
            if (card) { navigateTo(card.getAttribute("data-page")); return; }
            if (e.target.closest("#btn-retour")) this.goBack();
        });
        window.addEventListener("hashchange", () => {
            if (this.suppress) { this.suppress = false; return; }
            this.loadPage(location.hash.replace("#", ""));
        });
        this.loadPage(location.hash.replace("#", ""));
    }

    async loadPage(route) {
        const token = ++this.navToken;
        if (ALIASES[route]) { location.replace("#" + ALIASES[route]); return; }
        const auth = await getAuth();

        if (!auth && route !== "login") { location.replace("#login"); return; }         // premier lancement
        if (auth && auth.mode === "user" && route === "login") { location.replace("#home"); return; }
        if (!route) { location.replace(auth ? "#home" : "#login"); return; }
        if (!ROUTES[route]) {                                                          // page inconnue : on reste
            toast("Page introuvable", 2000, "info");
            this.suppress = true;
            location.replace("#" + (this.lastRoute || (auth ? "home" : "login")));
            return;
        }

        const t = this.trail;
        if (t[t.length - 2] === route) t.pop();
        else if (t[t.length - 1] !== route) t.push(route);

        setLoader(true);
        try {
            const def = ROUTES[route];
            const res = await fetch(def.html);
            if (!res.ok) throw new Error("HTTP " + res.status);
            const html = await res.text();
            if (token !== this.navToken) return;

            if (this.current && typeof this.current.destroy === "function") this.current.destroy();
            this.app.innerHTML = html + (def.tabs ? TAB_BAR : "");
            document.querySelectorAll(".tab-item").forEach(t => t.classList.toggle("active", t.dataset.tab === route));
            if (route !== "login") attachBell(this.app);
            window.scrollTo(0, 0);
            this.lastRoute = route;
            this.current = def.make ? def.make() : null;
        } catch (err) {
            console.error(`Erreur chargement ${route} :`, err);
            if (token === this.navToken) this.app.innerHTML = `<h2 style="padding:20px">Erreur de chargement.<br/>Vérifiez votre connexion puis réessayez.</h2>`;
        } finally {
            if (token === this.navToken) setLoader(false);
        }
    }

    /** Retour : ferme d'abord une fenêtre ouverte, puis une vue interne, puis revient à la page précédente */
    goBack() {
        const open = Array.from(document.querySelectorAll(".popup:not(.hidden)")).pop();
        if (open) { open.classList.add("hidden"); return; }
        if (this.current && typeof this.current.onBack === "function" && this.current.onBack()) return;
        if (this.trail.length > 1) history.back();
        else location.replace("#menu");
    }
}
