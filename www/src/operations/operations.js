import { formatNumber } from "../utils/utils.js";
import { paged, renderMore } from "../utils/more.js";
import { getOperations, opItemHtml, dayLabel, enableOpGestures, OP_FILTERS } from "./ops.js";

const $ = (id) => document.getElementById(id);

export class OperationsModule {
    constructor() {
        this.map = new Map();
        this.onPulled = () => this.render();
        $("op-service").innerHTML = OP_FILTERS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
        ["op-search", "op-service", "op-from", "op-to"].forEach(id => $(id).addEventListener("input", () => this.render()));
        $("op-clear").addEventListener("click", () => {
            $("op-search").value = ""; $("op-service").value = "all"; $("op-from").value = ""; $("op-to").value = "";
            this.render();
        });
        enableOpGestures($("op-list"), (el) => this.map.get(el.dataset.key), () => this.render());
        this.render();
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }

    async render() {
        const list = $("op-list");
        if (!list) return;
        const q = $("op-search").value.trim().toLowerCase(), svc = $("op-service").value, from = $("op-from").value, to = $("op-to").value;
        $("op-clear").classList.toggle("hidden", !(q || svc !== "all" || from || to));
        const active = [svc !== "all" ? "service" : "", from || to ? "dates" : ""].filter(Boolean);
        $("op-filter-note").textContent = active.length ? `actifs : ${active.join(", ")}` : "service, dates";
        const all = await getOperations();
        const found = all.filter(o => (svc === "all" || o.kind === svc) && (!from || o.day >= from) && (!to || o.day <= to) &&
            (!q || `${o.title} ${o.sub} ${o.amount}`.toLowerCase().includes(q)));
        const inSum = found.filter(o => o.tone === "in").reduce((s, o) => s + o.amount, 0);
        const outSum = found.filter(o => o.tone === "out").reduce((s, o) => s + o.amount, 0);
        $("op-count").textContent = found.length;
        $("op-sums").textContent = `Entrées +${formatNumber(inSum)} · Sorties −${formatNumber(outSum)}`;

        list.innerHTML = found.length ? "" : `<div class="empty-state">Aucune opération.</div>`;
        this.map.clear();
        let last = "";
        paged(this, found, [q, svc, from, to].join("|")).forEach(op => {
            if (op.day !== last) {   // séparateur de date : Aujourd'hui, Hier, 03 décembre 2026...
                last = op.day;
                const head = document.createElement("div");
                head.className = "day-head";
                head.textContent = dayLabel(op.day);
                list.appendChild(head);
            }
            this.map.set(op.key, op);
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.key = op.key;
            item.innerHTML = opItemHtml(op);
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.render());
    }
}
