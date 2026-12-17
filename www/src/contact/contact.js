import { toast, confirmation, escapeHtml } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet, metaGet, metaSet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { openDetail } from "../utils/detail.js";
import { paged, renderMore } from "../utils/more.js";
import { DEFAULT_COUNTRY_CODE } from "../utils/config.js";
import { parseVcf } from "./vcard.js";
import { isNative, plugin } from "../utils/native.js";

const $ = (id) => document.getElementById(id);

// Les quatre anciens services deviennent des catégories de contact (les données existantes sont conservées)
const CATS = {
    client: { store: "clients", label: "Client", plural: "Clients", icon: "fa-user", sub: r => r.phone1, phone: r => r.phone1, wa: r => r.phone2 || r.phone1,
        title: r => r.name, search: r => [r.name, r.phone1, r.phone2, r.address, r.profession],
        fields: [{ k: "name", l: "Nom", req: 1 }, { k: "phone1", l: "Téléphone", req: 1, type: "tel" }, { k: "phone2", l: "Téléphone WhatsApp", type: "tel" }, { k: "address", l: "Adresse", req: 1 }, { k: "profession", l: "Profession" }] },
    master: { store: "masters", label: "Fournisseur", plural: "Fournisseurs", icon: "fa-boxes", sub: r => r.activity, phone: r => r.phone, wa: r => r.phone,
        title: r => r.name, search: r => [r.name, r.activity, r.phone, r.address],
        fields: [{ k: "name", l: "Nom", req: 1 }, { k: "activity", l: "Activité", req: 1, ph: "Ex : Grossiste riz et sucre" }, { k: "phone", l: "Téléphone", req: 1, type: "tel" }, { k: "address", l: "Adresse", req: 1 }] },
    service: { store: "services", label: "Service client", plural: "Service client", icon: "fa-headset", sub: r => r.value, phone: r => r.value, wa: r => r.value,
        title: r => r.label, search: r => [r.label, r.value],
        fields: [{ k: "label", l: "Service", req: 1, ph: "Ex : Orange, Moov, banque" }, { k: "value", l: "Numéro", req: 1, type: "tel" }] },
    ussd: { store: "ussd", label: "Code USSD", plural: "Codes USSD", icon: "fa-mobile-alt", sub: r => r.value, dial: r => r.value,
        title: r => r.label, search: r => [r.label, r.value],
        fields: [{ k: "label", l: "Nom", req: 1, ph: "Ex : Solde du compte" }, { k: "value", l: "Code", req: 1, ph: "Ex : *144#" }] }
};
const digits = (v) => String(v || "").replace(/\D/g, "");
const last8 = (v) => digits(v).slice(-8);
const waLink = (raw) => { const d = digits(raw); return `https://wa.me/${d.length <= 8 ? DEFAULT_COUNTRY_CODE + d : d}`; };

export class ContactModule {
    constructor() {
        this.tab = "mine";
        this.cat = "all";
        this.filter = "";
        this.phoneFilter = "";
        this.editing = null;      // { cat, id }
        this.device = [];         // contacts récupérés du téléphone
        this.onPulled = () => this.renderMine();
        this.setupEvents();
        this.renderCats();
        this.renderMine();
        this.loadDevice();
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }

    /* ---------------- Vos contacts ---------------- */
    renderCats() {
        $("ct-cats").innerHTML = [["all", "Tous"], ...Object.entries(CATS).map(([k, c]) => [k, c.plural])]
            .map(([k, label]) => `<button class="chip ${k === this.cat ? "active" : ""}" data-cat="${k}">${label}</button>`).join("");
    }

    async allMine() {
        const rows = [];
        for (const [cat, c] of Object.entries(CATS)) (await dbAll(c.store)).forEach(rec => rows.push({ cat, rec }));
        return rows.sort((a, b) => CATS[a.cat].title(a.rec).localeCompare(CATS[b.cat].title(b.rec)));
    }

    async renderMine() {
        const list = $("ct-list");
        if (!list) return;
        const rows = await this.allMine();
        const f = this.filter.toLowerCase();
        const found = rows.filter(r => (this.cat === "all" || r.cat === this.cat) &&
            CATS[r.cat].search(r.rec).some(x => (x || "").toLowerCase().includes(f)));
        $("ct-label").textContent = this.cat === "all" ? "Vos contacts" : CATS[this.cat].plural;
        $("ct-count").textContent = found.length;
        list.innerHTML = found.length ? "" : `<div class="empty-state">Aucun contact.<br/>Touchez + pour en ajouter.</div>`;
        paged(this, found, this.cat + "|" + this.filter).forEach(({ cat, rec }) => {
            const c = CATS[cat];
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.cat = cat;
            item.dataset.id = rec.id;
            item.innerHTML = `
              <div class="op-icon"><i class="fas ${c.icon}"></i></div>
              <div class="item-main">
                <div class="item-title">${escapeHtml(c.title(rec))}</div>
                <div class="item-sub">${escapeHtml(c.sub(rec) || "")}</div>
              </div>
              <span class="badge">${c.label}</span>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.renderMine());
    }

    async showMine(cat, id) {
        const c = CATS[cat];
        const rec = await dbGet(c.store, id);
        if (!rec) return;
        const extra = [];
        if (c.dial) extra.push({ label: "Composer le code", icon: "fa-mobile-alt", href: "tel:" + rec.value.replace(/\s/g, "").replace(/#/g, "%23") });
        if (c.phone && c.phone(rec)) extra.push({ label: "Appeler", icon: "fa-phone", href: "tel:" + c.phone(rec).replace(/\s/g, "") });
        if (c.wa && c.wa(rec)) extra.push({ label: "WhatsApp", icon: "fa-comment", href: waLink(c.wa(rec)) });
        openDetail({
            title: c.title(rec),
            rows: [["Type", c.label], ...c.fields.map(f => [f.l, rec[f.k]])],
            extra, onEdit: () => this.openForm(cat, id), onDelete: () => this.removeMine(cat, id)
        });
    }

    removeMine(cat, id) {
        confirmation("Supprimer ce contact ?", async () => {
            await dbDelete(CATS[cat].store, id);
            toast("Contact supprimé", 2500, "info");
            this.renderMine();
        });
    }

    /* ---------------- Formulaire ---------------- */
    renderFields(cat, values = {}) {
        $("ct-fields").innerHTML = CATS[cat].fields.map(f => `
          <div class="field"><label for="ct-f-${f.k}">${f.l}${f.req ? " *" : ""}</label>
          <input id="ct-f-${f.k}" class="input" type="${f.type || "text"}" placeholder="${escapeHtml(f.ph || "")}" /></div>`).join("");
        CATS[cat].fields.forEach(f => { $("ct-f-" + f.k).value = values[f.k] || ""; });
    }

    /** cat + id : modification ; prefill : nouveau contact prérempli (ex : depuis le téléphone) */
    async openForm(cat, id, prefill = {}) {
        this.editing = id ? { cat, id } : null;
        const rec = id ? await dbGet(CATS[cat].store, id) : null;
        $("ct-form-title").textContent = id ? "Modifier le contact" : "Nouveau contact";
        $("ct-cat").innerHTML = Object.entries(CATS).map(([k, c]) => `<option value="${k}">${c.label}</option>`).join("");
        $("ct-cat").value = cat || (this.cat !== "all" ? this.cat : "client");
        $("ct-cat").disabled = !!id;
        this.renderFields($("ct-cat").value, rec || prefill);
        $("ct-form").classList.remove("hidden");
    }

    async save() {
        const cat = $("ct-cat").value, c = CATS[cat];
        const v = {};
        c.fields.forEach(f => { v[f.k] = $("ct-f-" + f.k).value.trim(); });
        const missing = c.fields.find(f => f.req && !v[f.k]);
        if (missing) { toast(`${missing.l} : champ requis`, 3000, "error"); return; }
        const existing = this.editing ? await dbGet(c.store, this.editing.id) : null;
        await dbPut(c.store, Object.assign({}, existing || {}, v));
        $("ct-form").classList.add("hidden");
        toast(existing ? "Contact modifié" : "Contact ajouté", 2500, "success");
        this.renderMine();
        this.renderDevice();
    }

    /* ---------------- Contacts du téléphone ---------------- */
    async loadDevice() {
        this.device = (await metaGet("deviceContacts")) || [];
        if (!$("ct-pick")) return; // page quittée entre-temps
        const native = isNative();
        const picker = native || ("contacts" in navigator && "ContactsManager" in window);
        $("ct-phone-info").textContent = native
            ? "Importez le répertoire de votre téléphone : il reste sur cet appareil et vous choisissez ensuite lesquels enregistrer dans vos contacts."
            : picker
            ? "Touchez « Choisir » : votre téléphone ouvre sa liste de contacts et vous sélectionnez ceux à afficher ici. Par sécurité, le navigateur ne permet pas de lire tout le répertoire sans votre choix."
            : "Ce navigateur ne peut pas ouvrir le répertoire directement. Exportez vos contacts depuis l'application Contacts du téléphone (fichier .vcf) puis importez-les ici.";
        $("ct-pick").classList.toggle("hidden", !picker);
        if (native) $("ct-pick").innerHTML = `<i class="fas fa-address-card"></i> Importer les contacts du téléphone`;
        this.renderDevice();
    }

    async saveDevice() { await metaSet("deviceContacts", this.device); this.renderDevice(); }

    mergeDevice(incoming) {
        let added = 0;
        incoming.forEach(c => {
            const key = (c.name || "").toLowerCase() + "|" + last8(c.tels[0]);
            if (!this.device.some(d => (d.name || "").toLowerCase() + "|" + last8(d.tels[0]) === key)) { this.device.push(c); added++; }
        });
        this.device.sort((a, b) => a.name.localeCompare(b.name));
        return added;
    }

    async nativeContacts() {
        const C = plugin("Contacts");
        let perm = C.checkPermissions ? await C.checkPermissions() : { contacts: "prompt" };
        if (perm.contacts !== "granted") perm = await C.requestPermissions();
        if (perm.contacts !== "granted") { toast("Autorisation refusée : activez l'accès aux contacts dans les réglages Android", 4500, "warning"); return null; }
        const res = await C.getContacts({ projection: { name: true, phones: true } });
        return (res.contacts || []).map(c => ({
            name: (c.name && (c.name.display || [c.name.given, c.name.family].filter(Boolean).join(" "))) || (c.phones && c.phones[0] && c.phones[0].number) || "Sans nom",
            tels: (c.phones || []).map(p => (p.number || "").trim()).filter(Boolean)
        })).filter(c => c.tels.length);
    }

    async pickFromPhone() {
        if (isNative()) {
            try {
                const list = await this.nativeContacts();
                if (!list) return;
                const added = this.mergeDevice(list);
                await this.saveDevice();
                toast(`${added} contact(s) importé(s) du téléphone`, 3000, "success");
            } catch (e) { toast("Impossible de lire les contacts du téléphone" + (e && e.message ? " : " + e.message : ""), 5000, "error"); }
            return;
        }
        try {
            const res = await navigator.contacts.select(["name", "tel"], { multiple: true });
            const added = this.mergeDevice(res.map(r => ({ name: (r.name && r.name[0]) || (r.tel && r.tel[0]) || "Sans nom", tels: (r.tel || []).map(t => t.trim()) })));
            await this.saveDevice();
            toast(`${added} contact(s) ajouté(s) à la liste`, 3000, "success");
        } catch (e) {
            if (e && e.name !== "AbortError") toast("Impossible d'accéder aux contacts du téléphone", 3500, "error");
        }
    }

    async importVcf(file) {
        if (!file) return;
        const list = parseVcf(await file.text());
        if (!list.length) { toast("Aucun contact trouvé dans ce fichier", 3000, "warning"); return; }
        const added = this.mergeDevice(list);
        await this.saveDevice();
        toast(`${added} contact(s) importé(s)`, 3000, "success");
        $("ct-vcf-file").value = "";
    }

    async renderDevice() {
        const list = $("ct-phone-list");
        if (!list || !$("ct-phone-clear")) return;
        const saved = new Set();
        for (const c of Object.values(CATS)) (await dbAll(c.store)).forEach(r => [r.phone1, r.phone2, r.phone, r.value].forEach(p => p && saved.add(last8(p))));
        const f = this.phoneFilter.toLowerCase();
        const found = this.device.filter(c => c.name.toLowerCase().includes(f) || c.tels.some(t => t.includes(f)));
        $("ct-phone-clear").classList.toggle("hidden", !this.device.length);
        list.innerHTML = found.length ? "" : `<div class="empty-state">${this.device.length ? "Aucun résultat." : "Aucun contact du téléphone pour le moment."}</div>`;
        paged(this.phoneState || (this.phoneState = {}), found, f).forEach(c => {
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.key = this.device.indexOf(c);
            const known = c.tels.some(t => saved.has(last8(t)));
            item.innerHTML = `
              <div class="op-icon"><i class="fas fa-user"></i></div>
              <div class="item-main">
                <div class="item-title">${escapeHtml(c.name)}</div>
                <div class="item-sub">${escapeHtml(c.tels[0] || "Sans numéro")}</div>
              </div>
              ${known ? `<span class="badge">Enregistré</span>` : ""}`;
            list.appendChild(item);
        });
        renderMore(this.phoneState, list, found.length, () => this.renderDevice());
    }

    showDevice(index) {
        const c = this.device[index];
        if (!c) return;
        const first = c.tels[0];
        const extra = [];
        if (first) { extra.push({ label: "Appeler", icon: "fa-phone", href: "tel:" + first.replace(/\s/g, "") }); extra.push({ label: "WhatsApp", icon: "fa-comment", href: waLink(first) }); }
        extra.push({ label: "Enregistrer dans vos contacts", icon: "fa-user-plus", onClick: () => this.openForm(null, null, { name: c.name, phone1: first || "", phone: first || "", value: first || "" }) });
        openDetail({
            title: c.name,
            rows: c.tels.length ? c.tels.map((t, i) => [i ? "Autre numéro" : "Téléphone", t]) : [["Téléphone", "Aucun"]],
            extra, onDelete: () => this.removeDevice(index)
        });
    }

    removeDevice(index) {
        confirmation("Retirer ce contact de la liste ? (il reste sur votre téléphone)", async () => {
            this.device.splice(index, 1);
            await this.saveDevice();
        });
    }

    /* ---------------- Événements ---------------- */
    setupEvents() {
        $("ct-tabs").addEventListener("click", (e) => {
            const b = e.target.closest("[data-tab]");
            if (!b) return;
            this.tab = b.dataset.tab;
            $("ct-tabs").querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === b));
            $("ct-mine").classList.toggle("hidden", this.tab !== "mine");
            $("ct-phone").classList.toggle("hidden", this.tab !== "phone");
            $("ct-add").classList.toggle("hidden", this.tab !== "mine");
            $("ct-label").textContent = this.tab === "mine" ? (this.cat === "all" ? "Vos contacts" : CATS[this.cat].plural) : "Contacts du téléphone";
            $("ct-count").textContent = this.tab === "mine" ? $("ct-list").querySelectorAll(".item").length : this.device.length;
            if (this.tab === "mine") this.renderMine();
        });
        $("ct-cats").addEventListener("click", (e) => {
            const b = e.target.closest("[data-cat]");
            if (b) { this.cat = b.dataset.cat; this.renderCats(); this.renderMine(); }
        });
        $("ct-search").addEventListener("input", (e) => { this.filter = e.target.value; this.renderMine(); });
        enableSwipe($("ct-list"), {
            item: ".item",
            onTap: (el) => this.showMine(el.dataset.cat, el.dataset.id),
            onEdit: (el) => this.openForm(el.dataset.cat, el.dataset.id),
            onDelete: (el) => this.removeMine(el.dataset.cat, el.dataset.id)
        });
        $("ct-add").addEventListener("click", () => this.openForm(null, null));
        $("ct-close").addEventListener("click", () => $("ct-form").classList.add("hidden"));
        $("ct-cat").addEventListener("change", () => this.renderFields($("ct-cat").value));
        $("ct-save").addEventListener("click", () => this.save());

        $("ct-pick").addEventListener("click", () => this.pickFromPhone());
        $("ct-vcf-btn").addEventListener("click", () => $("ct-vcf-file").click());
        $("ct-vcf-file").addEventListener("change", (e) => this.importVcf(e.target.files[0]));
        $("ct-phone-search").addEventListener("input", (e) => { this.phoneFilter = e.target.value; this.renderDevice(); });
        enableSwipe($("ct-phone-list"), {
            item: ".item",
            onTap: (el) => this.showDevice(Number(el.dataset.key)),
            onDelete: (el) => this.removeDevice(Number(el.dataset.key))
        });
        $("ct-phone-clear").addEventListener("click", () => confirmation("Vider la liste des contacts du téléphone ?", async () => { this.device = []; await this.saveDevice(); }));
    }
}
