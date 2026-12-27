import { APP_VERSION } from "../utils/version.js";
import { GITHUB_REPO } from "../utils/config.js";
import { isNative } from "../utils/native.js";

export class AproposModule {
    constructor() {
        document.getElementById("about-version").textContent = "Version " + APP_VERSION;
        // sur le site web : proposer l'APK de la dernière release GitHub (inutile dans l'application elle-même)
        if (!isNative()) {
            document.getElementById("apk-link").href = `https://github.com/${GITHUB_REPO}/releases/latest/download/KaaJate.apk`;
            document.getElementById("about-download").classList.remove("hidden");
        }
    }
}
