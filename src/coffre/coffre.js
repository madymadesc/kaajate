import { toast, confirmation, escapeHtml, formatNumber, todayStr, hashText } from "../utils/utils.js";
import { makePinRecord, verifyPin, lockoutLeft, lockoutFail, lockoutReset, fmtWait } from "../utils/security.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { takePending } from "../utils/pending.js";
import { openDetail } from "../utils/detail.js";
import { paged, renderMore } from "../utils/more.js";

const $ = (id) => document.getElementById(id);
const PIN_KEY = "coffrePin", FAIL_KEY = "coffreFails";
/** Code enregistré : ancienne chaîne simple, ou nouvel enregistrement salé (JSON) */
const readPin = () => { const v = localStorage.getItem(PIN_KEY); if (!v) return null; return v.startsWith("{") ? JSON.parse(v) : v; };

export class CoffreModule {
    constructor() {
        this.kind = "entree";
        this.filter = "";
        this.unlocked = !localStorage.getItem(PIN_KEY);
        this.onPulled = () => this.renderList();
        this.setupEvents();
        this.refreshLock();
        window.addEventListener("kaajate:pulled", this.onPulled);
        const p = takePending("coffre");
        if (p && this.unlocked) this.openForm(null, p.id);
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); } // le coffre se reverrouille en quittant la page

    refreshLock() {
        $("cf-lock").classList.toggle("hidden", this.unlocked);
        $("cf-main").classList.toggle("hidden", !this.unlocked);
        if (this.unlocked) this.renderList();
    }

    async renderList() {
        const list = $("cf-list");
        if (!list || !this.unlocked) return;
        const all = (await dbAll("coffre")).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
        const ins = all.filter(m => m.kind === "entree").reduce((s, m) => s + m.amount, 0);
        const outs = all.filter(m => m.kind === "sortie").reduce((s, m) => s + m.amount, 0);
        $("cf-balance").textContent = formatNumber(ins - outs) + " FCFA";
        $("cf-in-total").textContent = formatNumber(ins);
        $("cf-out-total").textContent = formatNumber(outs);

        const f = this.filter.toLowerCase();
        const found = all.filter(m => m.label.toLowerCase().includes(f));
        const shown = paged(this, found, this.filter);
        list.innerHTML = shown.length ? "" : `<div class="empty-state">Aucun mouvement.</div>`;
        shown.forEach(m => {
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.id = m.id;
            item.innerHTML = `
              <div class="move-icon ${m.kind}"><i class="fas fa-arrow-${m.kind === "entree" ? "down" : "up"}"></i></div>
              <div class="item-main"><div class="item-title">${escapeHtml(m.label)}</div>
                <div class="item-sub">${new Date(m.date + "T00:00:00").toLocaleDateString("fr-FR")}</div></div>
              <div class="item-right ${m.kind}">${m.kind === "entree" ? "+" : "−"}${formatNumber(m.amount)}</div>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.renderList());
    }

    setupEvents() {
        $("cf-unlock").addEventListener("click", () => this.unlock());
        $("cf-code").addEventListener("keydown", (e) => { if (e.key === "Enter") this.unlock(); });
        $("cf-in").addEventListener("click", () => this.openForm("entree"));
        $("cf-out").addEventListener("click", () => this.openForm("sortie"));
        $("cf-close").addEventListener("click", () => $("cf-form").classList.add("hidden"));
        $("cf-save").addEventListener("click", () => this.save());
        $("cf-search").addEventListener("input", (e) => { this.filter = e.target.value; this.renderList(); });
        enableSwipe($("cf-list"), {
            item: ".item",
            onTap: (el) => this.showDetail(el.dataset.id),
            onEdit: (el) => this.openForm(null, el.dataset.id),
            onDelete: (el) => this.remove(el.dataset.id)
        });
        $("cf-pin-btn").addEventListener("click", () => {
            $("cf-new-pin").value = "";
            $("cf-pin-remove").classList.toggle("hidden", !localStorage.getItem(PIN_KEY));
            $("cf-pin").classList.remove("hidden");
        });
        $("cf-pin-close").addEventListener("click", () => $("cf-pin").classList.add("hidden"));
        $("cf-pin-save").addEventListener("click", async () => {
            const pin = $("cf-new-pin").value.trim();
            if (!/^\d{4,6}$/.test(pin)) { toast("Le code doit contenir 4 à 6 chiffres", 3000, "error"); return; }
            localStorage.setItem(PIN_KEY, JSON.stringify(await makePinRecord(pin)));
            lockoutReset(FAIL_KEY);
            $("cf-pin").classList.add("hidden");
            toast("Code enregistré", 2500, "success");
        });
        $("cf-pin-remove").addEventListener("click", () => {
            localStorage.removeItem(PIN_KEY);
            $("cf-pin").classList.add("hidden");
            toast("Code retiré", 2500, "info");
        });
    }

    async unlock() {
        if (this.checking) return;
        const wait = lockoutLeft(FAIL_KEY);
        if (wait > 0) { toast(`Trop d'essais. Attendez ${fmtWait(wait)}`, 3500, "error"); $("cf-code").value = ""; return; }
        this.checking = true;
        const typed = $("cf-code").value.trim();
        $("cf-code").value = "";
        let ok = false;
        try { ok = await verifyPin(typed, readPin(), hashText); } catch (e) { toast(e.message, 3500, "error"); }
        this.checking = false;
        if (ok) {
            lockoutReset(FAIL_KEY);
            if (typeof readPin() === "string") localStorage.setItem(PIN_KEY, JSON.stringify(await makePinRecord(typed)));   // migration vers le hachage sécurisé
            this.unlocked = true;
            this.refreshLock();
        } else {
            lockoutFail(FAIL_KEY);
            const w = lockoutLeft(FAIL_KEY);
            toast(w > 0 ? `Trop d'essais. Attendez ${fmtWait(w)}` : "Code incorrect", 3000, "error");
        }
    }

    async showDetail(id) {
        const m = await dbGet("coffre", id);
        if (!m) return;
        openDetail({
            title: m.kind === "entree" ? "Entrée" : "Sortie",
            rows: [["Motif", m.label], ["Montant", formatNumber(m.amount) + " FCFA"], ["Date", m.date]],
            onEdit: () => this.openForm(null, id), onDelete: () => this.remove(id)
        });
    }

    remove(id) {
        confirmation("Supprimer ce mouvement ?", async () => {
            await dbDelete("coffre", id);
            toast("Mouvement supprimé", 2000, "info");
            this.renderList();
        });
    }

    async openForm(kind, id) {
        this.editingId = id || null;
        const m = id ? await dbGet("coffre", id) : null;
        this.kind = m ? m.kind : kind;
        $("cf-form-title").textContent = (m ? "Modifier : " : "Nouvelle ") + (this.kind === "entree" ? "entrée" : "sortie");
        $("cf-amount").value = m ? m.amount : "";
        $("cf-label").value = m ? m.label : "";
        $("cf-date").value = m ? m.date : todayStr();
        $("cf-form").classList.remove("hidden");
    }

    async save() {
        const amount = parseFloat($("cf-amount").value);
        const label = $("cf-label").value.trim();
        if (isNaN(amount) || amount <= 0 || !label) { toast("Montant et motif requis", 3000, "error"); return; }
        const existing = this.editingId ? await dbGet("coffre", this.editingId) : null;
        if (this.kind === "sortie") {
            const balance = (await dbAll("coffre")).filter(m => !existing || m.id !== existing.id)
                .reduce((s, m) => s + (m.kind === "entree" ? m.amount : -m.amount), 0);
            if (amount > balance) { toast(`Solde insuffisant (${formatNumber(balance)} FCFA)`, 3500, "error"); return; }
        }
        await dbPut("coffre", Object.assign({}, existing || {}, { kind: this.kind, amount: Math.round(amount), label, date: $("cf-date").value || todayStr() }));
        $("cf-form").classList.add("hidden");
        toast(existing ? "Mouvement modifié" : "Mouvement enregistré", 2500, "success");
        this.renderList();
    }
}
