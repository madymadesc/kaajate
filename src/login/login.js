import { toast, showPopup } from "../utils/utils.js";
import { signIn, signUp, resetPassword, continueAsGuest, isConfigured, syncNow } from "../utils/sync.js";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export class LoginModule {
    constructor() {
        this.emailInput = document.getElementById("email");
        this.passwordInput = document.getElementById("password");
        this.busy = false;
        document.getElementById("login-btn").addEventListener("click", () => this.run(() => this.handleLogin()));
        document.getElementById("signup-btn").addEventListener("click", () => this.run(() => this.handleSignup()));
        document.getElementById("guest-btn").addEventListener("click", () => this.run(() => this.handleGuest()));
        document.getElementById("forgot-link").addEventListener("click", (e) => { e.preventDefault(); this.handleReset(); });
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
    readForm() {
        const email = this.emailInput.value.trim();
        const password = this.passwordInput.value;
        if (!EMAIL_RE.test(email)) {
            toast("Adresse email invalide", 3000, "error");
            return null;
        }
        if (password.length < 6) {
            toast("Mot de passe : 6 caractères minimum", 3000, "error");
            return null;
        }
        return { email, password };
    }
    async handleLogin() {
        const f = this.readForm();
        if (!f)
            return;
        await signIn(f.email, f.password);
        toast("Connecté", 2000, "success");
        syncNow(); // en arrière-plan
        location.replace("#home");
    }
    async handleSignup() {
        const f = this.readForm();
        if (!f)
            return;
        const r = await signUp(f.email, f.password);
        if (r === "confirm") {
            toast("Compte créé. Confirmez votre email puis connectez-vous.", 5000, "success");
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
