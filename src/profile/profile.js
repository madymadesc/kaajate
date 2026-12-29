import { getAuth, changePassword, resyncAll, syncNow, getSyncError, syncStatusText, SYNC_MODES, getSyncMode, setSyncMode } from "../utils/sync.js";
import { toast, bindPasswordEyes, escapeHtml } from "../utils/utils.js";
import { safeColor } from "../utils/security.js";
import { getDefaultEntete } from "../documents/docdata.js";
import { buildHeader, buildFooter } from "../documents/print.js";
import { MODELES } from "../entetes/templates.js";

export class ProfileModule {
    constructor() {
        this.onSync = (e) => this.setStatus(e.detail);
        window.addEventListener("kaajate:sync", this.onSync);
        this.onPulled = () => this.renderShop();
        window.addEventListener("kaajate:pulled", this.onPulled);
        this.renderShop();
        document.getElementById("sync-now").addEventListener("click", () => this.sync());
        document.getElementById("sync-all").addEventListener("click", () => this.sync(true));
        const sel = document.getElementById("sync-mode");
        sel.innerHTML = SYNC_MODES.map(([v, label]) => `<option value="${v}">${label}</option>`).join("");
        sel.value = getSyncMode();
        sel.addEventListener("change", () => { setSyncMode(sel.value); toast("Synchronisation automatique : " + sel.options[sel.selectedIndex].text.toLowerCase(), 2500, "success"); });
        // un seul bloc ouvert à la fois, comme dans les Paramètres
        const blocks = Array.from(document.querySelectorAll("details[data-acc]"));
        blocks.forEach(d => d.addEventListener("toggle", () => { if (d.open) blocks.forEach(o => { if (o !== d) o.open = false; }); }));
        bindPasswordEyes();
        document.getElementById("pw-save").addEventListener("click", () => this.savePassword());
        this.load();
    }

    async savePassword() {
        const $ = (id) => document.getElementById(id);
        const current = $("pw-current").value, next = $("pw-new").value, again = $("pw-new2").value;
        if (!current) { toast("Saisissez votre mot de passe actuel", 3000, "warning"); return; }
        if (next.length < 8) { toast("Nouveau mot de passe : 8 caractères minimum", 3000, "warning"); return; }
        if (/^\d+$/.test(next) || /^(.)\1+$/.test(next)) { toast("Choisissez un mot de passe moins évident (lettres et chiffres)", 3500, "warning"); return; }
        if (next !== again) { toast("Les deux mots de passe sont différents", 3000, "warning"); return; }
        if (next === current) { toast("Le nouveau mot de passe doit être différent", 3000, "warning"); return; }
        const btn = $("pw-save");
        btn.disabled = true;
        try {
            await changePassword(current, next);
            ["pw-current", "pw-new", "pw-new2"].forEach(id => { $(id).value = ""; });
            toast("Mot de passe modifié", 3000, "success");
        } catch (e) {
            toast(e.message, 4500, "error");
        }
        btn.disabled = false;
    }
    destroy() {
        window.removeEventListener("kaajate:sync", this.onSync);
        window.removeEventListener("kaajate:pulled", this.onPulled);
    }

    /** Ma boutique : informations et apparence de l'en-tête par défaut */
    async renderShop() {
        const e = await getDefaultEntete();
        const box = document.getElementById("profile-shop");
        if (!box) return;
        if (!e) {
            box.innerHTML = "<p>Aucun en-tête pour le moment. Créez-en un pour afficher les informations de votre boutique.</p>";
            return;
        }
        const modele = MODELES.find(m => m.id === (e.modele || "classique")) || MODELES[0];
        const rows = [["Nom de l'entreprise", e.nom], ["Description", e.description], ["Téléphone", e.telephone], ["E-mail", e.email], ["Adresse", e.adresse],
            ["Message de pied de page", e.showFooter === false ? "Désactivé" : e.footerMessage], ["Mentions", e.showFooter === false ? "" : e.footerNote], ["Modèle", modele.label]];
        const color = safeColor(e.couleur) || safeColor(localStorage.getItem("accent")) || "#0f766e";
        box.innerHTML = `
            <dl class="shop-info">${rows.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}</dl>
            <p class="shop-label">Apparence</p>
            <div class="tpl-sheet"><div class="tpl-inner" style="--pa:${color}">${buildHeader(e)}<div class="tpl-body">...</div>${buildFooter(e)}</div></div>`;
    }

    setStatus(text) {
        const el = document.getElementById("sync-status");
        if (el) el.textContent = text;
    }

    async sync(full = false) {
        const btn = document.getElementById(full ? "sync-all" : "sync-now");
        btn.disabled = true;
        const ok = full ? await resyncAll() : await syncNow();
        btn.disabled = false;
        toast(ok ? "Synchronisé" : "Synchronisation impossible : " + (getSyncError() || "réessayez"), ok ? 2500 : 7000, ok ? "success" : "error");
    }

    async load() {
        const auth = await getAuth();
        const isUser = !!auth && auth.mode === "user";
        document.getElementById("profile-account").textContent = isUser ? `Connecté : ${auth.email || "compte " + (auth.provider || "")}${auth.phone ? " · " + auth.phone : ""}${auth.provider === "google" ? " (Google)" : auth.provider === "facebook" ? " (Facebook)" : ""}` : "Mode sans compte : vos données restent sur cet appareil.";
        document.getElementById("profile-login").classList.toggle("hidden", isUser);
        document.getElementById("profile-pw-panel").classList.toggle("hidden", !isUser || (auth.provider && auth.provider !== "email"));   // pas de mot de passe pour un compte Google / Facebook
        document.getElementById("sync-now").classList.toggle("hidden", !isUser);
        document.getElementById("sync-all").classList.toggle("hidden", !isUser);
        document.getElementById("sync-mode-row").classList.toggle("hidden", !isUser);
        this.setStatus(isUser ? await syncStatusText() : "La synchronisation entre appareils demande un compte : connectez-vous pour l'activer.");
    }
}
