// 1.4.18 : Accueil › Prochaine réunion › « Les chants » (collection Chant : parole_id, order).

/** Couleurs des cartes, dans l'ordre des chants (couleurs de Chay). */
export const COULEURS_CHANTS = ["#5b3cc4", "#d4537e", "#1d9e75", "#e08a1e", "#2f6fdb", "#9b3fb5", "#c0442f", "#0f7f8c"];
export const couleurChant = (i) => COULEURS_CHANTS[((i % COULEURS_CHANTS.length) + COULEURS_CHANTS.length) % COULEURS_CHANTS.length];

/** Chants dans l'ordre, chacun avec sa parole ; un chant dont la parole n'existe plus (ou est cachée) est écarté. */
export function assemblerChants(chants, paroles) {
  const parId = new Map((paroles || []).filter(Boolean).map((p) => [p.id, p]));
  return [...(chants || [])]
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
    .map((c) => ({ id: c.id, order: c.order, parole: parId.get(c.parole_id) }))
    .filter((c) => c.parole);
}
