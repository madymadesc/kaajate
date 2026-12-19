// Bouton « retour » du téléphone (APK) : même comportement que la flèche de retour de l'application
import { isNative, plugin } from "./native.js";
import { toast } from "./utils.js";

export function initBackButton(router) {
    if (!isNative()) return;
    const App = plugin("App");
    if (!App || !App.addListener) return;
    let lastExit = 0;
    const click = (sel, root = document) => { const b = root.querySelector(sel); if (b) b.click(); return !!b; };

    App.addListener("backButton", () => {
        // 1. question de confirmation ouverte
        if (click("#confirm-container .confirm-no")) return;
        // 2. écran de verrouillage : annulable ou on met l'application en arrière-plan
        const lock = document.getElementById("lock-screen");
        if (lock) { if (!click("[data-cancel]", lock)) App.minimizeApp(); return; }
        // 3. scanner de codes-barres
        const scanner = document.querySelector(".scanner");
        if (scanner) { click("[data-close]", scanner); return; }
        // 4. menu latéral de l'accueil
        const side = document.querySelector("#sideMenu.visible");
        if (side) { click("#menu-overlay"); return; }
        // 5. fenêtre ouverte, vue interne ou page précédente (comme la flèche de l'application)
        const route = location.hash.replace("#", "");
        const popup = document.querySelector(".popup:not(.hidden)");
        if (!popup && (route === "home" || route === "login" || route === "")) {
            // page d'accueil : double appui pour quitter
            if (Date.now() - lastExit < 2000) { App.exitApp(); return; }
            lastExit = Date.now();
            toast("Appuyez encore pour quitter", 2000, "info");
            return;
        }
        if (!popup && route === "menu" && router.trail.length <= 1 && !(router.current && router.current.onBack && router.current.onBack())) {
            location.replace("#home");
            return;
        }
        router.goBack();
    });
}
