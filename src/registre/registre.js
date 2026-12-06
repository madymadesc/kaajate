import { toast, confirmation, escapeHtml, formatMoney, todayStr } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { openDetail } from "../utils/detail.js";
import { paged, renderMore } from "../utils/more.js";

const $ = (id) => document.getElementById(id);

export class RegistreModule {
    constructor() {
        this.dateFilter = "";
        this.editingId = null;
        this.onPulled = () => this.renderList();
        this.setupEvents();
        this.renderList();
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }

    async renderList() {
        const listEl = $("registre-list");
        if (!listEl) return;
        const all = (await dbAll("registre")).sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt);
        $("registre-total").textContent = all.length;
        const entries = this.dateFilter ? all.filter(e => e.date === this.dateFilter) : all;
        listEl.innerHTML = entries.length ? "" : `<div class="empty-state">${this.dateFilter ? "Aucune entrée à cette date." : "Aucune entrée pour le moment."}</div>`;
        paged(this, entries, this.dateFilter).forEach(e => {
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.id = e.id;
            item.innerHTML = `
              <div class="item-main">
                <div class="item-title">${escapeHtml(e.designation)}</div>
                <div class="item-sub">${escapeHtml(e.date || "Sans date")}</div>
              </div>
              <div class="item-right">${formatMoney(e.montant)}</div>`;
            listEl.appendChild(item);
        });
        renderMore(this, listEl, entries.length, () => this.renderList());
    }

    setupEvents() {
        enableSwipe($("registre-list"), {
            item: ".item",
            onTap: (el) => this.showDetail(el.dataset.id),
            onEdit: (el) => this.openForm(el.dataset.id),
            onDelete: (el) => this.remove(el.dataset.id)
        });
        $("btn-open-add-popup").addEventListener("click", () => this.openForm(null));
        $("btn-close-add-popup").addEventListener("click", () => $("add-popup").classList.add("hidden"));
        $("btn-save-entry").addEventListener("click", () => this.save());
        $("btn-search-date").addEventListener("click", () => {
            this.dateFilter = $("search-date").value;
            this.renderList();
        });
    }

    async showDetail(id) {
        const e = await dbGet("registre", id);
        if (!e) return;
        openDetail({
            title: "Entrée du registre",
            rows: [["Désignation", e.designation], ["Montant", formatMoney(e.montant)], ["Date", e.date || "Sans date"]],
            onEdit: () => this.openForm(id), onDelete: () => this.remove(id)
        });
    }

    async openForm(id) {
        this.editingId = id;
        const e = id ? await dbGet("registre", id) : null;
        $("registre-form-title").textContent = e ? "Modifier l'entrée" : "Nouvelle entrée";
        $("popup-date").value = e ? e.date || "" : todayStr();
        $("popup-designation").value = e ? e.designation : "";
        $("popup-montant").value = e ? e.montant : "";
        $("add-popup").classList.remove("hidden");
    }

    async save() {
        const designation = $("popup-designation").value.trim();
        const montant = parseFloat($("popup-montant").value);
        if (!designation || isNaN(montant)) { toast("Désignation et montant requis", 3000, "error"); return; }
        const existing = this.editingId ? await dbGet("registre", this.editingId) : null;
        await dbPut("registre", Object.assign({}, existing || {}, { date: $("popup-date").value || undefined, designation, montant }));
        $("add-popup").classList.add("hidden");
        toast(existing ? "Entrée modifiée" : "Entrée ajoutée", 2500, "success");
        this.renderList();
    }

    remove(id) {
        confirmation("Supprimer cette entrée ?", async () => {
            await dbDelete("registre", id);
            toast("Entrée supprimée", 2500, "info");
            this.renderList();
        });
    }
}
