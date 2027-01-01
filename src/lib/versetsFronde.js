// 1.4.37 : Chay Fronde : versets à remplir. Chaque niveau a son verset (src/data/versetsFronde.js) ; autant de mots
// cachés que de personnes à éliminer ; chaque personne éliminée dévoile un mot ; niveau gagné = verset collectionné.
import VERSETS from "../data/versetsFronde.js";

export const VERSETS_FRONDE = VERSETS;

/** Verset du niveau n (0..59). */
export const versetNiveau = (n) => VERSETS[((n % VERSETS.length) + VERSETS.length) % VERSETS.length];

/** Mots du verset (la ponctuation reste collée au mot). */
export const motsVerset = (texte) => String(texte || "").split(/\s+/).filter(Boolean);

const lettres = (mot) => (mot.match(/\p{L}/gu) || []).length;

/**
 * Indices des `k` mots cachés : les plus longs (au moins 3 lettres), dans l'ordre du verset. Toujours au moins un
 * mot caché, jamais plus que de mots.
 */
export function indicesCaches(texte, k) {
  const mots = motsVerset(texte);
  const n = Math.max(1, Math.min(Number(k) || 1, mots.length));
  const candidats = mots.map((m, i) => ({ i, l: lettres(m) })).filter((x) => x.l >= 3);
  const liste = candidats.length >= n ? candidats : mots.map((m, i) => ({ i, l: lettres(m) }));
  return liste.sort((a, b) => b.l - a.l || a.i - b.i).slice(0, n).map((x) => x.i).sort((a, b) => a - b);
}

/** Mot sans la ponctuation (affiché dans « Mot débloqué »). */
export const motNu = (mot) => String(mot || "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/** Niveaux dont le verset est collectionné, d'après le progrès (données.versets, ou à défaut les étoiles). */
export function versetsCollectionnes(donnees) {
  const liste = Array.isArray(donnees?.versets) ? donnees.versets : [];
  const parEtoiles = Object.keys(donnees?.etoiles || {}).filter((k) => donnees.etoiles[k] > 0).map(Number);
  return [...new Set([...liste.map(Number), ...parEtoiles])].filter((x) => x >= 1 && x <= VERSETS.length).sort((a, b) => a - b);
}
