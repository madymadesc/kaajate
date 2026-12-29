import { getAuth, signOut } from "../utils/sync.js";
import { toast, confirmation, navigateTo } from "../utils/utils.js";
import { SERVICES, cardHtml, getFavorites, setFavorites } from "../utils/services.js";
import { getDefaultEntete } from "../documents/docdata.js";
import { safeImage } from "../utils/security.js";
import { HomeSlider } from "./slider.js";
import { checkForUpdate, showUpdatePopup } from "../utils/updater.js";
import { APP_VERSION } from "../utils/version.js";
import { getOperations, opItemHtml, enableOpGestures } from "../operations/ops.js";
export class HomeModule {
    constructor() {
        this.onPulled = () => { this.renderFavorites(); this.renderRecent(); this.loadUserInfo(); };
        this.bindMenuToggle();
        this.bindFavorites();
        enableOpGestures(document.getElementById("recent-list"), (el) => this.recent && this.recent.get(el.dataset.key), () => this.renderRecent());
        window.addEventListener("kaajate:pulled", this.onPulled);
        this.slider = new HomeSlider();
        this.initUpdate();
        this.renderFavorites();
        this.renderRecent();
        this.bindAccount();
        this.loadUserInfo();
    }
    destroy() {
        window.removeEventListener("kaajate:pulled", this.onPulled);
        if (this.slider) this.slider.destroy();
    }
    async loadUserInfo() {
        const auth = await getAuth();
        const name = document.getElementById("username");
        const btn = document.getElementById("logout");
        const isUser = !!auth && auth.mode === "user";
        // nom de l'entreprise (en-tête par défaut) : l'e-mail du compte reste visible dans le Profil
        const entete = await getDefaultEntete();
        const company = entete && entete.nom;
        if (name)
            name.textContent = company || (isUser ? "Mon entreprise" : "Invité");
        const avatar = document.getElementById("sm-avatar");
        const logo = entete && safeImage(entete.logo);
        if (avatar && logo)
            avatar.innerHTML = `<img src="${logo}" alt="">`;
        else if (avatar && company)
            avatar.textContent = company.charAt(0).toUpperCase();
        const chip = document.getElementById("sm-chip");
        if (chip) {
            chip.textContent = isUser ? "Connecté" : "Sans compte";
            chip.classList.toggle("on", isUser);
        }
        if (btn)
            btn.querySelector("span").textContent = isUser ? "Se déconnecter" : "Se connecter";
        if (btn)
            btn.classList.toggle("is-user", isUser);
    }
    bindAccount() {
        document.getElementById("logout")?.addEventListener("click", async () => {
            const auth = await getAuth();
            if (!auth || auth.mode !== "user") {
                navigateTo("login");
                return;
            }
            confirmation("Se déconnecter ? Vos données seront synchronisées puis effacées de cet appareil.", async () => {
                const finish = () => { toast("Déconnecté", 2000, "success"); navigateTo("login"); };
                if (await signOut()) { finish(); return; }
                // pas de connexion : on laisse le choix, sans bloquer l'utilisateur
                confirmation("Synchronisation impossible pour le moment. Se déconnecter quand même ? Les modifications non synchronisées seront perdues.", async () => {
                    await signOut({ force: true });
                    finish();
                });
            });
        });
    }
    /** Affiche « Mise à jour disponible » dans le menu quand une nouvelle version de l'APK est publiée */
    async initUpdate() {
        const v = document.getElementById("app-version");
        if (v) v.textContent = "KaaJate · version " + APP_VERSION;
        const btn = document.getElementById("update-btn");
        const update = await checkForUpdate();
        if (!btn || !update || !btn.isConnected) return;
        btn.classList.remove("hidden");
        document.getElementById("menu-toggle")?.classList.add("has-update");
        btn.addEventListener("click", () => {
            document.getElementById("sideMenu")?.classList.remove("visible");
            document.getElementById("menu-overlay")?.classList.add("hidden");
            showUpdatePopup(update);
        });
        // mise à jour obligatoire : la fenêtre s'ouvre toute seule, une fois par ouverture de l'application
        if (update.mandatory && !sessionStorage.getItem("updateShown")) {
            sessionStorage.setItem("updateShown", "1");
            showUpdatePopup(update);
        }
    }
    bindMenuToggle() {
        const sideMenu = document.getElementById("sideMenu");
        const overlay = document.getElementById("menu-overlay");
        document.getElementById("menu-toggle")?.addEventListener("click", () => {
            sideMenu?.classList.add("visible");
            overlay?.classList.remove("hidden");
        });
        overlay?.addEventListener("click", () => {
            sideMenu?.classList.remove("visible");
            overlay?.classList.add("hidden");
        });
    }

    async renderFavorites() {
        const grid = document.getElementById("fav-grid");
        if (!grid) return;
        const fav = await getFavorites();
        const items = SERVICES.filter(s => fav.includes(s.route));
        grid.innerHTML = items.map(cardHtml).join("");
        document.getElementById("fav-empty").classList.toggle("hidden", items.length > 0);
    }

    async renderRecent() {
        const list = document.getElementById("recent-list");
        if (!list) return;
        const ops = (await getOperations()).slice(0, 5);
        this.recent = new Map();
        list.innerHTML = ops.length ? "" : `<div class="empty-state">Aucune opération pour le moment.</div>`;
        ops.forEach(op => {
            this.recent.set(op.key, op);
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.key = op.key;
            item.innerHTML = opItemHtml(op, true);
            list.appendChild(item);
        });
    }

    bindFavorites() {
        const popup = document.getElementById("fav-popup");
        document.getElementById("fav-edit").addEventListener("click", async () => {
            const fav = await getFavorites();
            document.getElementById("fav-list").innerHTML = SERVICES.map(s => `
              <label class="switch-row">
                <span><i class="fas ${s.icon}"></i> ${s.label}</span>
                <input type="checkbox" value="${s.route}" ${fav.includes(s.route) ? "checked" : ""} />
              </label>`).join("");
            popup.classList.remove("hidden");
        });
        document.getElementById("fav-close").addEventListener("click", () => popup.classList.add("hidden"));
        document.getElementById("fav-save").addEventListener("click", async () => {
            const chosen = Array.from(document.querySelectorAll("#fav-list input:checked")).map(i => i.value);
            await setFavorites(chosen);
            popup.classList.add("hidden");
            this.renderFavorites();
            toast("Favoris enregistrés", 2000, "success");
        });
    }
}
