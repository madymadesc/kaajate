// Registre : formulaire d'ajout direct ; l'historique se consulte dans « Opérations »
import { toast, todayStr } from "../utils/utils.js";
import { dbPut, dbGet } from "../utils/db.js";
import { takePending } from "../utils/pending.js";

const $ = (id) => document.getElementById(id);

export class RegistreModule {
    constructor() {
        this.editingId = null;
        $("btn-save-entry").addEventListener("click", () => this.save());
        const p = takePending("registre");
        if (p) dbGet("registre", p.id).then(e => this.fill(e)); else this.fill(null);
    }

    fill(entry) {
        this.editingId = entry ? entry.id : null;
        $("registre-form-title").textContent = entry ? "Modifier l'entrée" : "Nouvelle entrée";
        $("popup-date").value = entry ? entry.date || "" : todayStr();
        $("popup-designation").value = entry ? entry.designation : "";
        $("popup-montant").value = entry ? entry.montant : "";
        if (!entry) setTimeout(() => $("popup-designation").focus(), 150);
    }

    async save() {
        const designation = $("popup-designation").value.trim();
        const montant = parseFloat($("popup-montant").value);
        if (!designation || isNaN(montant)) { toast("Désignation et montant requis", 3000, "error"); return; }
        const existing = this.editingId ? await dbGet("registre", this.editingId) : null;
        await dbPut("registre", Object.assign({}, existing || {}, { date: $("popup-date").value || undefined, designation, montant }));
        if (existing) { toast("Entrée modifiée", 2500, "success"); history.back(); return; }
        toast("Entrée ajoutée", 2500, "success");
        this.fill(null);
    }
}
