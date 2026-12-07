// Fenêtre de détail réutilisable + petite saisie de texte
import { escapeHtml } from "./utils.js";

function popup(id) {
    let el = document.getElementById(id);
    if (!el) {
        el = document.createElement("div");
        el.id = id;
        el.className = "popup hidden";
        document.body.appendChild(el);
        el.addEventListener("click", (e) => { if (e.target === el || e.target.closest("[data-close]")) el.classList.add("hidden"); });
    }
    return el;
}

/** rows : [[libellé, valeur]] ; extra : [{ label, icon, href?, onClick? }] */
export function openDetail({ title, rows, html = "", extra = [], onEdit, onDelete }) {
    const el = popup("detail-popup");
    const rowsHtml = rows.filter(r => r[1] !== undefined && r[1] !== null && r[1] !== "").map(([l, v]) =>
        `<div class="detail-row"><span>${escapeHtml(l)}</span><b>${escapeHtml(v)}</b></div>`).join("");
    const extraHtml = extra.map((x, i) => x.href
        ? `<a class="button-outline" href="${escapeHtml(x.href)}"><i class="fas ${x.icon}"></i> ${escapeHtml(x.label)}</a>`
        : `<button class="button-outline" data-extra="${i}"><i class="fas ${x.icon}"></i> ${escapeHtml(x.label)}</button>`).join("");
    el.innerHTML = `
      <div class="popup-box">
        <i class="fas fa-times close-icon" data-close title="Fermer"></i>
        <h3>${escapeHtml(title)}</h3>
        ${html}
        <div class="detail-rows">${rowsHtml}</div>
        ${extraHtml ? `<div class="popup-actions">${extraHtml}</div>` : ""}
        <div class="popup-actions">
          ${onEdit ? `<button class="button" data-edit><i class="fas fa-edit"></i> Modifier</button>` : ""}
          ${onDelete ? `<button class="button-danger" data-del><i class="fas fa-trash-alt"></i> Supprimer</button>` : ""}
        </div>
      </div>`;
    el.querySelectorAll("[data-extra]").forEach(b => b.addEventListener("click", () => { el.classList.add("hidden"); extra[b.dataset.extra].onClick(); }));
    const edit = el.querySelector("[data-edit]"), del = el.querySelector("[data-del]");
    if (edit) edit.addEventListener("click", () => { el.classList.add("hidden"); onEdit(); });
    if (del) del.addEventListener("click", () => { el.classList.add("hidden"); onDelete(); });
    el.classList.remove("hidden");
}

/** Petite fenêtre de saisie (ex : renommer un client) */
export function askText({ title, label, value = "", onOk }) {
    const el = popup("ask-popup");
    el.innerHTML = `
      <div class="popup-box">
        <i class="fas fa-times close-icon" data-close title="Fermer"></i>
        <h3>${escapeHtml(title)}</h3>
        <div class="field"><label>${escapeHtml(label)}</label><input class="input" id="ask-input" type="text" /></div>
        <button class="button" data-ok><i class="fas fa-check"></i> Valider</button>
      </div>`;
    const input = el.querySelector("#ask-input");
    input.value = value;
    el.querySelector("[data-ok]").addEventListener("click", () => { const v = input.value.trim(); if (v) { el.classList.add("hidden"); onOk(v); } });
    el.classList.remove("hidden");
    setTimeout(() => input.focus(), 100);
}
