// 1.4.13 : pages de l'Église (Histoire, Vision, But, Confession de foi, En service), dessinées comme le site chay.fr.
// Fonctions pures, testées.
import { trouverReference } from "./assistantBiblique.js";
import { routeVersetBible } from "./rechercheGlobale.js";

const ROMAINS = [["M", 1000], ["CM", 900], ["D", 500], ["CD", 400], ["C", 100], ["XC", 90], ["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]];
export function romain(n) {
  let r = "";
  let x = Math.max(0, Math.floor(Number(n) || 0));
  for (const [s, v] of ROMAINS) while (x >= v) { r += s; x -= v; }
  return r;
}

/** « Genèse 1.1 » ou « Jean 14:6 » → écran du lecteur de la Bible, au bon verset (null si inconnu). */
export function routeReference(ref, versionId) {
  const r = trouverReference(String(ref || "").replace(/(\d)\s*\.\s*(\d)/g, "$1:$2"));
  return r ? routeVersetBible(versionId, r.livre, r.chapitre, r.debut) : null;
}

/** Références séparées par des virgules ou des points-virgules. */
export const listeReferences = (texte) => String(texte || "").split(/[;,]/).map((x) => x.trim()).filter(Boolean);

/**
 * Blocs du site (SiteBloc, page « foi ») → déclaration de foi :
 * { surtitre, intro, articles: [{ titre, texte, refs }], citation: { texte, reference } | null } ou null si vide.
 */
export function declarationDepuisBlocs(blocs) {
  const liste = (Array.isArray(blocs) ? blocs : []).filter((b) => b && b.page === "foi")
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  const un = (type) => liste.find((b) => b.type === type);
  const articles = liste.filter((b) => b.type === "article" && (b.titre || b.texte))
    .map((b) => ({ titre: String(b.titre || "").trim(), texte: String(b.texte || "").trim(), refs: listeReferences(b.reference) }));
  if (!articles.length) return null;
  const c = un("citation");
  return {
    surtitre: String(un("surtitre")?.texte || "").trim(),
    intro: String(un("intro")?.texte || "").trim(),
    articles,
    citation: c && c.texte ? { texte: String(c.texte).trim(), reference: String(c.reference || "").trim() } : null,
  };
}

/** Titre avec les 3 dernières lettres de son mot le plus long en dégradé (comme le site) : [avant, dégradé, après]. */
export function decouperTitre(titre) {
  const t = String(titre || "");
  const mots = [...t.matchAll(/\S+/g)];
  if (!mots.length) return [t, "", ""];
  const long = mots.reduce((a, b) => (b[0].length > a[0].length ? b : a));
  if (long[0].length < 4) return [t, "", ""];
  const fin = long.index + long[0].length;
  return [t.slice(0, fin - 3), t.slice(fin - 3, fin), t.slice(fin)];
}
