import { toast, confirmation, escapeHtml, formatMoney, todayStr, parseLocalDate } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { openDetail } from "../utils/detail.js";
import { paged, renderMore } from "../utils/more.js";
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export class CaModule {
    constructor() {
        this.selectedId = null;
        this.chartInstance = null;
        this.onPulled = () => this.renderCA(this.filter());
        this.setupEvents();
        this.renderCA("all");
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() {
        window.removeEventListener("kaajate:pulled", this.onPulled);
        if (this.chartInstance) {
            this.chartInstance.destroy();
            this.chartInstance = null;
        }
    }
    filter() {
        const sel = document.getElementById("ca-filter");
        return (sel ? sel.value : "all");
    }
    async renderCA(filter) {
        const totalEl = document.getElementById("ca-total");
        const listEl = document.getElementById("ca-list");
        if (!totalEl || !listEl)
            return;
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)); // lundi
        const entries = (await dbAll("ca"))
            .filter(e => {
            const d = parseLocalDate(e.date);
            if (filter === "day")
                return d.getTime() === startOfDay.getTime();
            if (filter === "week")
                return d >= startOfWeek && d <= now;
            if (filter === "month")
                return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            return true;
        })
            .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
        totalEl.textContent = formatMoney(entries.reduce((s, e) => s + (Number(e.amount) || 0), 0));
        listEl.innerHTML = entries.length ? "" : `<div class="empty-state">Aucune entrée.</div>`;
        paged(this, entries, filter).forEach(e => {
            const item = document.createElement("div");
            item.className = "ca-item";
            item.dataset.id = e.id;
            item.innerHTML = `
        <div class="ca-label">${escapeHtml(e.label)}</div>
        <div class="ca-meta">
          <span class="ca-date">${escapeHtml(e.date)}</span>
          <span class="ca-amount">${formatMoney(e.amount)}</span>
        </div>`;
            listEl.appendChild(item);
        });
        renderMore(this, listEl, entries.length, () => this.renderCA(filter));
        this.renderChart(entries, filter);
    }
    renderChart(entries, filter) {
        const canvas = document.getElementById("ca-chart");
        const box = canvas ? canvas.parentElement : null;
        // Chart.js vient d'un CDN : s'il n'est pas disponible (hors-ligne), on masque simplement le graphique
        if (!canvas || typeof Chart === "undefined") {
            if (box)
                box.style.display = "none";
            return;
        }
        box.style.display = "";
        const grouped = {};
        entries.forEach(e => {
            const label = filter === "month" || filter === "all" ? e.date.slice(0, 7) : e.date;
            grouped[label] = (grouped[label] || 0) + (Number(e.amount) || 0);
        });
        const labels = Object.keys(grouped).sort();
        Chart.defaults.color = css("--muted");
        Chart.defaults.borderColor = css("--border");
        if (this.chartInstance)
            this.chartInstance.destroy();
        this.chartInstance = new Chart(canvas.getContext("2d"), {
            type: "bar",
            data: {
                labels,
                datasets: [{
                        label: filter === "week" || filter === "day" ? "CA par jour" : "CA mensuel",
                        data: labels.map(l => grouped[l]),
                        backgroundColor: css("--primary"), borderRadius: 6
                    }]
            },
            options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
        });
    }
    setupEvents() {
        document.getElementById("add-ca")?.addEventListener("click", () => { this.selectedId = null; this.openPopup(); });
        document.getElementById("close-ca-popup")?.addEventListener("click", () => this.closePopup());
        document.getElementById("ca-filter")?.addEventListener("change", () => this.renderCA(this.filter()));
        enableSwipe(document.getElementById("ca-list"), {
            item: ".ca-item",
            onTap: (el) => this.showDetail(el.dataset.id),
            onEdit: (el) => this.editEntry(el.dataset.id),
            onDelete: (el) => this.deleteEntry(el.dataset.id)
        });
        document.getElementById("save-ca")?.addEventListener("click", async () => {
            const label = document.getElementById("ca-label").value.trim();
            const amount = parseFloat(document.getElementById("ca-amount").value);
            if (!label || isNaN(amount)) {
                toast("Libellé et montant requis", 3000, "error");
                return;
            }
            const existing = this.selectedId ? await dbGet("ca", this.selectedId) : undefined;
            await dbPut("ca", Object.assign({ date: todayStr() }, existing || {}, { label, amount }));
            toast(existing ? "Entrée modifiée" : "Entrée ajoutée", 3000, "success");
            this.closePopup();
            this.renderCA(this.filter());
        });
    }
    openPopup() {
        document.getElementById("ca-popup")?.classList.remove("hidden");
        document.getElementById("ca-label").value = "";
        document.getElementById("ca-amount").value = "";
    }
    closePopup() {
        document.getElementById("ca-popup")?.classList.add("hidden");
        this.selectedId = null;
    }
    async showDetail(id) {
        const e = await dbGet("ca", id);
        if (!e) return;
        openDetail({
            title: "Entrée du chiffre d'affaires",
            rows: [["Libellé", e.label], ["Montant", formatMoney(e.amount)], ["Date", e.date]],
            onEdit: () => this.editEntry(id), onDelete: () => this.deleteEntry(id)
        });
    }
    async editEntry(id) {
        const entry = await dbGet("ca", id);
        if (!entry)
            return;
        this.openPopup();
        this.selectedId = id;
        document.getElementById("ca-label").value = entry.label;
        document.getElementById("ca-amount").value = String(entry.amount);
    }
    deleteEntry(id) {
        confirmation("Supprimer cette entrée CA ?", async () => {
            await dbDelete("ca", id);
            toast("Entrée supprimée", 3000, "info");
            this.renderCA(this.filter());
        });
    }
}
