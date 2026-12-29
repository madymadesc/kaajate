import { toast, confirmation, escapeHtml, formatMoney } from "../utils/utils.js";
import { dbAll, dbPut, dbDelete, dbGet } from "../utils/db.js";
import { enableSwipe } from "../utils/swipe.js";
import { openDetail } from "../utils/detail.js";
import { openScanner } from "../utils/scanner.js";
import { paged, renderMore } from "../utils/more.js";

const LOW_STOCK = 5;
const $ = (id) => document.getElementById(id);

export class ProduitsModule {
    constructor() {
        this.editingId = null;
        this.filter = "";
        this.stockFilter = "tous";   // tous | rupture | faible
        this.onPulled = () => this.renderList();
        this.setupEvents();
        this.renderList();
        window.addEventListener("kaajate:pulled", this.onPulled);
    }
    destroy() { window.removeEventListener("kaajate:pulled", this.onPulled); }

    async renderList() {
        const list = $("produit-list");
        if (!list) return;
        const all = await dbAll("produits");
        $("produit-count").textContent = `${all.length} produit${all.length > 1 ? "s" : ""} · valeur du stock`;
        $("produit-value").textContent = formatMoney(all.reduce((s, p) => s + p.price * p.stock, 0));

        const f = this.filter.toLowerCase();
        const found = all.filter(p => (p.name.toLowerCase().includes(f) || (p.barcode || "").includes(f)) &&
            (this.stockFilter === "tous" || (this.stockFilter === "rupture" ? p.stock <= 0 : p.stock > 0 && p.stock <= LOW_STOCK))).sort((a, b) => a.name.localeCompare(b.name));
        const shown = paged(this, found, this.stockFilter + "|" + this.filter);
        list.innerHTML = shown.length ? "" : `<div class="empty-state">${this.stockFilter === "rupture" ? "Aucun produit en rupture." : this.stockFilter === "faible" ? "Aucun produit en stock faible." : "Aucun produit."}</div>`;
        shown.forEach(p => {
            const badge = p.stock <= 0 ? `<span class="badge badge-danger">Rupture</span>`
                : p.stock <= LOW_STOCK ? `<span class="badge badge-warn">Stock faible</span>` : "";
            const item = document.createElement("div");
            item.className = "item";
            item.dataset.id = p.id;
            item.innerHTML = `
              <div class="item-main">
                <div class="item-title">${escapeHtml(p.name)}</div>
                <div class="item-sub">${formatMoney(p.price)} · Stock : ${p.stock} ${badge}</div>
                ${p.barcode ? `<div class="item-sub"><i class="fas fa-barcode"></i> ${escapeHtml(p.barcode)}</div>` : ""}
              </div>`;
            list.appendChild(item);
        });
        renderMore(this, list, found.length, () => this.renderList());
    }

    setupEvents() {
        enableSwipe($("produit-list"), {
            item: ".item",
            onTap: (el) => this.showDetail(el.dataset.id),
            onEdit: (el) => this.openForm(el.dataset.id),
            onDelete: (el) => this.remove(el.dataset.id)
        });
        $("produit-filters").addEventListener("click", (e) => {
            const b = e.target.closest("[data-f]");
            if (!b) return;
            this.stockFilter = b.dataset.f;
            $("produit-filters").querySelectorAll(".chip").forEach(c => c.classList.toggle("active", c === b));
            this.renderList();
        });
        $("produit-search").addEventListener("input", (e) => { this.filter = e.target.value; this.renderList(); });
        $("produit-add").addEventListener("click", () => this.openForm(null));
        $("produit-scan").addEventListener("click", () => openScanner({
            title: "Scanner le code-barres du produit",
            onCode: (code) => { $("produit-barcode").value = code; }
        }));
        $("produit-scan-top").addEventListener("click", () => openScanner({
            title: "Scanner un produit",
            onCode: async (code) => {
                const p = (await dbAll("produits")).find(x => x.barcode === code);
                if (p) this.showDetail(p.id); else { toast("Nouveau produit : complétez la fiche", 2500, "info"); this.openForm(null, code); }
            }
        }));
        $("produit-close").addEventListener("click", () => $("produit-form").classList.add("hidden"));
        $("produit-save").addEventListener("click", () => this.save());
    }

    async showDetail(id) {
        const p = await dbGet("produits", id);
        if (!p) return;
        openDetail({
            title: p.name,
            rows: [["Code-barres", p.barcode || ""], ["Prix de vente", formatMoney(p.price)], ["Stock", String(p.stock)], ["Valeur du stock", formatMoney(p.price * p.stock)]],
            onEdit: () => this.openForm(id), onDelete: () => this.remove(id)
        });
    }
    remove(id) {
        confirmation("Supprimer ce produit ?", async () => {
            await dbDelete("produits", id);
            toast("Produit supprimé", 2500, "info");
            this.renderList();
        });
    }
    async openForm(id, barcode = "") {
        this.editingId = id;
        const p = id ? await dbGet("produits", id) : null;
        $("produit-form-title").textContent = p ? "Modifier le produit" : "Nouveau produit";
        $("produit-name").value = p ? p.name : "";
        $("produit-price").value = p ? p.price : "";
        $("produit-stock").value = p ? p.stock : "";
        $("produit-barcode").value = p ? p.barcode || "" : barcode;
        $("produit-form").classList.remove("hidden");
    }

    async save() {
        const name = $("produit-name").value.trim();
        const price = parseFloat($("produit-price").value);
        const stock = parseFloat($("produit-stock").value) || 0;
        if (!name || isNaN(price) || price < 0) { toast("Nom et prix requis", 3000, "error"); return; }
        const barcode = $("produit-barcode").value.trim();
        if (barcode) {
            const dup = (await dbAll("produits")).find(x => x.barcode === barcode && x.id !== this.editingId);
            if (dup) { toast(`Ce code-barres est déjà utilisé par « ${dup.name} »`, 4000, "error"); return; }
        }
        const existing = this.editingId ? await dbGet("produits", this.editingId) : null;
        await dbPut("produits", Object.assign({}, existing || {}, { name, price, stock, barcode }));
        $("produit-form").classList.add("hidden");
        toast(existing ? "Produit modifié" : "Produit ajouté", 2500, "success");
        this.renderList();
    }
}
