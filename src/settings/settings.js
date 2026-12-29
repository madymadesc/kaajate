import { toast, confirmation, applyTheme, todayStr, getDocSettings, setDocSettings } from "../utils/utils.js";
import { STORES, dbAll, dbPut, dbDelete } from "../utils/db.js";
import { formatNumber } from "../utils/utils.js";
import { SERVICES, cardHtml } from "../utils/services.js";
import { getPrefs, setPrefs, requestNotifPermission } from "../notifications/notifications.js";
import { getSliderPrefs, setSliderPrefs, SLIDE_TYPES } from "../home/slider.js";
import { saveBlob } from "../utils/native.js";
import { safeColor, isSafeId, cleanRecord } from "../utils/security.js";
import { getTabConfig, setTabConfig, defaultItems, buildTabBar, isTabBarEnabled, setTabBarEnabled, showsTabBar, TAB_CHOICES, TAB_STYLES } from "../utils/tabbar.js";
import { getLock, applyLock, setDelay, showLockScreen, deviceLockAvailable } from "../utils/lock.js";

const $ = (id) => document.getElementById(id);

// Services dont on peut supprimer les données : mêmes services que dans l'application
// (les documents sont séparés par type et par groupe)
const docGroup = (d) => d.groupe || (d.isISAGO || d.typeRecu === "ISAGO" ? "isago" : "defaut");
const DEL_SERVICES = [
    { id: "ventes", label: "Ventes", stores: ["ventes"] },
    { id: "impayes", label: "Impayés", stores: ["impayes"] },
    { id: "epargne", label: "Épargne", stores: ["epargne"] },
    { id: "produits", label: "Produits", stores: ["produits"] },
    // Contact regroupe les clients, fournisseurs, numéros de service client et codes USSD
    { id: "contact", label: "Contacts", stores: ["clients", "masters", "services", "ussd"] },
    { id: "recu", label: "Reçus", stores: ["documents"], match: d => d.type === "recu" && !["isago", "energie"].includes(docGroup(d)) },
    { id: "devispeinture", label: "Devis peinture", stores: ["documents"], match: d => d.type === "devis" && docGroup(d) === "peinture" },
    { id: "isago", label: "Reçus ISAGO", stores: ["documents"], match: d => d.type === "recu" && docGroup(d) === "isago" },
    { id: "energie", label: "Reçus EDM / SOMAGEP", stores: ["documents"], match: d => d.type === "recu" && docGroup(d) === "energie" },
    { id: "facture", label: "Factures", stores: ["documents"], match: d => d.type === "facture" },
    { id: "devis", label: "Devis", stores: ["documents"], match: d => d.type === "devis" && docGroup(d) !== "peinture" },
    { id: "entetes", label: "En-têtes et pieds de page", stores: ["entetes"] },
    { id: "coffre", label: "Coffre", stores: ["coffre"] },
    { id: "registre", label: "Registre", stores: ["registre"] },
    { id: "ca", label: "Chiffre d'affaires", stores: ["ca"] },
    { id: "rappels", label: "Rappels", stores: ["rappels"] }
];
const two = (n) => String(n).padStart(2, "0");
/** Date (AAAA-MM-JJ) d'un enregistrement : sa date métier, sinon sa date de création */
function recordDay(r) {
    if (typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(r.date)) return r.date.slice(0, 10);
    const d = new Date(r.createdAt || 0);
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

// hex = null : couleur d'origine de l'application
const COLORS = [
    { name: "Défaut (logo)", hex: null, show: "#2c6a6e" },
    { name: "Bleu", hex: "#2563eb" },
    { name: "Violet", hex: "#7c3aed" },
    { name: "Rose", hex: "#be185d" },
    { name: "Orange", hex: "#c2410c" },
    { name: "Vert", hex: "#15803d" },
    { name: "Rouge", hex: "#b91c1c" },
    { name: "Ardoise", hex: "#475569" }
];
const CARD_STYLES = [
    { id: "grid", label: "Grille", icon: "fa-th-large" },
    { id: "list", label: "Liste", icon: "fa-list" },
    { id: "compact", label: "Compact", icon: "fa-border-all" },
    { id: "color", label: "Coloré", icon: "fa-fill-drip" },
    { id: "bubble", label: "Bulles", icon: "fa-circle" }
];

export class SettingsModule {
    constructor() {
        $("theme-select").value = localStorage.getItem("theme") || "auto";
        $("theme-select").addEventListener("change", (e) => {
            localStorage.setItem("theme", e.target.value);
            applyTheme();
        });
        this.renderColors();
        this.renderCardStyles();
        // un seul bloc ouvert à la fois : la page reste courte
        const blocks = Array.from(document.querySelectorAll("details[data-acc]"));
        blocks.forEach(d => d.addEventListener("toggle", () => { if (d.open) blocks.forEach(o => { if (o !== d) o.open = false; }); }));
        this.bindTabBar();
        this.bindDocSettings();
        this.bindNotifications();
        this.bindSlider();
        this.bindLock();
        $("export-btn").addEventListener("click", () => this.exportData());
        $("import-btn").addEventListener("click", () => $("import-file").click());
        $("import-file").addEventListener("change", (e) => this.importData(e.target.files[0]));
        this.bindDelete();
    }

    /* ----- couleurs ----- */
    renderColors() {
        const accent = safeColor(localStorage.getItem("accent"));
        const custom = !!accent && !COLORS.some(c => c.hex === accent);
        $("swatches").innerHTML = COLORS.map(c => `
          <button class="swatch ${(accent || null) === c.hex ? "active" : ""}" data-hex="${c.hex || ""}"
                  style="--c:${c.hex || c.show}" title="${c.name}" aria-label="${c.name}"></button>`).join("") +
          `<label class="swatch swatch-custom ${custom ? "active" : ""}" title="Autre couleur">
             <i class="fas fa-eye-dropper"></i><input type="color" id="accent-custom" value="${custom ? accent : "#0f766e"}" />
           </label>`;
        $("swatches").querySelectorAll(".swatch[data-hex]").forEach(b =>
            b.addEventListener("click", () => this.setAccent(b.dataset.hex || null)));
        $("accent-custom").addEventListener("change", (e) => this.setAccent(e.target.value));
    }

    setAccent(hex) {
        if (hex) localStorage.setItem("accent", hex); else localStorage.removeItem("accent");
        applyTheme();
        this.renderColors();
    }

    /* ----- style des cartes ----- */
    renderCardStyles() {
        const current = localStorage.getItem("cardStyle") || "grid";
        $("card-styles").innerHTML = CARD_STYLES.map(s => `
          <button class="choice ${s.id === current ? "active" : ""}" data-style="${s.id}">
            <i class="fas ${s.icon}"></i><span>${s.label}</span>
          </button>`).join("");
        $("card-styles").querySelectorAll(".choice").forEach(b =>
            b.addEventListener("click", () => {
                localStorage.setItem("cardStyle", b.dataset.style);
                applyTheme();
                this.renderCardStyles();
            }));
        $("preview-grid").innerHTML = SERVICES.slice(0, 3).map(s => cardHtml(Object.assign({}, s, { route: "" }))).join("");
        $("preview-grid").querySelectorAll(".card").forEach(c => c.removeAttribute("data-page"));
    }

    /* ----- barre d'onglets ----- */
    bindTabBar() {
        const save = (c) => { setTabConfig(c); this.renderTabBar(); };
        this.renderTabBar = () => {
            const c = getTabConfig();
            $("tab-count").innerHTML = [3, 4, 5].map(n => `<button class="choice ${n === c.count ? "active" : ""}" data-count="${n}"><i class="fas fa-th"></i><span>${n} icônes</span></button>`).join("");
            $("tab-slots").innerHTML = c.items.map((r, i) => `<div class="field"><label>Icône ${i + 1}</label>
              <select class="input" data-slot="${i}">${TAB_CHOICES.map(t => `<option value="${t.route}" ${t.route === r ? "selected" : ""}>${t.label}</option>`).join("")}</select></div>`).join("");
            $("tab-styles").innerHTML = TAB_STYLES.map(s => `<button class="choice ${s.id === c.style ? "active" : ""}" data-style="${s.id}"><i class="fas ${s.icon}"></i><span>${s.label}</span></button>`).join("");
            $("tab-preview").innerHTML = buildTabBar();
        };
        $("tab-count").addEventListener("click", (e) => {
            const b = e.target.closest("[data-count]");
            if (b) { const n = Number(b.dataset.count); save({ count: n, style: getTabConfig().style, items: defaultItems(n) }); }
        });
        $("tab-slots").addEventListener("change", (e) => {
            const sel = e.target.closest("[data-slot]");
            if (!sel) return;
            const c = getTabConfig(), i = Number(sel.dataset.slot), j = c.items.indexOf(sel.value);
            if (j >= 0 && j !== i) c.items[j] = c.items[i];   // même service ailleurs : on échange les deux
            c.items[i] = sel.value;
            save(c);
        });
        $("tab-styles").addEventListener("click", (e) => {
            const b = e.target.closest("[data-style]");
            if (b) { const c = getTabConfig(); c.style = b.dataset.style; save(c); }
        });
        $("tab-reset").addEventListener("click", () => { save({ count: 4, style: "classic", items: defaultItems(4) }); toast("Barre d'onglets rétablie", 2000, "info"); });
        // activer / désactiver la barre d'onglets
        const apply = () => {
            const on = isTabBarEnabled();
            $("tab-enable").checked = on;
            $("tab-options").classList.toggle("hidden", !on);
            const live = document.querySelector("#app > .tab-bar");
            if (live) live.remove();
            if (on && showsTabBar("settings")) $("app").insertAdjacentHTML("beforeend", buildTabBar());
            document.querySelectorAll("#app > .tab-bar .tab-item").forEach(t => t.classList.toggle("active", t.dataset.tab === "settings"));
        };
        $("tab-enable").addEventListener("change", (e) => {
            setTabBarEnabled(e.target.checked);
            apply();
            toast(e.target.checked ? "Barre d'onglets activée" : "Barre d'onglets désactivée", 2000, "info");
        });
        $("tab-enable").checked = isTabBarEnabled();
        $("tab-options").classList.toggle("hidden", !isTabBarEnabled());
        this.renderTabBar();
    }

    /* ----- documents ----- */
    bindDocSettings() {
        const d = getDocSettings();
        $("ds-sigle").value = d.sigle;
        $("ds-tva").value = d.tvaRate;
        $("ds-per").value = d.perPage;
        $("ds-save").addEventListener("click", () => {
            const sigle = $("ds-sigle").value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "") || "CSC";
            const tvaRate = Math.min(100, Math.max(0, parseFloat($("ds-tva").value) || 0));
            const perPage = Math.min(100, Math.max(5, parseInt($("ds-per").value) || 10));
            setDocSettings({ sigle, tvaRate, perPage });
            $("ds-sigle").value = sigle;
            toast("Réglages enregistrés", 2500, "success");
        });
    }

    /* ----- verrouillage ----- */
    async bindLock() {
        const deviceOk = await deviceLockAvailable();
        $("lock-device-row").classList.toggle("hidden", !deviceOk);
        $("lock-info").textContent = deviceOk ? "" : "L'empreinte ou le visage n'est pas disponible ici (appareil compatible et connexion sécurisée requis).";
        $("lock-info").classList.toggle("hidden", deviceOk);
        let pinOpen = false;
        const refresh = () => {
            const c = getLock();
            $("lock-pin-on").checked = !!(c && c.pin) || pinOpen;
            $("lock-pin-box").classList.toggle("hidden", !$("lock-pin-on").checked);
            $("lock-pin-label").textContent = c && c.pin ? "Nouveau code (4 à 6 chiffres)" : "Code (4 à 6 chiffres)";
            $("lock-pin-save").querySelector("span").textContent = c && c.pin ? "Changer le code" : "Enregistrer le code";
            $("lock-device").checked = !!(c && c.cred);
            $("lock-delay-row").classList.toggle("hidden", !c);
            if (c) $("lock-delay").value = String(c.delay);
        };
        // retirer ou modifier une protection demande d'abord de se vérifier
        const verified = () => (getLock() ? showLockScreen({ cancelable: true }) : Promise.resolve(true));
        const fail = (e) => toast(e && e.message && !/NotAllowed|aborted|cancel/i.test(e.message) ? e.message : "Activation annulée ou refusée par le téléphone", 4000, "error");
        const afterChange = () => { if (!getLock()) toast("Verrouillage désactivé", 2500, "info"); refresh(); };

        $("lock-pin-on").addEventListener("change", async () => {
            if ($("lock-pin-on").checked) { pinOpen = true; refresh(); return; }
            pinOpen = false;
            if (getLock() && getLock().pin) {
                if (!(await verified())) { refresh(); return; }
                await applyLock({ pin: null });
                afterChange();
            } else refresh();
        });
        $("lock-pin-save").addEventListener("click", async () => {
            const typed = $("lock-pin").value.trim(), again = $("lock-pin2").value.trim();
            if (!/^\d{4,6}$/.test(typed)) { toast("Le code doit contenir 4 à 6 chiffres", 3000, "warning"); return; }
            if (typed !== again) { toast("Les deux codes sont différents", 3000, "warning"); return; }
            if (!(await verified())) return;
            try {
                await applyLock({ pin: typed, delay: Number($("lock-delay").value) });
                $("lock-pin").value = $("lock-pin2").value = "";
                pinOpen = false;
                toast("Code PIN enregistré", 2500, "success");
            } catch (e) { fail(e); }
            refresh();
        });
        $("lock-device").addEventListener("change", async () => {
            try {
                if ($("lock-device").checked) {
                    await applyLock({ device: true, delay: getLock() ? undefined : Number($("lock-delay").value) });
                    toast("Empreinte activée", 2500, "success");
                } else {
                    if (!(await verified())) { refresh(); return; }
                    await applyLock({ device: false });
                    afterChange();
                }
            } catch (e) { fail(e); }
            refresh();
        });
        $("lock-delay").addEventListener("change", () => setDelay(Number($("lock-delay").value)));
        refresh();
    }

    /* ----- bandeau d'informations de l'accueil ----- */
    bindSlider() {
        const p = getSliderPrefs();
        $("hs-enabled").checked = p.enabled;
        $("hs-position").value = p.position;
        $("hs-max").value = String(p.max);
        $("hs-autoplay").checked = p.autoplay;
        $("hs-types").innerHTML = SLIDE_TYPES.map(t => `<label class="switch-row"><span>${t.label}</span><input type="checkbox" data-type="${t.key}" ${p.types[t.key] ? "checked" : ""} /></label>`).join("");
        const sync = () => $("hs-options").classList.toggle("hidden", !$("hs-enabled").checked);
        const save = () => {
            const types = {};
            document.querySelectorAll("#hs-types input").forEach(i => { types[i.dataset.type] = i.checked; });
            setSliderPrefs({ enabled: $("hs-enabled").checked, position: $("hs-position").value, max: Number($("hs-max").value), autoplay: $("hs-autoplay").checked, types });
            sync();
        };
        ["hs-enabled", "hs-position", "hs-max", "hs-autoplay"].forEach(id => $(id).addEventListener("change", save));
        $("hs-types").addEventListener("change", save);
        sync();
    }

    /* ----- notifications ----- */
    bindNotifications() {
        const prefs = getPrefs();
        ["rappels", "stock", "impayes", "push"].forEach(key => {
            const box = $("np-" + key);
            box.checked = !!prefs[key];
            box.addEventListener("change", async () => {
                if (key === "push" && box.checked) {
                    let ok = false;
                    try { ok = await requestNotifPermission(); } catch (e) { ok = false; }
                    if (!ok) { toast("Autorisation refusée : activez les notifications de KaaJate dans les réglages Android", 4500, "warning"); box.checked = false; return; }
                }
                const next = getPrefs();
                next[key] = box.checked;
                setPrefs(next);
            });
        });
    }

    /* ----- données ----- */
    async exportData() {
        const data = { app: "kaajate", version: 1, exportedAt: new Date().toISOString() };
        for (const s of STORES) data[s] = await dbAll(s);
        await saveBlob(new Blob([JSON.stringify(data)], { type: "application/json" }), `kaajate-sauvegarde-${todayStr()}.json`);
        toast("Sauvegarde exportée", 2500, "success");
    }

    async importData(file) {
        if (!file) return;
        try {
            if (file.size > 20 * 1024 * 1024) throw new Error("Fichier trop volumineux (20 Mo maximum)");
            const data = JSON.parse(await file.text());
            if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Fichier non reconnu");
            if (!data.app && Array.isArray(data.documents) && Array.isArray(data.entetes)) {
                toast(`${await this.importCsc(data)} éléments importés depuis CSC Print`, 3500, "success");
                $("import-file").value = "";
                return;
            }
            if (data.app !== "kaajate") throw new Error("Fichier non reconnu");
            let count = 0;
            for (const s of STORES) {
                for (const rec of Array.isArray(data[s]) ? data[s] : []) {
                    const clean = cleanRecord(rec);   // identifiant valide, sans clés dangereuses
                    if (clean) { await dbPut(s, clean); count++; }
                }
            }
            toast(`${count} éléments importés`, 3000, "success");
        } catch (e) {
            toast("Import impossible : " + e.message, 4000, "error");
        }
        $("import-file").value = "";
    }

    /** Sauvegarde JSON de CSC Print : en-têtes + documents (sans doublons) */
    async importCsc(data) {
        const idMap = {};
        const known = await dbAll("entetes");
        let count = 0;
        for (const e of data.entetes) {
            const same = known.find(k => k.nom.toLowerCase() === String(e.nom).toLowerCase());
            if (same) { idMap[e.id] = same.id; continue; }
            const rec = await dbPut("entetes", {
                nom: e.nom, description: e.description || "", telephone: e.telephone || "", adresse: e.adresse || "",
                parDefaut: !!e.parDefaut, footerMessage: "Merci de votre confiance", footerNote: "", showAuto: true
            });
            idMap[e.id] = rec.id;
            count++;
        }
        const refs = new Set((await dbAll("documents")).map(d => d.reference));
        for (const d of data.documents) {
            if (refs.has(d.reference)) continue;
            const doc = Object.assign({}, d, { enteteId: idMap[d.enteteId] || "" });
            delete doc.id;
            if (!doc.groupe && doc.type === "recu") doc.groupe = doc.isISAGO ? "isago" : "defaut";
            await dbPut("documents", doc);
            count++;
        }
        return count;
    }

    /* ----- suppression par service et par période ----- */
    bindDelete() {
        $("del-services").innerHTML = DEL_SERVICES.map(x => `<label class="switch-row"><span>${x.label}</span><input type="checkbox" data-del="${x.id}" /></label>`).join("");
        const boxes = () => Array.from($("del-services").querySelectorAll("input"));
        $("del-all").addEventListener("change", (e) => { boxes().forEach(b => { b.checked = e.target.checked; }); this.updateDeleteCount(); });
        $("del-services").addEventListener("change", () => {
            $("del-all").checked = boxes().every(b => b.checked);
            this.updateDeleteCount();
        });
        $("del-from").addEventListener("change", () => this.updateDeleteCount());
        $("del-to").addEventListener("change", () => this.updateDeleteCount());
        $("del-btn").addEventListener("click", () => this.deleteData());
    }

    /** Éléments concernés par la sélection : [{ service, ids }] ou un message d'erreur */
    async deleteTargets() {
        const selected = DEL_SERVICES.filter(x => $("del-services").querySelector(`[data-del="${x.id}"]`).checked);
        const from = $("del-from").value, to = $("del-to").value;
        if (!selected.length) return { error: "Sélectionnez au moins un service." };
        if (!from || !to) return { error: "Indiquez la période (du ... au ...)." };
        if (from > to) return { error: "La date de début doit précéder la date de fin." };
        const targets = [];
        for (const service of selected) {
            for (const store of service.stores) {
                const ids = (await dbAll(store))
                    .filter(r => (!service.match || service.match(r)) && recordDay(r) >= from && recordDay(r) <= to)
                    .map(r => r.id);
                targets.push({ service, store, ids });
            }
        }
        return { targets };
    }

    async updateDeleteCount() {
        const r = await this.deleteTargets();
        if (r.error) { $("del-count").textContent = r.error; return; }
        const total = r.targets.reduce((s, t) => s + t.ids.length, 0);
        $("del-count").textContent = total ? `${formatNumber(total)} élément(s) seront supprimés.` : "Aucun élément dans cette période.";
    }

    async deleteData() {
        const r = await this.deleteTargets();
        if (r.error) { toast(r.error, 3000, "error"); return; }
        const total = r.targets.reduce((s, t) => s + t.ids.length, 0);
        if (!total) { toast("Aucun élément dans cette période", 3000, "info"); return; }
        const names = [...new Set(r.targets.filter(t => t.ids.length).map(t => t.service.label))].join(", ");
        confirmation(`Supprimer définitivement ${formatNumber(total)} élément(s) (${names}) du ${$("del-from").value} au ${$("del-to").value} ? La suppression s'applique aussi à votre compte si vous êtes connecté. Les ventes supprimées ne remettent pas le stock.`, async () => {
            for (const t of r.targets) if (t.ids.length) await dbDelete(t.store, t.ids);
            toast(`${formatNumber(total)} élément(s) supprimés`, 3000, "success");
            this.updateDeleteCount();
        });
    }
}
