// Concordance biblique entièrement hors ligne, construite à partir des
// index inversés statiques générés depuis les fichiers bibliques locaux :
//   - /data/concordance/concordance-fr.json (Bible française)
//   - /data/concordance/concordance-mg.json (Bible malagasy)
// Chaque index associe chaque mot du texte biblique (TOUS les mots, y
// compris les mots très courts et grammaticaux — aucune liste d'exclusion)
// aux versets qui le contiennent. Les fichiers sont régénérés par
// `npm run build:bible-index` lorsque les textes sources changent.
//
// Persistance hors ligne : la réponse HTTP est recopiée dans la Cache
// Storage API (`offlineCache`) puis dans IndexedDB en dernier repli ; une
// application déjà ouverte une fois avec connexion (ou installée en PWA /
// empaquetée en natif, où ces fichiers sont embarqués) reste pleinement
// fonctionnelle sans Internet.

import { getCachedJson, setCachedJson } from "./offlineCache.js";

const INDEX_URLS = {
  fr: "/data/concordance/concordance-fr.json",
  mg: "/data/concordance/concordance-mg.json",
};

const CACHE_PREFIX = "bible-concordance-v2"; // incrémenter si le format change
const IDB_NAME = "chay-bible-local";
const IDB_STORE = "json";

function idbOpen() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) {
      reject(e);
    }
  });
}

async function idbGet(key) {
  try {
    const db = await idbOpen();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbPut(key, value) {
  try {
    const db = await idbOpen();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    /* stockage non disponible */
  }
}

function isValidIndex(data) {
  return (
    data &&
    Array.isArray(data.books) &&
    Array.isArray(data.verses) &&
    data.index &&
    typeof data.index === "object"
  );
}

const memoryIndex = {};

// Charge l'index complet d'une langue (mémoire → Cache Storage → IndexedDB →
// réseau local, qui alimente les caches pour les prochaines ouvertures).
export async function loadConcordance(lang) {
  if (!INDEX_URLS[lang]) throw new Error("Langue de concordance inconnue.");
  if (isValidIndex(memoryIndex[lang])) return memoryIndex[lang];
  const url = INDEX_URLS[lang];
  const cacheKey = `${CACHE_PREFIX}:${url}`;
  let data = await getCachedJson(cacheKey).catch(() => null);
  if (!isValidIndex(data)) data = await idbGet(cacheKey);
  if (!isValidIndex(data)) {
    const res = await fetch(url, { cache: "default" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
    if (!isValidIndex(data)) throw new Error("Index de concordance invalide ou corrompu.");
    setCachedJson(cacheKey, data).catch(() => {});
    idbPut(cacheKey, data).catch(() => {});
  }
  memoryIndex[lang] = data;
  return data;
}

// --- Normalisation -----------------------------------------------------------
// Les index générés (`scripts/build-bible-index.mjs`) conservent les accents
// dans leurs clés (« créa », « aimé ») : `keyOf` = minuscule, accents
// préservés. La recherche doit donc être cohérente des deux côtés : une
// saisie sans accent atteint la clé accentuée de l'index, et réciproquement.
//
// Équivalence (français uniquement — en malgache, les accents sont
// distinctifs et aucune tolérance n'est appliquée) : une saisie et une clé
// d'index se correspondent si elles sont identiques, ou identiques une fois
// les accents retirés :
//   « crea » ↔ « créa », « grace » ↔ « grâce », « aime » ↔ « aimé ».
// Les lettres, elles, doivent être exactement les mêmes : « a » ne trouve pas
// « as », « ai » ni « avait » (mots entiers uniquement), et « cea » ne trouve
// pas « créa ». Le texte biblique affiché et les références restent intacts :
// cette normalisation ne sert qu'à la comparaison.

// Insensible à la casse + normalisation Unicode (NFC).
const basicNormalize = (s) => String(s || "").normalize("NFC").toLowerCase();

// Clé canonique directe d'un mot : celle utilisée par `keyOf` dans le
// générateur d'index — minuscule, accents conservés.
const canonicalKey = (word) => basicNormalize(word).trim();

// Suppression contrôlée des signes diacritiques : décomposition NFD, retrait
// des marques combinantes U+0300–U+036F, recomposition NFC. Utilisée
// uniquement pour la comparaison, jamais pour le texte affiché.
const stripDiacritics = (s) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");

// Forme « sans accents » d'un mot : mêmes lettres, accents ignorés
// (« grâce » → « grace », « créa » → « crea »). Deux mots ne se correspondent
// que s'ils ont exactement les mêmes lettres : « a » ne correspond donc ni à
// « as » ni à « ai », et seulement à « à » (même lettre, accent ignoré).
const accentFolded = (word) => stripDiacritics(basicNormalize(word));

// Formes de comparaison d'une saisie (API publique du module) :
// [clé canonique, forme sans accents] en français ; [clé canonique] en
// malgache (les accents y sont distinctifs).
export function wordToIndexKeys(word, lang) {
  const w = canonicalKey(word);
  if (!w) return [];
  if (lang === "fr") {
    const folded = accentFolded(w);
    return folded === w ? [w] : [w, folded];
  }
  return [w];
}

// Index inversé « forme de comparaison → clés réelles de l'index », construit
// une seule fois par objet d'index chargé (WeakMap) : lookupWord/lookupPhrase
// restent efficaces sans parcourir tout l'index à chaque saisie.
const formMaps = new WeakMap();

function getFormMap(indexData) {
  let map = formMaps.get(indexData);
  if (!map) {
    map = new Map();
    for (const key of Object.keys(indexData.index)) {
      for (const form of wordToIndexKeys(key, indexData.lang)) {
        let list = map.get(form);
        if (!list) map.set(form, (list = []));
        list.push(key);
      }
    }
    formMaps.set(indexData, map);
  }
  return map;
}

// Résout une saisie en vraies clés d'index à consulter : union des listes
// pointées par ses formes de comparaison (« crea » atteint ainsi la clé
// accentuée « créa » réellement présente dans l'index).
function resolveIndexKeys(indexData, word) {
  const forms = wordToIndexKeys(word, indexData.lang);
  if (!forms.length) return [];
  const out = new Set([forms[0]]);
  const map = getFormMap(indexData);
  for (const f of forms) {
    const list = map.get(f);
    if (list) for (const k of list) out.add(k);
  }
  return [...out];
}

const WORD_RE = /[\p{L}]+(?:['’-][\p{L}]+)*/gu;

// Recherche d'un mot exact (correspondance sur mot entier, jamais à
// l'intérieur d'un autre mot). Retourne { total, entries } où entries =
// [{ bookIdx, chapter, verse, text }] triés en ordre canonique.
export function lookupWord(indexData, word, { offset = 0, limit = 50 } = {}) {
  const raw = String(word || "").trim();
  if (!raw || !isValidIndex(indexData)) return { total: 0, entries: [] };
  const keys = resolveIndexKeys(indexData, raw);
  const postings = new Set();
  for (const k of keys) {
    const list = indexData.index[k];
    if (Array.isArray(list)) for (const i of list) postings.add(i);
  }
  const sorted = [...postings].sort((a, b) => a - b);
  const safeOffset = Math.max(Number(offset) || 0, 0);
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const page = sorted.slice(safeOffset, safeOffset + safeLimit);
  const entries = page.map((i) => {
    const v = indexData.verses[i];
    return { bookIdx: v[0], chapter: v[1], verse: v[2], text: v[3] };
  });
  return { total: sorted.length, entries };
}

// Recherche d'une expression de plusieurs mots : tous les mots doivent
// apparaître comme mots entiers dans le même verset (intersection des
// postings, sans contrainte d'ordre ni de proximité). Un seul mot saisi
// équivaut à lookupWord.
export function lookupPhrase(indexData, phrase, { offset = 0, limit = 50 } = {}) {
  const raw = String(phrase || "").trim().replace(/\s+/g, " ");
  if (!raw || !isValidIndex(indexData)) return { total: 0, entries: [] };
  const words = raw.match(WORD_RE) || [];
  if (words.length === 0) return { total: 0, entries: [] };
  if (words.length === 1) return lookupWord(indexData, words[0], { offset, limit });

  const lang = indexData.lang;
  // Intersection des listes d'affichage de chaque mot.
  const sets = words.map((w) => {
    const s = new Set();
    for (const k of resolveIndexKeys(indexData, w)) {
      const list = indexData.index[k];
      if (Array.isArray(list)) for (const i of list) s.add(i);
    }
    return s;
  });
  sets.sort((a, b) => a.size - b.size);
  let common = sets[0];
  for (const s of sets.slice(1)) {
    for (const i of common) if (!s.has(i)) common.delete(i);
    if (common.size === 0) break;
  }
  // Vérification finale sur forme insensible à la casse/accents : on
  // re-tokenise les versets candidats (peu nombreux après intersection).
  // Vérification finale dans la même classe d'équivalence que la saisie.
  const accepted = words.map((w) => new Set(wordToIndexKeys(w, lang)));
  const candidates = [...common].sort((a, b) => a - b);
  const matches = [];
  for (const i of candidates) {
    const toks = indexData.verses[i][3].match(WORD_RE) || [];
    const forms = new Set();
    for (const t of toks) for (const f of wordToIndexKeys(t, lang)) forms.add(f);
    if (accepted.every((set) => [...set].some((f) => forms.has(f)))) matches.push(i);
  }
  const safeOffset = Math.max(Number(offset) || 0, 0);
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const page = matches.slice(safeOffset, safeOffset + safeLimit);
  const entries = page.map((i) => {
    const v = indexData.verses[i];
    return { bookIdx: v[0], chapter: v[1], verse: v[2], text: v[3] };
  });
  return { total: matches.length, entries };
}

// Accès au texte intégral d'un verset (utilisé par le lecteur quand la
// requête vient de la concordance — mêmes données que lookupWord).
export function getVerseAt(indexData, bookIdx, chapter, verse) {
  const v = indexData?.verses?.find(
    (x) => x[0] === bookIdx && x[1] === chapter && x[2] === verse
  );
  if (!v) return null;
  return { bookIdx: v[0], chapter: v[1], verse: v[2], text: v[3] };
}
// ---------------------------------------------------------------------------
// 1.4.37 : recherche SOUPLE (lecteur, assistant). Fautes d'orthographe, accents, mot coupé (« scandal »), formes
// différentes (« scandalisé » / « scandalise-t-il ») : il y a toujours des résultats approchants quand la recherche
// exacte n'en trouve aucun. lookupWord / lookupPhrase restent exacts (comptes de la concordance).

// Forme « simplifiée » pour les fautes : sans accents ni h, lettres doublées réduites, sons proches confondus.
export function simplifier(mot) {
  return accentFolded(mot)
    .replace(/[^a-z]/g, "")
    .replace(/ph/g, "f").replace(/qu/g, "k").replace(/c(?=[eiy])/g, "s").replace(/c/g, "k").replace(/ç/g, "s")
    .replace(/h/g, "").replace(/y/g, "i").replace(/(.)\1+/g, "$1");
}

// Racine grossière : les terminaisons courantes du français (pluriel, féminin, conjugaisons) sont retirées.
const FINS = /(issaient|eraient|assent|aient|erons|eront|irent|erent|ions|iez|ent|ons|ait|ais|ant|ees|ee|es|er|ez|it|is|e|s|x|t)$/;
export function racineMot(mot) {
  const s = simplifier(mot);
  if (s.length <= 4) return s;
  const r = s.replace(FINS, "");
  return r.length >= 3 ? r : s;
}

// Distance d'édition bornée (au-delà de `max` : max + 1).
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let mini = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < mini) mini = cur[j];
    }
    if (mini > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// Parties d'une clé d'index (« scandalise-t-il » → « scandalise », « t », « il » ; « l'éternel » → « éternel »).
const partiesDe = (texte) => String(texte || "").split(/['’\-\s]+/).filter(Boolean);

const formesSouples = new WeakMap();
function tableSouple(indexData) {
  let t = formesSouples.get(indexData);
  if (!t) {
    t = Object.keys(indexData.index).map((cle) => ({
      cle,
      parties: partiesDe(cle).map((p) => ({ plie: accentFolded(p), simple: simplifier(p), racine: racineMot(p) })),
    }));
    formesSouples.set(indexData, t);
  }
  return t;
}

// Poids de chaque clé de l'index pour un mot saisi : 1 exact, 0,9 même racine, 0,8 début du mot, 0,7 faute proche.
function clesProches(indexData, mot) {
  const plie = accentFolded(mot);
  const simple = simplifier(mot);
  const racine = racineMot(mot);
  const max = simple.length >= 8 ? 2 : simple.length >= 5 ? 1 : 0;
  const poids = new Map();
  for (const { cle, parties } of tableSouple(indexData)) {
    let p = 0;
    for (const x of parties) {
      if (x.plie === plie) { p = 1; break; }
      if (x.racine === racine && racine.length >= 3) p = Math.max(p, 0.9);
      else if (plie.length >= 3 && x.plie.startsWith(plie)) p = Math.max(p, 0.8);
      else if (racine.length >= 4 && (x.racine.startsWith(racine) || (x.racine.length >= 4 && racine.startsWith(x.racine)))) p = Math.max(p, 0.75);
      else if (max > 0 && distance(simple, x.simple, max) <= max) p = Math.max(p, 0.7);
      else if (simple.length >= 3 && x.simple === simple) p = Math.max(p, 0.85);
    }
    if (p > 0) poids.set(cle, p);
  }
  return poids;
}

// Mots de la saisie à chercher : les élisions (« n' », « l' ») et lettres seules sont retirées (sauf saisie d'un mot).
function motsDeRecherche(phrase) {
  const bruts = String(phrase || "").match(WORD_RE) || [];
  const mots = bruts.flatMap(partiesDe);
  const longs = mots.filter((m) => m.length >= 2);
  return longs.length ? longs : mots;
}

const dernierSouple = { index: null, phrase: "", liste: [] };

/** Versets approchants, du plus proche au moins proche (indices dans indexData.verses). */
export function versetsApproches(indexData, phrase) {
  if (!isValidIndex(indexData)) return [];
  if (dernierSouple.index === indexData && dernierSouple.phrase === phrase) return dernierSouple.liste;
  const mots = motsDeRecherche(phrase);
  const N = indexData.verses.length;
  const scores = new Map(); // verset -> { s, n }
  for (const mot of mots) {
    const poids = clesProches(indexData, mot);
    const meilleur = new Map();
    for (const [cle, p] of poids) {
      for (const i of indexData.index[cle] || []) if (!(meilleur.get(i) >= p)) meilleur.set(i, p);
    }
    if (!meilleur.size) continue;
    const idf = Math.log(1 + N / meilleur.size);
    for (const [i, p] of meilleur) {
      const e = scores.get(i) || { s: 0, n: 0 };
      e.s += p * idf;
      e.n += 1;
      scores.set(i, e);
    }
  }
  const trouves = mots.length ? Math.max(...[...scores.values()].map((e) => e.n), 0) : 0;
  const minimum = Math.max(1, Math.min(trouves, Math.ceil(mots.length / 2)));
  const liste = [...scores.entries()]
    .filter(([, e]) => e.n >= minimum)
    .sort((a, b) => b[1].s - a[1].s || b[1].n - a[1].n || a[0] - b[0]) // mots rares d'abord (idf)
    .map(([i]) => i);
  Object.assign(dernierSouple, { index: indexData, phrase, liste });
  return liste;
}

/**
 * Recherche du lecteur : exacte d'abord ; si rien, versets approchants (approche: true), les plus proches en premier.
 * Même forme de retour que lookupPhrase.
 */
export function rechercheSouple(indexData, phrase, { offset = 0, limit = 50 } = {}) {
  const exact = lookupPhrase(indexData, phrase, { offset, limit });
  if (exact.total > 0) return { ...exact, approche: false };
  const liste = versetsApproches(indexData, String(phrase || "").trim());
  const debut = Math.max(Number(offset) || 0, 0);
  const page = liste.slice(debut, debut + Math.min(Math.max(Number(limit) || 50, 1), 200));
  const entries = page.map((i) => {
    const v = indexData.verses[i];
    return { bookIdx: v[0], chapter: v[1], verse: v[2], text: v[3] };
  });
  return { total: liste.length, entries, approche: liste.length > 0 };
}
