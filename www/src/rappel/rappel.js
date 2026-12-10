import { toast, confirmation, escapeHtml, parseLocalDate } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { openDetail } from "../utils/detail.js";
import { paged, renderMore } from "../utils/more.js";

const $ = (id) => document.getElementById(id);

function formatCountdown(targetDate) {
    const diffMs = parseLocalDate(targetDate).getTime() - Date.now();
    if (diffMs <= 0) return "Expiré";
    const min = Math.floor(diffMs / 60000);
    const h = Math.floor(min / 60);
    const d = Math.floor(h / 24);
    if (d < 1) return h >= 1 ? `dans ${h} h` : `dans ${min} min`;
    if (d < 30) return `dans ${d} jour${d > 1 ? "s" : ""}`;
    if (d < 60) return `dans ${Math.floor(d / 7)} semaines`;
    return `dans ${Math.floor(d / 30)} mois`;
}

export class RappelModule {
    constructor() {
        this.editingId = null;
        this.filter = "";
        this.onPulled = () => this.renderList();
        this.setupEvents();
        this.renderList();
        this.timer = setInterval(() => this.refreshCountdowns(), 30000);
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() {
        clearInterval(this.timer);
        window.removeEventListener("kaajate:pulled", this.onPulled);
    }

    async renderList() {
        const list = $("rappel-list");
        if (!list) return;
        const all = (await dbAll("rappels")).sort((a, b) => parseLocalDate(a.date) - parseLocalDate(b.date));
        const late = all.filter(r => parseLocalDate(r.date) <= Date.now()).length;
        $("rappel-count").textContent = all.length;
        $("rappel-label").textContent = late ? `Rappels · ${late} en retard` : "Rappels";
        const f = this.filter.toLowerCase();
        const found = all.filter(r => r.text.toLowerCase().includes(f));
        const shown = paged(this, found, this.filter);
        list.innerHTML = shown.length ? "" : `<div class="empty-state">Aucun rappel.</div>`;
        shown.forEach(r => {
            const diff = parseLocalDate(r.date).getTime() - Date.now();
            const item = document.createElement("div");
            item.className = "item" + (diff > 0 && diff < 86400000 ? " urgent" : "") + (diff <= 0 ? " late" : "");
            item.dataset.id = r.id;
            item.innerHTML = `
              <div class="item-main">
                <div class="item-title">${escapeHtml(r.text)}</div>
                <div class="item-sub"><i class="far fa-calendar"></i> ${escapeHtml(r.date.replace("T", " "))}</div>
              </div>
              <span class="countdown" data-date="${escapeHtml(r.date)}">${formatCountdown(r.date)}</span>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.renderList());
    }

    refreshCountdowns() {
        document.querySelectorAll(".countdown").forEach(c => { c.textContent = formatCountdown(c.getAttribute("data-date")); });
    }

    setupEvents() {
        enableSwipe($("rappel-list"), {
            item: ".item",
            onTap: (el) => this.showDetail(el.dataset.id),
            onEdit: (el) => this.openForm(el.dataset.id),
            onDelete: (el) => this.remove(el.dataset.id)
        });
        $("rappel-search").addEventListener("input", (e) => { this.filter = e.target.value; this.renderList(); });
        $("add-rappel").addEventListener("click", () => this.openForm(null));
        $("close-popup").addEventListener("click", () => $("rappel-popup").classList.add("hidden"));
        $("save-rappel").addEventListener("click", () => this.save());
    }

    async showDetail(id) {
        const r = await dbGet("rappels", id);
        if (!r) return;
        openDetail({
            title: "Rappel",
            rows: [["Contenu", r.text], ["Date et heure", r.date.replace("T", " ")], ["Échéance", formatCountdown(r.date)]],
            onEdit: () => this.openForm(id), onDelete: () => this.remove(id)
        });
    }

    async openForm(id) {
        this.editingId = id;
        const r = id ? await dbGet("rappels", id) : null;
        $("rappel-form-title").textContent = r ? "Modifier le rappel" : "Nouveau rappel";
        $("rappel-text").value = r ? r.text : "";
        $("rappel-date").value = r ? (r.date.length === 10 ? r.date + "T09:00" : r.date) : "";
        $("rappel-popup").classList.remove("hidden");
    }

    async save() {
        const text = $("rappel-text").value.trim();
        const date = $("rappel-date").value;
        if (!text || !date) { toast("Contenu et date requis", 3000, "error"); return; }
        const existing = this.editingId ? await dbGet("rappels", this.editingId) : null;
        if (!existing && new Date(date).getTime() <= Date.now()) { toast("La date doit être dans le futur", 3000, "error"); return; }
        await dbPut("rappels", Object.assign({}, existing || {}, { text, date }));
        $("rappel-popup").classList.add("hidden");
        toast(existing ? "Rappel modifié" : "Rappel ajouté", 2500, "success");
        this.renderList();
    }

    remove(id) {
        confirmation("Supprimer ce rappel ?", async () => {
            await dbDelete("rappels", id);
            toast("Rappel supprimé", 2500, "info");
            this.renderList();
        });
    }
}
