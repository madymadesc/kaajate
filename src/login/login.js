import { toast, showPopup, bindPasswordEyes } from "../utils/utils.js";
import { signIn, signUp, resetPassword, continueAsGuest, isConfigured, syncNow, getSyncError, startOAuth } from "../utils/sync.js";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9][0-9 .-]{6,17}$/;
export class LoginModule {
    constructor() {
        this.busy = false;
        const $ = (id) => document.getElementById(id);
        this.$ = $;
        // bascule Connexion / Inscription
        document.querySelectorAll(".login-tab").forEach(t => t.addEventListener("click", () => this.show(t.dataset.tab)));
        bindPasswordEyes();
        $("form-login").addEventListener("submit", (e) => { e.preventDefault(); this.run(() => this.handleLogin()); });
        $("form-signup").addEventListener("submit", (e) => { e.preventDefault(); this.run(() => this.handleSignup()); });
        document.querySelectorAll(".social-btn").forEach(b => b.addEventListener("click", () => this.run(async () => {
            toast("Ouverture de " + (b.dataset.provider === "google" ? "Google" : "Facebook") + "…", 2500, "info");
            await startOAuth(b.dataset.provider);
        })));
        $("guest-btn").addEventListener("click", () => this.run(() => this.handleGuest()));
        $("forgot-link").addEventListener("click", (e) => { e.preventDefault(); this.handleReset(); });
    }
    show(tab) {
        const signup = tab === "signup";
        document.querySelectorAll(".login-tab").forEach(t => t.classList.toggle("active", t.dataset.tab === tab));
        this.$("form-login").classList.toggle("hidden", signup);
        this.$("form-signup").classList.toggle("hidden", !signup);
        // garder l'adresse e-mail déjà saisie
        const from = this.$(signup ? "login-email" : "su-email"), to = this.$(signup ? "su-email" : "login-email");
        if (from.value && !to.value) to.value = from.value;
    }
    async run(fn) {
        if (this.busy)
            return;
        this.busy = true;
        try {
            await fn();
        }
        catch (e) {
            toast(e.message, 4000, "error");
        }
        this.busy = false;
    }
    // à la connexion on ne refuse pas les anciens mots de passe courts ; l'inscription impose un mot de passe solide
    check(email, password, strict = false) {
        if (!EMAIL_RE.test(email)) { toast("Adresse e-mail invalide", 3000, "error"); return false; }
        if (!password) { toast("Saisissez votre mot de passe", 3000, "error"); return false; }
        if (strict) {
            if (password.length < 8) { toast("Mot de passe : 8 caractères minimum", 3000, "error"); return false; }
            if (/^\d+$/.test(password) || /^(.)\1+$/.test(password)) { toast("Choisissez un mot de passe moins évident (lettres et chiffres)", 3500, "error"); return false; }
        }
        return true;
    }
    async handleLogin() {
        const email = this.$("login-email").value.trim(), password = this.$("login-password").value;
        if (!this.check(email, password))
            return;
        await signIn(email, password);
        toast("Connecté. Récupération de vos données…", 4000, "success");
        const ok = await syncNow();   // on attend : l'accueil s'affiche avec les données du compte
        if (!ok) toast("Synchronisation impossible : " + (getSyncError() || "réessayez depuis le Profil"), 7000, "error");
        location.replace("#home");
    }
    async handleSignup() {
        const email = this.$("su-email").value.trim(), phone = this.$("su-phone").value.trim();
        const password = this.$("su-password").value, again = this.$("su-password2").value;
        if (!this.check(email, password, true))
            return;
        if (!PHONE_RE.test(phone)) { toast("Numéro de téléphone invalide", 3000, "error"); return; }
        if (password !== again) { toast("Les mots de passe sont différents", 3000, "error"); return; }
        const r = await signUp(email, password, phone);
        if (r === "confirm") {
            toast("Compte créé. Confirmez votre e-mail puis connectez-vous.", 5000, "success");
            this.show("login");
            return;
        }
        toast("Compte créé", 2000, "success");
        syncNow();
        location.replace("#home");
    }
    async handleGuest() {
        await continueAsGuest();
        location.replace("#home");
    }
    handleReset() {
        if (!isConfigured()) {
            toast("Compte indisponible pour le moment", 3000, "warning");
            return;
        }
        showPopup({
            title: "Mot de passe oublié ?",
            content: `<p>Entrez votre adresse e-mail : nous vous enverrons un lien pour choisir un nouveau mot de passe.</p>
                <input type="email" id="reset-email" class="input" placeholder="Adresse e-mail" autocomplete="email" />
                <button type="button" id="reset-btn" class="button">Envoyer le lien</button>`,
            onOpen: (close) => {
                const typed = document.getElementById("login-email").value.trim();
                if (typed) document.getElementById("reset-email").value = typed;
                document.getElementById("reset-btn").addEventListener("click", async () => {
                    const email = document.getElementById("reset-email").value.trim();
                    if (!EMAIL_RE.test(email)) {
                        toast("Adresse email invalide", 3000, "error");
                        return;
                    }
                    try {
                        await resetPassword(email);
                        toast("Si ce compte existe, un e-mail vient d'être envoyé", 5000, "success");
                        close();
                    }
                    catch (e) {
                        toast(e.message, 4000, "error");
                    }
                });
            }
        });
    }
}
