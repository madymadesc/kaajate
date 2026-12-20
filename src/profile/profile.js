import { getAuth, syncNow, syncStatusText, SYNC_MODES, getSyncMode, setSyncMode } from "../utils/sync.js";
import { toast } from "../utils/utils.js";

export class ProfileModule {
    constructor() {
        this.onSync = (e) => this.setStatus(e.detail);
        window.addEventListener("kaajate:sync", this.onSync);
        document.getElementById("sync-now").addEventListener("click", () => this.sync());
        const sel = document.getElementById("sync-mode");
        sel.innerHTML = SYNC_MODES.map(([v, label]) => `<option value="${v}">${label}</option>`).join("");
        sel.value = getSyncMode();
        sel.addEventListener("change", () => { setSyncMode(sel.value); toast("Synchronisation automatique : " + sel.options[sel.selectedIndex].text.toLowerCase(), 2500, "success"); });
        this.load();
    }
    destroy() {
        window.removeEventListener("kaajate:sync", this.onSync);
    }

    setStatus(text) {
        const el = document.getElementById("sync-status");
        if (el) el.textContent = text;
    }

    async sync() {
        const btn = document.getElementById("sync-now");
        btn.disabled = true;
        const ok = await syncNow();
        btn.disabled = false;
        toast(ok ? "Synchronisé" : "Synchronisation impossible", 2500, ok ? "success" : "warning");
    }

    async load() {
        const auth = await getAuth();
        const isUser = !!auth && auth.mode === "user";
        document.getElementById("profile-account").textContent = isUser ? `Connecté : ${auth.email}${auth.phone ? " · " + auth.phone : ""}` : "Mode sans compte : vos données restent sur cet appareil.";
        document.getElementById("profile-login").classList.toggle("hidden", isUser);
        document.getElementById("sync-now").classList.toggle("hidden", !isUser);
        document.getElementById("sync-mode-row").classList.toggle("hidden", !isUser);
        this.setStatus(isUser ? await syncStatusText() : "La synchronisation entre appareils demande un compte : connectez-vous pour l'activer.");
    }
}
