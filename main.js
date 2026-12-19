import { RouterModule } from "./src/router/router.js";
import { migrateFromLocalStorage } from "./src/utils/db.js";
import { initAutoSync } from "./src/utils/sync.js";
import { initNotifications } from "./src/notifications/notifications.js";
import { applyTheme } from "./src/utils/utils.js";
import { initLock } from "./src/utils/lock.js";
import { applyTabBarState } from "./src/utils/tabbar.js";
import { initBackButton } from "./src/utils/backbutton.js";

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
    initBackButton(new RouterModule());
    initAutoSync();
    initNotifications();
})();
