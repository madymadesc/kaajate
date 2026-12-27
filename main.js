import { RouterModule } from "./src/router/router.js";
import { migrateFromLocalStorage } from "./src/utils/db.js";
import { initAutoSync } from "./src/utils/sync.js";
import { initNotifications } from "./src/notifications/notifications.js";
import { applyTheme } from "./src/utils/utils.js";
import { initLock } from "./src/utils/lock.js";
import { applyTabBarState } from "./src/utils/tabbar.js";
import { initBackButton } from "./src/utils/backbutton.js";
import { handleAuthReturn, initAuthLinks } from "./src/utils/auth-return.js";

applyTheme();
applyTabBarState();
initLock();
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);

(async function start() {
    try {
        await migrateFromLocalStorage();
    } catch (e) {
        console.error("Migration impossible :", e);
    }
    await handleAuthReturn();   // retour de Google / Facebook ou lien « mot de passe oublié » (site web)
    initBackButton(new RouterModule());
    initAuthLinks();            // même chose dans l'APK (lien profond)
    initAutoSync();
    initNotifications();
})();
