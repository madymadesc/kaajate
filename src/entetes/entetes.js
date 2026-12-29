import { toast, confirmation, escapeHtml, resizeImage } from "../utils/utils.js";
import { safeColor } from "../utils/security.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { openDetail } from "../utils/detail.js";
import { buildHeader, buildFooter } from "../documents/print.js";
import { MODELES, COULEURS, EXEMPLES } from "./templates.js";
import { paged, renderMore } from "../utils/more.js";

const $ = (id) => document.getElementById(id);
const TEXT = { nom: "en-nom", description: "en-description", telephone: "en-telephone", email: "en-email", adresse: "en-adresse", footerNote: "en-note" };

/** Aperçu miniature d'un en-tête + pied de page */
const sheet = (e) => `<div class="tpl-inner" style="--pa:${safeColor(e.couleur) || safeColor(localStorage.getItem("accent")) || "#0f766e"}">${buildHeader(e)}<div class="tpl-body">...</div>${buildFooter(e)}</div>`;

export class EntetesModule {
    constructor() {
        this.editingId = null;
        this.filter = "";
        this.state = { modele: "classique", couleur: "", logo: "" };
        this.onPulled = () => this.renderList();
        this.setupEvents();
        this.renderList();
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }

    async renderList() {
        const list = $("en-list");
        if (!list) return;
        const all = (await dbAll("entetes")).sort((a, b) => a.nom.localeCompare(b.nom));
        $("en-count").textContent = all.length;
        const f = this.filter.toLowerCase();
        const found = all.filter(e => [e.nom, e.email, e.telephone, e.adresse, e.description].some(x => (x || "").toLowerCase().includes(f)));
        const shown = paged(this, found, this.filter);
        list.innerHTML = shown.length ? "" : `<div class="empty-state">${all.length ? "Aucun résultat." : "Aucun en-tête.<br/>Touchez + ou consultez les modèles d'exemple."}</div>`;
        shown.forEach(e => {
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.id = e.id;
            item.innerHTML = `
              <span class="color-dot" style="background:${safeColor(e.couleur) || "var(--primary)"}"></span>
              <div class="item-main">
                <div class="item-title">${escapeHtml(e.nom)} ${e.parDefaut ? `<span class="badge">Défaut</span>` : ""}</div>
                <div class="item-sub">${escapeHtml((MODELES.find(m => m.id === (e.modele || "classique")) || MODELES[0]).label)}${e.telephone ? " · " + escapeHtml(e.telephone) : ""}</div>
              </div>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.renderList());
    }

    setupEvents() {
        enableSwipe($("en-list"), {
            item: ".item",
            onTap: (el) => this.showDetail(el.dataset.id),
            onEdit: (el) => this.openForm(el.dataset.id),
            onDelete: (el) => this.remove(el.dataset.id)
        });
        $("en-search").addEventListener("input", (e) => { this.filter = e.target.value; this.renderList(); });
        $("en-add").addEventListener("click", () => this.openForm(null));
        $("en-close").addEventListener("click", () => $("en-form").classList.add("hidden"));
        $("en-save").addEventListener("click", () => this.save());
        $("en-form").addEventListener("input", () => this.preview());

        $("en-modele").addEventListener("click", (e) => {
            const b = e.target.closest("[data-modele]");
            if (b) { this.state.modele = b.dataset.modele; this.renderChoices(); this.preview(); }
        });
        $("en-couleurs").addEventListener("click", (e) => {
            const b = e.target.closest("[data-color]");
            if (b) { this.state.couleur = b.dataset.color; this.renderChoices(); this.preview(); }
        });
        $("en-couleurs").addEventListener("input", (e) => {
            if (e.target.id === "en-couleur-custom") { this.state.couleur = e.target.value; this.renderChoices(); this.preview(); }
        });
        $("en-logo-file").addEventListener("change", async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            try { this.state.logo = await resizeImage(file, 300, 0.9, "image/png"); this.preview(); }
            catch (err) { toast("Image illisible", 3000, "error"); }
        });
        $("en-logo-clear").addEventListener("click", () => { this.state.logo = ""; $("en-logo-file").value = ""; this.preview(); });

        $("en-gallery-btn").addEventListener("click", () => this.openGallery());
        $("en-gallery-close").addEventListener("click", () => $("en-gallery").classList.add("hidden"));
        $("en-gallery-list").addEventListener("click", (e) => {
            const b = e.target.closest("[data-use]");
            if (b) { $("en-gallery").classList.add("hidden"); this.openForm(null, EXEMPLES[Number(b.dataset.use)]); }
        });
    }

    openGallery() {
        $("en-gallery-list").innerHTML = EXEMPLES.map((x, i) => `
          <div class="tpl-card">
            <div class="tpl-sheet">${sheet(x)}</div>
            <div class="tpl-info"><b>${escapeHtml(x.titre)}</b><span>${escapeHtml((MODELES.find(m => m.id === x.modele) || MODELES[0]).label)}</span></div>
            <button class="button" data-use="${i}"><i class="fas fa-check"></i> Utiliser ce modèle</button>
          </div>`).join("");
        $("en-gallery").classList.remove("hidden");
    }

    renderChoices() {
        $("en-modele").innerHTML = MODELES.map(m => `<button type="button" class="choice ${m.id === this.state.modele ? "active" : ""}" data-modele="${m.id}"><i class="fas ${m.icon}"></i><span>${m.label}</span></button>`).join("");
        const custom = this.state.couleur && !COULEURS.includes(this.state.couleur);
        $("en-couleurs").innerHTML = COULEURS.map(c => `<button type="button" class="swatch ${c === this.state.couleur ? "active" : ""}" data-color="${c}" style="--c:${c || "var(--primary)"}" title="${c || "Couleur de l'application"}"></button>`).join("") +
            `<label class="swatch swatch-custom ${custom ? "active" : ""}"><i class="fas fa-eye-dropper"></i><input type="color" id="en-couleur-custom" value="${custom ? (safeColor(this.state.couleur) || "#0f766e") : "#0f766e"}" /></label>`;
        $("en-logo-clear").classList.toggle("hidden", !this.state.logo);
    }

    current() {
        const e = { modele: this.state.modele, couleur: this.state.couleur, logo: this.state.logo,
            footerMessage: $("en-message").value.trim(), showAuto: $("en-auto").checked, showFooter: $("en-footer").checked, parDefaut: $("en-default").checked };
        Object.entries(TEXT).forEach(([k, el]) => { e[k] = $(el).value.trim(); });
        return e;
    }

    preview() {
        const e = this.current();
        $("en-footer-fields").classList.toggle("hidden", !e.showFooter);
        $("en-preview").innerHTML = sheet(Object.assign({}, e, { nom: e.nom || "Nom de l'entreprise" }));
        $("en-logo-clear").classList.toggle("hidden", !this.state.logo);
    }

    async showDetail(id) {
        const e = await dbGet("entetes", id);
        if (!e) return;
        openDetail({
            title: e.nom,
            html: `<div class="tpl-sheet">${sheet(e)}</div>`,
            rows: [["Modèle", (MODELES.find(m => m.id === (e.modele || "classique")) || MODELES[0]).label], ["Par défaut", e.parDefaut ? "Oui" : "Non"]],
            extra: e.parDefaut ? [] : [{ label: "Définir par défaut", icon: "fa-star", onClick: () => this.setDefault(id) }],
            onEdit: () => this.openForm(id), onDelete: () => this.remove(id)
        });
    }

    remove(id) {
        confirmation("Supprimer cet en-tête ? Les documents déjà créés n'auront plus d'en-tête.", async () => {
            await dbDelete("entetes", id);
            toast("En-tête supprimé", 2500, "info");
            this.renderList();
        });
    }

    async setDefault(id) {
        for (const e of await dbAll("entetes")) {
            if (!!e.parDefaut !== (e.id === id)) await dbPut("entetes", Object.assign({}, e, { parDefaut: e.id === id }));
        }
        toast("En-tête par défaut mis à jour", 2000, "success");
        this.renderList();
    }

    /** id : modification ; exemple : nouvel en-tête prérempli depuis un modèle d'exemple */
    async openForm(id, exemple) {
        this.editingId = id;
        const e = id ? await dbGet("entetes", id) : (exemple || null);
        $("en-form-title").textContent = id ? "Modifier l'en-tête" : "Nouvel en-tête";
        Object.entries(TEXT).forEach(([k, el]) => { $(el).value = e ? e[k] || "" : ""; });
        $("en-message").value = e && e.footerMessage !== undefined ? e.footerMessage : "Merci de votre confiance";
        $("en-auto").checked = e ? e.showAuto !== false : true;
        $("en-footer").checked = e ? e.showFooter !== false : true;
        $("en-default").checked = id ? !!e.parDefaut : (await dbAll("entetes")).length === 0;
        this.state = { modele: (e && e.modele) || "classique", couleur: (e && e.couleur) || "", logo: (e && e.logo) || "" };
        $("en-logo-file").value = "";
        this.renderChoices();
        this.preview();
        $("en-form").classList.remove("hidden");
    }

    async save() {
        const data = this.current();
        if (data.nom.length < 2) { toast("Le nom doit contenir au moins 2 caractères", 3000, "error"); return; }
        const all = await dbAll("entetes");
        if (all.some(e => e.id !== this.editingId && e.nom.toLowerCase() === data.nom.toLowerCase())) {
            toast("Un en-tête avec ce nom existe déjà", 3000, "error"); return;
        }
        const existing = this.editingId ? await dbGet("entetes", this.editingId) : null;
        const saved = await dbPut("entetes", Object.assign({}, existing || {}, data));
        if (saved.parDefaut) {
            for (const e of all) if (e.id !== saved.id && e.parDefaut) await dbPut("entetes", Object.assign({}, e, { parDefaut: false }));
        }
        $("en-form").classList.add("hidden");
        toast(existing ? "En-tête modifié" : "En-tête créé", 2500, "success");
        this.renderList();
    }
}
