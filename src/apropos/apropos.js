import { APP_VERSION } from "../utils/version.js";

export class AproposModule {
    constructor() {
        document.getElementById("about-version").textContent = "Version " + APP_VERSION;
    }
}
