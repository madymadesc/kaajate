import { toast, showPopup } from "../utils/utils.js";
import { signIn, signUp, resetPassword, continueAsGuest, isConfigured, syncNow } from "../utils/sync.js";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9][0-9 .-]{6,17}$/;
export class LoginModule {
    constructor() {
        this.busy = false;
        const $ = (id) => document.getElementById(id);
        this.$ = $;
        // bascule Connexion / Inscription
        document.querySelectorAll(".login-tab").forEach(t => t.addEventListener("click", () => this.show(t.dataset.tab)));
        // œil : afficher / masquer le mot de passe
        document.querySelectorAll(".pw-eye").forEach(b => b.addEventListener("click", () => {
            const input = b.parentElement.querySelector("input");
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            b.querySelector("i").className = show ? "fas fa-eye-slash" : "fas fa-eye";
            b.setAttribute("aria-label", show ? "Masquer le mot de passe" : "Afficher le mot de passe");
        }));
        $("form-login").addEventListener("submit", (e) => { e.preventDefault(); this.run(() => this.handleLogin()); });
        $("form-signup").addEventListener("submit", (e) => { e.preventDefault(); this.run(() => this.handleSignup()); });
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
    check(email, password) {
        if (!EMAIL_RE.test(email)) { toast("Adresse e-mail invalide", 3000, "error"); return false; }
        if (password.length < 6) { toast("Mot de passe : 6 caractères minimum", 3000, "error"); return false; }
        return true;
    }
    async handleLogin() {
        const email = this.$("login-email").value.trim(), password = this.$("login-password").value;
        if (!this.check(email, password))
            return;
        await signIn(email, password);
        toast("Connecté", 2000, "success");
        syncNow(); // en arrière-plan
        location.replace("#home");
    }
    async handleSignup() {
        const email = this.$("su-email").value.trim(), phone = this.$("su-phone").value.trim();
        const password = this.$("su-password").value, again = this.$("su-password2").value;
        if (!this.check(email, password))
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
            title: "Mot de passe oublié",
            content: `<label>Votre email</label>
                <input type="email" id="reset-email" style="width:100%;margin:8px 0" />
                <button id="reset-btn">Envoyer le lien</button>`,
            onOpen: () => {
                document.getElementById("reset-btn").addEventListener("click", async () => {
                    const email = document.getElementById("reset-email").value.trim();
                    if (!EMAIL_RE.test(email)) {
                        toast("Adresse email invalide", 3000, "error");
                        return;
                    }
                    try {
                        await resetPassword(email);
                        toast("Si ce compte existe, un email vient d'être envoyé", 5000, "success");
                    }
                    catch (e) {
                        toast(e.message, 4000, "error");
                    }
                });
            }
        });
    }
}
