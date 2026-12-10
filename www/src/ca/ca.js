// Chiffre d'affaires : entrées automatiques (ventes, paiements d'impayés) et manuelles, avec statistiques
import { toast, confirmation, escapeHtml, formatMoney, formatNumber, todayStr } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { openDetail } from "../utils/detail.js";
import { paged, renderMore } from "../utils/more.js";
import { takePending } from "../utils/pending.js";
import { barChart, hbars } from "./charts.js";

const $ = (id) => document.getElementById(id);
const CATEGORIES = ["Vente", "Service", "Encaissement", "Autre"];
const SOURCES = { manuel: "Saisie manuelle", vente: "Ventes", paiement: "Paiements d'impayés" };
const LABELS = { today: "Aujourd'hui", week: "7 derniers jours", month: "Ce mois", year: "Cette année", all: "Depuis le début", custom: "Période choisie" };
const WEEKDAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

const two = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const parse = (s) => new Date(s + "T00:00:00");
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const frDay = (s) => parse(s).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });

/** Origine d'une entrée (les anciennes entrées sont reconnues à leur libellé) */
export const sourceOf = (e) => e.source || (/^Vente /.test(e.label) ? "vente" : /^Paiement impayé/.test(e.label) ? "paiement" : "manuel");
const categoryOf = (e) => e.category || { vente: "Vente", paiement: "Encaissement", manuel: "Autre" }[sourceOf(e)];

export class CaModule {
    constructor() {
        this.period = "month";
        this.tab = "liste";
        this.filter = "";
        this.editingId = null;
        this.onPulled = () => this.render();
        $("ca-category").innerHTML = CATEGORIES.map(c => `<option>${c}</option>`).join("");
        this.setupEvents();
        this.render();
        window.addEventListener("kaajate:pulled", this.onPulled);
        const p = takePending("ca");
        if (p) dbGet("ca", p.id).then(e => { if (e) this.openForm(e); });
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }

    /** Période choisie : { from, to } (null = tout) */
    range() {
        const today = iso(new Date());
        switch (this.period) {
            case "today": return { from: today, to: today };
            case "week": return { from: addDays(today, -6), to: today };
            case "month": return { from: today.slice(0, 8) + "01", to: today };
            case "year": return { from: today.slice(0, 5) + "01-01", to: today };
            case "custom": return { from: $("ca-from").value || null, to: $("ca-to").value || today };
            default: return null;
        }
    }
    inRange(day, r) { return !r || ((!r.from || day >= r.from) && day <= r.to); }

    async render() {
        if (!$("ca-list")) return;
        const [all, ventes] = await Promise.all([dbAll("ca"), dbAll("ventes")]);
        const r = this.range();
        const entries = all.filter(e => this.inRange(e.date, r)).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
        const total = entries.reduce((s, e) => s + (Number(e.amount) || 0), 0);

        $("ca-periods").querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c.dataset.p === this.period));
        $("ca-custom").classList.toggle("hidden", this.period !== "custom");
        $("ca-label").textContent = `${LABELS[this.period]} · ${entries.length} entrée${entries.length > 1 ? "s" : ""}`;
        $("ca-total").textContent = formatMoney(total);
        $("ca-trend").textContent = this.trend(all, r, total);

        if (this.tab === "liste") this.renderList(entries);
        else this.renderStats(entries, ventes, r, total);
    }

    /** Comparaison avec la période précédente de même durée */
    trend(all, r, total) {
        if (!r || !r.from) return "";
        const len = diffDays(r.from, r.to) + 1;
        const prevTo = addDays(r.from, -1), prevFrom = addDays(r.from, -len);
        const prev = all.filter(e => e.date >= prevFrom && e.date <= prevTo).reduce((s, e) => s + (Number(e.amount) || 0), 0);
        if (!prev) return total ? "Aucune donnée sur la période précédente" : "";
        const pct = Math.round((total - prev) * 100 / prev);
        return `${pct >= 0 ? "+" : "−"}${Math.abs(pct)} % par rapport à la période précédente (${formatNumber(prev)})`;
    }

    /* ---------------- Liste ---------------- */
    renderList(entries) {
        const f = this.filter.toLowerCase();
        const found = entries.filter(e => e.label.toLowerCase().includes(f) || String(e.amount).includes(f));
        const list = $("ca-list");
        list.innerHTML = found.length ? "" : `<div class="empty-state">Aucune entrée sur cette période.</div>`;
        paged(this, found, this.period + "|" + this.filter + "|" + ($("ca-from").value + $("ca-to").value)).forEach(e => {
            const src = sourceOf(e);
            const item = document.createElement("div");
            item.className = "ca-item item";
            item.dataset.id = e.id;
            item.innerHTML = `
              <div class="op-icon"><i class="fas ${src === "vente" ? "fa-cash-register" : src === "paiement" ? "fa-hand-holding-usd" : "fa-pen"}"></i></div>
              <div class="item-main"><div class="item-title">${escapeHtml(e.label)}</div>
                <div class="item-sub">${escapeHtml(e.date)} · <span class="badge">${escapeHtml(categoryOf(e))}</span></div></div>
              <div class="item-right in">+${formatNumber(e.amount)}</div>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.render());
    }

    /* ---------------- Statistiques ---------------- */
    renderStats(entries, ventes, r, total) {
        const days = r && r.from ? diffDays(r.from, r.to) + 1 : (entries.length ? diffDays(entries[entries.length - 1].date, entries[0].date) + 1 : 1);
        const byDay = {};
        entries.forEach(e => { byDay[e.date] = (byDay[e.date] || 0) + e.amount; });
        const best = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];
        const kpi = (icon, label, value, sub = "") => `<div class="kpi"><i class="fas ${icon}"></i><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
        $("ca-kpis").innerHTML =
            kpi("fa-coins", "Chiffre d'affaires", formatNumber(total)) +
            kpi("fa-receipt", "Entrées", String(entries.length), entries.length ? `Panier moyen ${formatNumber(total / entries.length)}` : "") +
            kpi("fa-calendar-day", "Moyenne par jour", formatNumber(total / Math.max(days, 1)), `${days} jour${days > 1 ? "s" : ""}`) +
            kpi("fa-trophy", "Meilleur jour", best ? formatNumber(best[1]) : "—", best ? frDay(best[0]) : "");

        // évolution : par jour, par semaine ou par mois selon la durée
        const from = r && r.from ? r.from : (entries.length ? entries[entries.length - 1].date : iso(new Date())), to = r ? r.to : (entries.length ? entries[0].date : iso(new Date()));
        const span = diffDays(from, to) + 1, gran = span <= 31 ? "jour" : span <= 180 ? "semaine" : "mois";
        const keyOf = (day) => { if (gran === "jour") return day; if (gran === "mois") return day.slice(0, 7); const d = parse(day); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
        const sums = {};
        entries.forEach(e => { const k = keyOf(e.date); sums[k] = (sums[k] || 0) + e.amount; });
        const keys = [];
        for (let d = from; d <= to; d = addDays(d, gran === "jour" ? 1 : 7)) { const k = keyOf(d); if (!keys.includes(k)) keys.push(k); }
        if (gran === "mois") { keys.length = 0; for (let y = +from.slice(0, 4), m = +from.slice(5, 7); y * 12 + m <= +to.slice(0, 4) * 12 + +to.slice(5, 7); m++) { if (m > 12) { m = 1; y++; } keys.push(`${y}-${two(m)}`); } }
        $("ca-chart-title").textContent = `Évolution par ${gran}`;
        $("ca-chart").innerHTML = barChart(keys.map(k => ({ value: sums[k] || 0, label: gran === "mois" ? `${k.slice(5)}/${k.slice(2, 4)}` : frDay(k) })));

        // origine et catégories
        const group = (fn) => { const m = {}; entries.forEach(e => { const k = fn(e); m[k] = (m[k] || 0) + e.amount; }); return Object.entries(m).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value); };
        $("ca-sources").innerHTML = hbars(group(e => SOURCES[sourceOf(e)]), { total });
        $("ca-cats").innerHTML = hbars(group(categoryOf), { total });
        const wd = [0, 0, 0, 0, 0, 0, 0];
        entries.forEach(e => { wd[(parse(e.date).getDay() + 6) % 7] += e.amount; });
        $("ca-weekday").innerHTML = barChart(wd.map((value, i) => ({ value, label: WEEKDAYS[i] })), { height: 150 });

        // meilleurs clients et produits (ventes encaissées sur la période)
        const paid = ventes.filter(v => v.paiement !== "credit" && this.inRange(v.date, r));
        const cl = {}, pr = {};
        paid.forEach(v => {
            if (v.client) cl[v.client] = (cl[v.client] || 0) + v.total;
            v.items.forEach(l => { const p = pr[l.name] || (pr[l.name] = { value: 0, qty: 0 }); p.value += l.qty * l.price; p.qty += l.qty; });
        });
        $("ca-clients").innerHTML = hbars(Object.entries(cl).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 5));
        $("ca-produits").innerHTML = hbars(Object.entries(pr).map(([label, p]) => ({ label, value: p.value, note: `× ${p.qty}` })).sort((a, b) => b.value - a.value).slice(0, 5));
    }

    /* ---------------- Entrées ---------------- */
    setupEvents() {
        $("ca-periods").addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) { this.period = b.dataset.p; this.render(); } });
        $("ca-from").addEventListener("change", () => this.render());
        $("ca-to").addEventListener("change", () => this.render());
        $("ca-tabs").addEventListener("click", (e) => {
            const b = e.target.closest("[data-tab]");
            if (!b) return;
            this.tab = b.dataset.tab;
            $("ca-tabs").querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === b));
            $("ca-liste").classList.toggle("hidden", this.tab !== "liste");
            $("ca-stats").classList.toggle("hidden", this.tab !== "stats");
            this.render();
        });
        $("ca-search").addEventListener("input", (e) => { this.filter = e.target.value; this.render(); });
        enableSwipe($("ca-list"), {
            item: ".item",
            onTap: (el) => this.showDetail(el.dataset.id),
            onEdit: (el) => this.edit(el.dataset.id),
            onDelete: (el) => this.remove(el.dataset.id)
        });
        $("add-ca").addEventListener("click", () => this.openForm(null));
        $("close-ca-popup").addEventListener("click", () => $("ca-popup").classList.add("hidden"));
        $("save-ca").addEventListener("click", () => this.save());
    }

    async guardManual(id, action) {
        const e = await dbGet("ca", id);
        if (!e) return null;
        const src = sourceOf(e);
        if (src !== "manuel") {
            toast(src === "vente" ? `Cette entrée vient d'une vente : pour ${action}, annulez la vente (service Opérations).` : `Cette entrée vient d'un paiement d'impayé : pour ${action}, annulez le paiement dans Impayés.`, 4500, "info");
            return null;
        }
        return e;
    }
    async edit(id) { const e = await this.guardManual(id, "la modifier"); if (e) this.openForm(e); }
    async remove(id) {
        if (!(await this.guardManual(id, "la supprimer"))) return;
        confirmation("Supprimer cette entrée ?", async () => { await dbDelete("ca", id); toast("Entrée supprimée", 2500, "info"); this.render(); });
    }

    async showDetail(id) {
        const e = await dbGet("ca", id);
        if (!e) return;
        const manual = sourceOf(e) === "manuel";
        openDetail({
            title: "Entrée du chiffre d'affaires",
            rows: [["Libellé", e.label], ["Montant", formatMoney(e.amount)], ["Date", e.date], ["Catégorie", categoryOf(e)], ["Origine", SOURCES[sourceOf(e)]]],
            onEdit: manual ? () => this.openForm(e) : undefined, onDelete: manual ? () => this.remove(id) : undefined
        });
    }

    openForm(entry) {
        this.editingId = entry ? entry.id : null;
        $("ca-form-title").textContent = entry ? "Modifier l'entrée" : "Nouvelle entrée";
        $("ca-label-input").value = entry ? entry.label : "";
        $("ca-amount").value = entry ? entry.amount : "";
        $("ca-date").value = entry ? entry.date : todayStr();
        $("ca-category").value = entry ? categoryOf(entry) : "Vente";
        $("ca-popup").classList.remove("hidden");
    }

    async save() {
        const label = $("ca-label-input").value.trim();
        const amount = Math.round(parseFloat($("ca-amount").value));
        if (!label || isNaN(amount) || amount <= 0) { toast("Libellé et montant (supérieur à 0) requis", 3000, "error"); return; }
        const existing = this.editingId ? await dbGet("ca", this.editingId) : null;
        await dbPut("ca", Object.assign({}, existing || {}, { label, amount, date: $("ca-date").value || todayStr(), category: $("ca-category").value, source: "manuel" }));
        $("ca-popup").classList.add("hidden");
        toast(existing ? "Entrée modifiée" : "Entrée ajoutée", 2500, "success");
        this.render();
    }
}
