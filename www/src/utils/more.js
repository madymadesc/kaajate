// « Voir plus » : affichage par tranches (réglage « éléments affichés par page »), sans pagination numérotée
import { getDocSettings } from "./utils.js";

export const pageSize = () => getDocSettings().perPage;

/** Renvoie les éléments à afficher ; key change (recherche, filtre) => on repart de la première tranche */
export function paged(owner, items, key = "") {
    if (owner._pagedKey !== key || !owner.limit) { owner.limit = pageSize(); owner._pagedKey = key; }
    return items.slice(0, owner.limit);
}

/** Bouton « Voir plus (N) » sous la liste */
export function renderMore(owner, listEl, total, rerender) {
    let box = listEl.nextElementSibling;
    if (!box || !box.classList.contains("more")) {
        box = document.createElement("div");
        box.className = "more";
        listEl.after(box);
    }
    const left = total - owner.limit;
    box.innerHTML = left > 0 ? `<button class="button-outline">Voir plus (${left})</button>` : "";
    const btn = box.querySelector("button");
    if (btn) btn.onclick = () => { owner.limit += pageSize(); rerender(); };
}
