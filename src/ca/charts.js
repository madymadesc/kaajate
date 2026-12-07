// Graphiques légers en SVG / HTML : fonctionnent hors-ligne, aux couleurs du thème
import { escapeHtml, formatNumber } from "../utils/utils.js";

const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(".0", "") + " M" : n >= 1e3 ? Math.round(n / 1e3) + " k" : String(Math.round(n)));

/** Histogramme : data = [{ label, value }] */
export function barChart(data, { height = 190 } = {}) {
    if (!data.length || data.every(d => !d.value)) return `<div class="empty-state">Aucune donnée sur cette période.</div>`;
    const n = data.length, slot = n > 14 ? 36 : Math.max(26, Math.floor(320 / n)), W = Math.max(n * slot + 16, 300), H = height;
    const max = Math.max(...data.map(d => d.value), 1), plot = H - 44;
    const every = Math.ceil(n / Math.floor((W - 16) / 40));
    const bars = data.map((d, i) => {
        const h = Math.max(d.value ? 3 : 0, (d.value / max) * plot), x = 8 + i * slot + 4, w = slot - 8, y = H - 24 - h;
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="var(--primary)" opacity="${d.value === max ? 1 : .72}"/>
          ${n <= 10 && d.value ? `<text x="${x + w / 2}" y="${y - 4}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text)">${compact(d.value)}</text>` : ""}
          ${i % every === 0 ? `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle" font-size="9.5" fill="var(--muted)">${escapeHtml(d.label)}</text>` : ""}`;
    }).join("");
    return `<div class="chart-scroll"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">
      <line x1="8" y1="${H - 24}" x2="${W - 8}" y2="${H - 24}" stroke="var(--border)"/>${bars}</svg></div>`;
}

/** Barres horizontales avec part en % : rows = [{ label, value, note? }] */
export function hbars(rows, { total } = {}) {
    if (!rows.length) return `<div class="item-sub">Aucune donnée.</div>`;
    const sum = total || rows.reduce((s, r) => s + r.value, 0) || 1;
    const max = Math.max(...rows.map(r => r.value), 1);
    return rows.map(r => `
      <div class="hbar">
        <div class="hbar-row"><span>${escapeHtml(r.label)}${r.note ? ` <small>${escapeHtml(r.note)}</small>` : ""}</span><b>${formatNumber(r.value)} <small>${Math.round(r.value * 100 / sum)} %</small></b></div>
        <div class="progress"><span style="width:${Math.round(r.value * 100 / max)}%"></span></div>
      </div>`).join("");
}
