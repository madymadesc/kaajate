import { getAuth, signOut, syncNow, syncStatusText } from "../utils/sync.js";
import { toast, confirmation, navigateTo, escapeHtml, formatNumber } from "../utils/utils.js";
import { SERVICES, cardHtml, getFavorites, setFavorites } from "../utils/services.js";
import { getRecentOperations, whenLabel } from "./recent.js";
export class HomeModule {
    constructor() {
        this.onSync = (e) => this.setStatus(e.detail);
        this.onPulled = () => { this.renderFavorites(); this.renderRecent(); };
        this.bindMenuToggle();
        this.bindFavorites();
        window.addEventListener("kaajate:pulled", this.onPulled);
        this.renderFavorites();
        this.renderRecent();
        this.bindAccount();
        window.addEventListener("kaajate:sync", this.onSync);
        this.loadUserInfo();
    }
    destroy() {
        window.removeEventListener("kaajate:sync", this.onSync);
        window.removeEventListener("kaajate:pulled", this.onPulled);
    }
    setStatus(text) {
        const el = document.getElementById("sync-status");
        if (el)
            el.textContent = text;
    }
    async loadUserInfo() {
        const auth = await getAuth();
        const name = document.getElementById("username");
        const btn = document.getElementById("logout");
        const syncBtn = document.getElementById("sync-now");
        const isUser = !!auth && auth.mode === "user";
        if (name)
            name.textContent = isUser ? (auth.email || "Connecté") : "Invité";
        const avatar = document.getElementById("sm-avatar");
        if (avatar && isUser && auth.email)
            avatar.textContent = auth.email.charAt(0).toUpperCase();
        const chip = document.getElementById("sm-chip");
        if (chip) {
            chip.textContent = isUser ? "Connecté" : "Sans compte";
            chip.classList.toggle("on", isUser);
        }
        if (btn)
            btn.querySelector("span").textContent = isUser ? "Se déconnecter" : "Se connecter";
        if (btn)
            btn.classList.toggle("is-user", isUser);
        if (syncBtn)
            syncBtn.classList.toggle("hidden", !isUser);
        this.setStatus(await syncStatusText());
    }
    bindAccount() {
        document.getElementById("logout")?.addEventListener("click", async () => {
            const auth = await getAuth();
            if (!auth || auth.mode !== "user") {
                navigateTo("login");
                return;
            }
            confirmation("Se déconnecter ? Vos données seront synchronisées puis effacées de cet appareil.", async () => {
                const ok = await signOut();
                if (!ok) {
                    toast("Connexion internet requise pour synchroniser avant de se déconnecter", 4000, "warning");
                    return;
                }
                toast("Déconnecté", 2000, "success");
                navigateTo("login");
            });
        });
        document.getElementById("sync-now")?.addEventListener("click", async () => {
            const ok = await syncNow();
            toast(ok ? "Synchronisé " : "Synchronisation impossible", 2500, ok ? "success" : "warning");
        });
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
        const ops = await getRecentOperations(5);
        list.innerHTML = ops.length ? "" : `<div class="empty-state">Aucune opération pour le moment.</div>`;
        ops.forEach(o => {
            const sign = o.kind === "in" ? "+" : o.kind === "out" ? "−" : "";
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.page = o.route;
            item.innerHTML = `
              <div class="op-icon ${o.kind}"><i class="fas ${o.icon}"></i></div>
              <div class="item-main">
                <div class="item-title">${escapeHtml(o.title)}</div>
                <div class="item-sub">${escapeHtml(o.sub)} · ${whenLabel(o.at)}</div>
              </div>
              <div class="item-right ${o.kind}">${sign}${formatNumber(o.amount)}</div>`;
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
