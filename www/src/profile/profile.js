import { getAuth } from "../utils/sync.js";

export class ProfileModule {
    constructor() { this.load(); }

    async load() {
        const auth = await getAuth();
        const isUser = !!auth && auth.mode === "user";
        document.getElementById("profile-account").textContent = isUser ? `Connecté : ${auth.email}` : "Mode sans compte : vos données restent sur cet appareil.";
        document.getElementById("profile-login").classList.toggle("hidden", isUser);
    }
}
