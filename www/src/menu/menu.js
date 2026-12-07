import { SERVICES, cardHtml } from "../utils/services.js";

export class MenuModule {
    constructor() {
        document.getElementById("menu-grid").innerHTML = SERVICES.map(cardHtml).join("");
    }
}
