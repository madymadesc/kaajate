// Calculs des dettes : une ligne d'impayé a un montant et des paiements partiels
export const paidOf = (line) => (line.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
export const remainingOf = (line) => Math.max(0, (Number(line.amount) || 0) - paidOf(line));
