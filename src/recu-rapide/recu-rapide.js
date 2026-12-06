// Saisie rapide d'un reçu ISAGO ou EDM SA / SOMAGEP : ajout uniquement, les données vont dans le service Reçu
import { toast, escapeHtml, formatNumber, todayStr } from "../utils/utils.js";
import { dbPut } from "../utils/db.js";
import { nextReference, getEntetes, getDefaultEntete } from "../documents/docdata.js";
import { renderGroupFields, readGroupValues, validateGroup, groupTotal, buildGroupDoc, quickFillFields } from "../documents/recu-groups.js";
import { PrintPreview } from "../documents/print.js";

const $ = (id) => document.getElementById(id);
const TITLES = { isago: "Reçu ISAGO", energie: "Reçu EDM SA / SOMAGEP" };

export class RecuRapideModule {
    constructor(group) {
        this.group = group;
        this.preview = new PrintPreview();
        $("rr-title").textContent = TITLES[group];
        $("rr-quick").classList.toggle("hidden", group !== "isago");
        $("rr-fields").addEventListener("input", () => this.refreshTotals());
        $("rr-save").addEventListener("click", () => this.save());
        $("rr-quick-btn").addEventListener("click", () => this.quickFill());
        this.init();
    }
    destroy() {
        const modal = document.getElementById("print-modal");
        if (modal) modal.remove();
    }

    async init() {
        const entetes = await getEntetes();
        const def = await getDefaultEntete();
        if (!$("rr-entete")) return;
        $("rr-entete").innerHTML = `<option value="">Aucun en-tête</option>` + entetes.map(e =>
            `<option value="${e.id}" ${def && e.id === def.id ? "selected" : ""}>${escapeHtml(e.nom)}${e.parDefaut ? " (défaut)" : ""}</option>`).join("");
        $("rr-date").value = todayStr();
        this.reset();
    }

    reset() {
        renderGroupFields($("rr-fields"), this.group);
        $("rr-quick-text").value = "";
        this.refreshTotals();
    }

    refreshTotals() {
        const v = readGroupValues(this.group);
        const lines = this.group === "energie" ? `<p>Montant : ${formatNumber(v.montant)} FCFA</p><p>Frais de service : ${formatNumber(v.fraisService)} FCFA</p>` : "";
        $("rr-totals").innerHTML = `${lines}<p class="total-ttc">Total : ${formatNumber(groupTotal(this.group, v))} FCFA</p>`;
    }

    quickFill() {
        const text = $("rr-quick-text").value.trim();
        if (!text) { toast("Collez d'abord le texte du reçu", 3000, "warning"); return; }
        const found = quickFillFields(text);
        if (!found.length) { toast("Aucune donnée reconnue", 3000, "warning"); return; }
        toast(`Détecté : ${found.join(", ")}`, 3000, "success");
        this.refreshTotals();
    }

    async save() {
        const v = readGroupValues(this.group);
        const err = validateGroup(this.group, v);
        if (err) { toast(err, 3500, "error"); return; }
        const enteteId = $("rr-entete").value;
        const doc = await dbPut("documents", Object.assign(buildGroupDoc(this.group, v), {
            type: "recu", date: $("rr-date").value || todayStr(), enteteId, reference: await nextReference("recu")
        }));
        toast("Reçu enregistré", 2500, "success");
        const entete = enteteId ? (await getEntetes()).find(e => e.id === enteteId) : null;
        this.reset();   // prêt pour le client suivant
        this.preview.open(doc, entete || null);
    }
}
