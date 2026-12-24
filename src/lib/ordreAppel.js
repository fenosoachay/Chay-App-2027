// 1.4.33 — Ordre des vignettes en appel de groupe.
// - En haut, en grand : la personne qui a lancé l'appel (jamais déplacée). Sur son propre téléphone, ou si elle a
//   quitté l'appel : la dernière personne qui a parlé (sinon la première arrivée).
// - Ensuite : les micros ouverts, la dernière personne qui a parlé d'abord ; puis les micros coupés.
// - « A parlé » = a parlé au moins PAROLE_MIN_MS d'affilée (une toux ne fait bouger personne).
// À égalité, l'ordre d'arrivée est gardé (les vignettes ne sautent pas).
export const PAROLE_MIN_MS = 1000;

// participants : [{ id, micOuvert }] dans l'ordre d'arrivée (moi compris) ; derniereParole : { id: horodatage }.
export function ordonnerAppel({ participants, initiateurId, moiId, derniereParole = {} }) {
  const liste = (participants || []).filter((p) => p && p.id);
  const rang = new Map(liste.map((p, i) => [p.id, i]));
  const parole = (p) => Number(derniereParole[p.id]) || 0;
  const parParole = (a, b) => parole(b) - parole(a) || rang.get(a.id) - rang.get(b.id);

  let haut = liste.find((p) => p.id === initiateurId && p.id !== moiId) || null;
  if (!haut) {
    const autres = liste.filter((p) => p.id !== moiId).sort(parParole);
    haut = autres[0] || null;
  }
  const reste = liste.filter((p) => p !== haut).sort((a, b) => (Number(b.micOuvert) - Number(a.micOuvert)) || parParole(a, b));
  return { haut: haut ? haut.id : null, reste: reste.map((p) => p.id) };
}

// Suivi de la parole : appeler avec la liste des personnes qui parlent maintenant. Une personne qui parle depuis au
// moins PAROLE_MIN_MS reçoit l'heure de ce moment-là (une seule fois par prise de parole : pas de va-et-vient quand
// deux personnes parlent en même temps). Renvoie true si l'ordre doit être recalculé.
export function suivreParole(etat, idsQuiParlent, maintenant) {
  const actifs = new Set(idsQuiParlent);
  let change = false;
  for (const id of Object.keys(etat.debut)) {
    if (!actifs.has(id)) { delete etat.debut[id]; delete etat.compte[id]; }
  }
  for (const id of actifs) {
    if (etat.debut[id] == null) etat.debut[id] = maintenant;
    if (!etat.compte[id] && maintenant - etat.debut[id] >= PAROLE_MIN_MS) {
      etat.compte[id] = true;
      etat.derniereParole[id] = maintenant;
      change = true;
    }
  }
  return change;
}

export function nouvelEtatParole() {
  return { debut: {}, compte: {}, derniereParole: {} };
}
