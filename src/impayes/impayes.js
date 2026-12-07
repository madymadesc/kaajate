import { toast, confirmation, escapeHtml, formatMoney, formatNumber, todayStr } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet, uid } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { askText } from "../utils/detail.js";
import { paged, renderMore } from "../utils/more.js";
import { paidOf, remainingOf } from "./dettes.js";
import { takePending } from "../utils/pending.js";

const $ = (id) => document.getElementById(id);
const pct = (paid, total) => (total > 0 ? Math.min(100, Math.round(paid * 100 / total)) : 0);
const bar = (paid, total) => `<div class="progress"><span style="width:${pct(paid, total)}%"></span></div>`;

export class ImpayesModule {
    constructor() {
        this.selected = null;     // client affiché en détail
        this.filter = "cours";    // cours | soldes | tous
        this.search = "";
        this.editingLineId = null;
        this.payTarget = null;    // { client } ou { lineId }
        this.openLineId = null;
        this.onPulled = () => this.refresh();
        this.setupEvents();
        this.refresh();
        window.addEventListener("kaajate:pulled", this.onPulled);
        const p = takePending("impayes");
        if (p) dbGet("impayes", p.id).then(async (l) => {
            if (!l) return;
            this.selected = l.client;
            await this.refresh();
            if (p.mode === "line") this.openLine(l.id); else this.openForm(l);
        });
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }

    /** Retour (flèche ou bouton) : quitte d'abord le détail d'un client */
    onBack() {
        if (!this.selected) return false;
        this.selected = null;
        this.refresh();
        return true;
    }

    /** Regroupe les dettes par client (insensible à la casse) */
    async groups() {
        const map = {};
        (await dbAll("impayes")).forEach(l => {
            const key = l.client.trim().toLowerCase();
            const g = map[key] || (map[key] = { name: l.client.trim(), lines: [], total: 0, paid: 0, remaining: 0 });
            g.lines.push(l);
            g.total += Number(l.amount) || 0;
            g.paid += paidOf(l);
            g.remaining += remainingOf(l);
        });
        return Object.keys(map).map(k => map[k]).sort((a, b) => b.remaining - a.remaining || a.name.localeCompare(b.name));
    }

    async refresh() {
        const groups = await this.groups();
        $("imp-main").classList.toggle("hidden", !!this.selected);
        $("imp-detail").classList.toggle("hidden", !this.selected);
        if (this.selected) {
            const g = groups.find(x => x.name.toLowerCase() === this.selected.toLowerCase());
            if (!g) { this.selected = null; this.refresh(); return; }
            this.renderDetail(g);
        } else {
            this.renderMain(groups);
        }
        if (this.openLineId && !$("imp-line").classList.contains("hidden")) this.renderLinePopup();
    }

    /* ---------------- Liste des clients ---------------- */
    renderMain(groups) {
        const remaining = groups.reduce((s, g) => s + g.remaining, 0);
        const paid = groups.reduce((s, g) => s + g.paid, 0);
        const pending = groups.filter(g => g.remaining > 0).length;
        $("imp-remaining").textContent = formatMoney(remaining);
        $("imp-paid").textContent = `Déjà encaissé : ${formatMoney(paid)}`;
        $("imp-label").textContent = `Reste à recevoir · ${pending} client${pending > 1 ? "s" : ""}`;
        $("imp-filters").querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c.dataset.f === this.filter));

        const f = this.search.toLowerCase();
        const found = groups.filter(g => g.name.toLowerCase().includes(f) &&
            (this.filter === "tous" || (this.filter === "cours" ? g.remaining > 0 : g.remaining === 0)));
        const list = $("imp-list");
        list.innerHTML = found.length ? "" : `<div class="empty-state">${this.filter === "soldes" ? "Aucune dette soldée." : this.filter === "cours" ? "Aucun impayé en cours." : "Aucun impayé."}</div>`;
        paged(this, found, this.filter + "|" + this.search).forEach(g => {
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.client = g.name;
            item.innerHTML = `
              <div class="item-main">
                <div class="item-title">${escapeHtml(g.name)}</div>
                <div class="item-sub">Dû ${formatNumber(g.total)} · Payé ${formatNumber(g.paid)}</div>
                ${bar(g.paid, g.total)}
              </div>
              ${g.remaining > 0 ? `<div class="item-right out">${formatNumber(g.remaining)}</div>` : `<span class="badge">Soldé</span>`}`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.refresh());
    }

    /* ---------------- Détail d'un client ---------------- */
    renderDetail(g) {
        $("imp-client-name").textContent = g.name;
        $("imp-hero-remaining").textContent = formatMoney(g.remaining);
        $("imp-hero-bar").style.width = pct(g.paid, g.total) + "%";
        $("imp-hero-sub").textContent = g.remaining > 0
            ? `Payé ${formatMoney(g.paid)} sur ${formatMoney(g.total)} (${pct(g.paid, g.total)} %)`
            : `Tout est payé (${formatMoney(g.total)})`;
        $("imp-pay-client").classList.toggle("hidden", g.remaining === 0);
        const list = $("imp-lines");
        list.innerHTML = "";
        g.lines.sort((a, b) => (b.date || "").localeCompare(a.date || "") || b.createdAt - a.createdAt).forEach(l => {
            const rest = remainingOf(l);
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.id = l.id;
            item.innerHTML = `
              <div class="item-main">
                <div class="item-title">${formatMoney(l.amount)}</div>
                <div class="item-sub">${escapeHtml(l.date || "Sans date")}${l.reason ? " · " + escapeHtml(l.reason) : ""}</div>
                ${bar(paidOf(l), l.amount)}
              </div>
              ${rest > 0 ? `<div class="item-right out">${formatNumber(rest)}</div>` : `<span class="badge">Soldé</span>`}`;
            list.appendChild(item);
        });
    }

    /* ---------------- Fenêtre d'une dette ---------------- */
    async renderLinePopup() {
        const l = await dbGet("impayes", this.openLineId);
        if (!l || l.deleted) { $("imp-line").classList.add("hidden"); return; }
        const rest = remainingOf(l), paid = paidOf(l);
        const pays = (l.payments || []).slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
        $("imp-line-body").innerHTML = `
          <h3>${escapeHtml(l.client)}</h3>
          <div class="detail-rows">
            <div class="detail-row"><span>Montant dû</span><b>${formatMoney(l.amount)}</b></div>
            <div class="detail-row"><span>Déjà payé</span><b>${formatMoney(paid)}</b></div>
            <div class="detail-row"><span>Reste à payer</span><b class="${rest ? "out-text" : ""}">${formatMoney(rest)}</b></div>
            <div class="detail-row"><span>Date</span><b>${escapeHtml(l.date || "—")}</b></div>
            ${l.reason ? `<div class="detail-row"><span>Motif</span><b>${escapeHtml(l.reason)}</b></div>` : ""}
          </div>
          ${bar(paid, l.amount)}
          <h2 class="section-title">Paiements reçus</h2>
          ${pays.length ? pays.map(p => `
            <div class="pay-row">
              <div class="item-main"><b>${formatMoney(p.amount)}</b><span class="item-sub">${escapeHtml(p.date || "")}${p.note ? " · " + escapeHtml(p.note) : ""}</span></div>
              <i class="fas fa-trash-alt" data-delpay="${p.id}" title="Annuler ce paiement"></i>
            </div>`).join("") : `<div class="item-sub">Aucun paiement pour le moment.</div>`}
          <div class="popup-actions">
            ${rest > 0 ? `<button class="button" data-act="pay"><i class="fas fa-hand-holding-usd"></i> Encaisser</button>` : ""}
            <button class="button-outline" data-act="edit"><i class="fas fa-edit"></i> Modifier</button>
            <button class="button-danger" data-act="del"><i class="fas fa-trash-alt"></i> Supprimer</button>
          </div>`;
    }

    openLine(id) { this.openLineId = id; this.renderLinePopup().then(() => $("imp-line").classList.remove("hidden")); }

    /* ---------------- Paiements ---------------- */
    async openPay(target) {
        this.payTarget = target;
        let remaining = 0, label = "";
        if (target.lineId) {
            const l = await dbGet("impayes", target.lineId);
            remaining = remainingOf(l);
            label = `Paiement : ${l.client}`;
        } else {
            const g = (await this.groups()).find(x => x.name.toLowerCase() === target.client.toLowerCase());
            remaining = g ? g.remaining : 0;
            label = `Paiement : ${target.client}`;
        }
        if (remaining <= 0) { toast("Cette dette est déjà soldée", 2500, "info"); return; }
        this.payRemaining = remaining;
        $("imp-pay-title").textContent = label;
        $("imp-pay-remaining").textContent = formatMoney(remaining);
        $("imp-pay-amount").value = remaining;
        $("imp-pay-date").value = todayStr();
        $("imp-pay-note").value = "";
        $("imp-pay-ca").checked = localStorage.getItem("impCa") !== "0";
        this.updatePayInfo();
        $("imp-pay").classList.remove("hidden");
    }

    updatePayInfo() {
        const a = parseFloat($("imp-pay-amount").value) || 0;
        $("imp-pay-after").textContent = a <= 0 ? "" : a > this.payRemaining
            ? "Le montant dépasse le reste à payer."
            : a === this.payRemaining ? "Ce paiement soldera la dette." : `Il restera ${formatMoney(this.payRemaining - a)} à payer.`;
    }

    async savePay() {
        const amount = Math.round(parseFloat($("imp-pay-amount").value));
        if (isNaN(amount) || amount <= 0) { toast("Indiquez le montant reçu", 3000, "error"); return; }
        if (amount > this.payRemaining) { toast(`Le montant dépasse le reste à payer (${formatMoney(this.payRemaining)})`, 3500, "error"); return; }
        const date = $("imp-pay-date").value || todayStr(), note = $("imp-pay-note").value.trim();
        const toCa = $("imp-pay-ca").checked;
        localStorage.setItem("impCa", toCa ? "1" : "0");

        // Le paiement d'un client est réparti sur ses plus anciennes dettes d'abord
        let lines;
        if (this.payTarget.lineId) lines = [await dbGet("impayes", this.payTarget.lineId)];
        else lines = (await dbAll("impayes")).filter(l => l.client.trim().toLowerCase() === this.payTarget.client.toLowerCase() && remainingOf(l) > 0)
            .sort((a, b) => (a.date || "").localeCompare(b.date || "") || a.createdAt - b.createdAt);
        let left = amount;
        for (const line of lines) {
            if (left <= 0) break;
            const part = Math.min(left, remainingOf(line));
            if (part <= 0) continue;
            const payment = { id: uid(), amount: part, date, note, at: Date.now() };
            if (toCa) payment.caId = (await dbPut("ca", { label: `Paiement impayé : ${line.client}`, amount: part, date, category: "Encaissement", source: "paiement" })).id;
            await dbPut("impayes", Object.assign({}, line, { payments: (line.payments || []).concat(payment) }));
            left -= part;
        }
        $("imp-pay").classList.add("hidden");
        toast(amount === this.payRemaining ? "Dette soldée" : `Paiement de ${formatMoney(amount)} enregistré`, 3000, "success");
        this.refresh();
    }

    removePayment(lineId, payId) {
        confirmation("Annuler ce paiement ? Le montant sera remis dans la dette.", async () => {
            const l = await dbGet("impayes", lineId);
            const p = (l.payments || []).find(x => x.id === payId);
            if (!p) return;
            if (p.caId) await dbDelete("ca", p.caId);
            await dbPut("impayes", Object.assign({}, l, { payments: l.payments.filter(x => x.id !== payId) }));
            toast("Paiement annulé", 2500, "info");
            this.refresh();
        });
    }

    /* ---------------- Dettes : création, modification, suppression ---------------- */
    async openForm(line, client = "") {
        this.editingLineId = line ? line.id : null;
        $("imp-form-title").textContent = line ? "Modifier la dette" : "Nouvel impayé";
        $("imp-client").value = line ? line.client : client;
        $("imp-amount").value = line ? line.amount : "";
        $("imp-date").value = line ? line.date || "" : todayStr();
        $("imp-reason").value = line ? line.reason || "" : "";
        $("imp-clients").innerHTML = (await this.groups()).map(g => `<option value="${escapeHtml(g.name)}"></option>`).join("");
        $("imp-form").classList.remove("hidden");
    }

    async saveForm() {
        const client = $("imp-client").value.trim();
        const amount = Math.round(parseFloat($("imp-amount").value));
        if (!client || isNaN(amount) || amount <= 0) { toast("Nom du client et montant (supérieur à 0) requis", 3000, "error"); return; }
        const existing = this.editingLineId ? await dbGet("impayes", this.editingLineId) : null;
        if (existing && amount < paidOf(existing)) { toast(`Le montant ne peut pas être inférieur aux paiements déjà reçus (${formatMoney(paidOf(existing))})`, 4000, "error"); return; }
        const known = (await this.groups()).find(g => g.name.toLowerCase() === client.toLowerCase());
        await dbPut("impayes", Object.assign({ payments: [] }, existing || {}, {
            client: known ? known.name : client, amount, date: $("imp-date").value, reason: $("imp-reason").value.trim()
        }));
        $("imp-form").classList.add("hidden");
        toast(existing ? "Dette modifiée" : "Dette enregistrée", 2500, "success");
        if (this.selected) this.selected = known ? known.name : client;
        this.refresh();
    }

    deleteLine(id) {
        confirmation("Supprimer cette dette et ses paiements ?", async () => {
            await dbDelete("impayes", id);
            $("imp-line").classList.add("hidden");
            toast("Dette supprimée", 2500, "info");
            this.refresh();
        });
    }

    deleteClient(client) {
        confirmation(`Supprimer toutes les dettes de ${client} ?`, async () => {
            const ids = (await dbAll("impayes")).filter(l => l.client.trim().toLowerCase() === client.toLowerCase()).map(l => l.id);
            await dbDelete("impayes", ids);
            toast("Client supprimé", 2500, "info");
            this.refresh();
        });
    }

    renameClient(client) {
        askText({
            title: "Renommer le client", label: "Nom du client", value: client,
            onOk: async (name) => {
                for (const l of (await dbAll("impayes")).filter(x => x.client.trim().toLowerCase() === client.toLowerCase())) {
                    await dbPut("impayes", Object.assign({}, l, { client: name }));
                }
                toast("Client renommé", 2500, "success");
                this.refresh();
            }
        });
    }

    /* ---------------- Événements ---------------- */
    setupEvents() {
        enableSwipe($("imp-list"), {
            item: ".item",
            onTap: (el) => { this.selected = el.dataset.client; this.refresh(); },
            onEdit: (el) => this.renameClient(el.dataset.client),
            onDelete: (el) => this.deleteClient(el.dataset.client)
        });
        enableSwipe($("imp-lines"), {
            item: ".item",
            onTap: (el) => this.openLine(el.dataset.id),
            onEdit: async (el) => this.openForm(await dbGet("impayes", el.dataset.id)),
            onDelete: (el) => this.deleteLine(el.dataset.id)
        });
        $("imp-filters").addEventListener("click", (e) => {
            const b = e.target.closest("[data-f]");
            if (b) { this.filter = b.dataset.f; this.refresh(); }
        });
        $("imp-search").addEventListener("input", (e) => { this.search = e.target.value; this.refresh(); });
        $("imp-add").addEventListener("click", () => this.openForm(null));
        $("imp-back").addEventListener("click", () => this.onBack());
        $("imp-add-line").addEventListener("click", () => this.openForm(null, this.selected || ""));
        $("imp-pay-client").addEventListener("click", () => this.openPay({ client: this.selected }));
        $("imp-form-close").addEventListener("click", () => $("imp-form").classList.add("hidden"));
        $("imp-form-save").addEventListener("click", () => this.saveForm());
        $("imp-pay-close").addEventListener("click", () => $("imp-pay").classList.add("hidden"));
        $("imp-pay-amount").addEventListener("input", () => this.updatePayInfo());
        $("imp-pay-save").addEventListener("click", () => this.savePay());
        $("imp-line-close").addEventListener("click", () => $("imp-line").classList.add("hidden"));
        $("imp-line-body").addEventListener("click", async (e) => {
            const del = e.target.closest("[data-delpay]");
            if (del) { this.removePayment(this.openLineId, del.dataset.delpay); return; }
            const act = e.target.closest("[data-act]");
            if (!act) return;
            const id = this.openLineId;
            if (act.dataset.act === "pay") { $("imp-line").classList.add("hidden"); this.openPay({ lineId: id }); }
            else if (act.dataset.act === "edit") { $("imp-line").classList.add("hidden"); this.openForm(await dbGet("impayes", id)); }
            else if (act.dataset.act === "del") this.deleteLine(id);
        });
    }
}
