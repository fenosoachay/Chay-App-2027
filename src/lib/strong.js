// 1.4.15 : numéros Strong de la Bible Darby (mot français → mot hébreu ou grec d'origine).
// Fichiers de l'app : /data/strong/darby_strong.json (versets balisés « {mot|H430} ») et /data/strong/lexique.json
// (Strong 1890, domaine public ; données Open Scriptures, CC-BY-SA). Gardés en cache : hors connexion.
import { getCachedJson, setCachedJson } from "./offlineCache.js";

const memoire = {};
async function charger(nom) {
  if (memoire[nom]) return memoire[nom];
  const url = `/data/strong/${nom}.json`;
  const cle = `strong-v1:${url}`;
  let data = await getCachedJson(cle).catch(() => null);
  if (!data) {
    const r = await fetch(url, { cache: "default" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    data = await r.json();
    setCachedJson(cle, data).catch(() => {});
  }
  memoire[nom] = data;
  return data;
}

export const chargerVersetsStrong = () => charger("darby_strong");
export const chargerLexique = () => charger("lexique");

/** Texte balisé « {mot|H430} » → morceaux [{ texte, strong }] (strong absent pour le texte simple). */
export function decouperStrong(texte) {
  const res = [];
  const re = /\{([^|{}]*)\|([HG]\d+)\}/g;
  let i = 0;
  let m;
  while ((m = re.exec(String(texte || "")))) {
    if (m.index > i) res.push({ texte: texte.slice(i, m.index) });
    res.push({ texte: m[1], strong: m[2] });
    i = re.lastIndex;
  }
  if (i < String(texte || "").length) res.push({ texte: texte.slice(i) });
  return res;
}

/** Versets balisés d'un chapitre : { numéro: texte balisé }. */
export async function chapitreStrong(bookId, chapter) {
  const d = await chargerVersetsStrong();
  return Object.fromEntries((d?.[bookId]?.[String(chapter)] || []).map(([v, t]) => [v, t]));
}

/** Tous les versets où paraît un numéro Strong : [{ bookId, chapter, verse, texte }] (ordre de la Bible). */
export function occurrences(donnees, strong, max = 400) {
  const res = [];
  const motif = `|${strong}}`;
  for (const [bookId, chapitres] of Object.entries(donnees || {})) {
    for (const [chapter, versets] of Object.entries(chapitres)) {
      for (const [verse, texte] of versets) {
        if (texte.includes(motif)) {
          res.push({ bookId, chapter: Number(chapter), verse, texte });
          if (res.length >= max) return res;
        }
      }
    }
  }
  return res;
}
