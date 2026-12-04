// 1.4.13 : les contenus de l'application comme sources de l'assistant biblique : articles, paroles des chants,
// prédications, musiques et playlists (descriptions), films, versets, verset du jour, pages de l'Église (vision,
// but, confession de foi), histoire de l'Église, FAQ, petites histoires, annonces.
// Chargés quand il y a du réseau (le serveur ne renvoie que ce que ce compte a le droit de voir), gardés sur le
// téléphone pour marcher hors connexion (un jeu par compte), puis cherchés comme la Bible. Pur, testé.
import { SOURCES as SOURCES_RECHERCHE } from "./rechercheGlobale.js";

const routeRecherche = (entite) => SOURCES_RECHERCHE.find((s) => s.entite === entite)?.route || (() => null);
const texteDe = (html) => String(html || "")
  .replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, "\n")
  .replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, "\"")
  .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();

/** Ce que l'assistant lit dans l'application : genre affiché, champs du texte, écran à ouvrir. */
export const SOURCES_CONTENUS = [
  { entite: "Article", tri: "order", genre: "article", libelle: { fr: "l'article", en: "the article", es: "el artículo" }, titre: (r) => r.title, texte: (r) => [r.excerpt, r.body, r.author && `Auteur : ${r.author}`], route: routeRecherche("Article") },
  { entite: "Paroles", tri: "-created_date", genre: "paroles", libelle: { fr: "les paroles du chant", en: "the song lyrics", es: "la letra del canto" }, titre: (r) => r.title, texte: (r) => [r.body], route: routeRecherche("Paroles") },
  { entite: "Sermon", tri: "-date", genre: "predication", libelle: { fr: "la prédication", en: "the sermon", es: "la predicación" }, titre: (r) => r.title, texte: (r) => [r.description, r.speaker && `Prédicateur : ${r.speaker}`], route: routeRecherche("Sermon") },
  { entite: "MusicTrack", tri: "-created_date", genre: "musique", libelle: { fr: "le chant", en: "the song", es: "el canto" }, titre: (r) => r.title, texte: (r) => [r.description, r.artist], route: routeRecherche("MusicTrack") },
  { entite: "Playlist", tri: "-created_date", genre: "playlist", libelle: { fr: "la playlist", en: "the playlist", es: "la lista" }, titre: (r) => r.name, texte: (r) => [r.description], route: routeRecherche("Playlist") },
  { entite: "Video", tri: "-created_date", genre: "film", libelle: { fr: "le film", en: "the film", es: "la película" }, titre: (r) => r.title, texte: (r) => [r.description], route: routeRecherche("Video") },
  { entite: "Verset", tri: "-created_date", genre: "verset", libelle: { fr: "le verset", en: "the verse", es: "el versículo" }, titre: (r) => r.reference || r.title, texte: (r) => [r.title, r.body], route: routeRecherche("Verset") },
  { entite: "Devotional", tri: "-reading_date", genre: "verset-du-jour", libelle: { fr: "le verset du jour", en: "the verse of the day", es: "el versículo del día" }, garder: (r, jour) => !r.reading_date || String(r.reading_date).slice(0, 10) <= jour, titre: (r) => r.title || r.scripture_reference, texte: (r) => [r.scripture_reference, r.verse_text, r.content], route: () => "/" },
  { entite: "PageTexte", tri: "-updated_date", genre: "eglise", libelle: { fr: "la page de l'Église", en: "the Church page", es: "la página de la Iglesia" }, titre: (r) => r.title, texte: (r) => [r.body], route: routeRecherche("PageTexte") },
  { entite: "ChurchHistory", tri: "-updated_date", genre: "eglise", libelle: { fr: "l'histoire de l'Église", en: "the Church history", es: "la historia de la Iglesia" }, titre: (r) => r.title, texte: (r) => [r.body], route: () => "/eglise/histoire" },
  { entite: "Faq", tri: "order", genre: "faq", libelle: { fr: "la question fréquente", en: "the FAQ", es: "la pregunta frecuente" }, titre: (r) => r.question, texte: (r) => [r.answer], route: () => "/settings?section=help" },
  { entite: "PetiteHistoire", tri: "-created", genre: "histoire", libelle: { fr: "la petite histoire", en: "the short story", es: "la pequeña historia" }, garder: (r) => r.actif !== false, titre: (r) => r.titre, texte: (r) => [r.texte], route: () => "/" },
  { entite: "Announcement", tri: "-created_date", genre: "annonce", libelle: { fr: "l'annonce", en: "the announcement", es: "el anuncio" }, titre: (r) => r.title, texte: (r) => [r.body, r.content, r.description], route: routeRecherche("Announcement") },
];

export const MAX_TEXTE = 4000; // signes gardés par contenu (au-delà : le début)
export const PAR_SOURCE = 200; // contenus lus par source (les plus récents)
export const MAX_STOCK = 1_200_000; // signes gardés sur le téléphone, au plus (au-delà : textes raccourcis)
export const FRAICHEUR = 6 * 3600 * 1000; // relu au plus toutes les 6 heures (quand il y a du réseau)

/** Clé du stockage sur le téléphone : un jeu par compte (deux comptes sur un téléphone ne voient pas la même chose). */
export const cleContenus = (userId) => `chay_assistant_contenus_${userId || "visiteur"}`;

/**
 * Lit tous les contenus auprès du serveur (qui n'envoie que ce que ce compte peut voir).
 * Une source en erreur (collection absente, hors ligne) est simplement ignorée ; si toutes échouent : null.
 */
export async function chargerContenus(entities, maintenant = new Date()) {
  const jour = maintenant.toISOString().slice(0, 10);
  let reussies = 0;
  const lots = await Promise.all(SOURCES_CONTENUS.map(async (source) => {
    const api = entities?.[source.entite];
    if (!api?.list) return [];
    try {
      const lignes = await api.list(source.tri, PAR_SOURCE);
      reussies += 1;
      return versDocuments(source, (Array.isArray(lignes) ? lignes : []).filter((r) => !source.garder || source.garder(r, jour)));
    } catch {
      return [];
    }
  }));
  if (!reussies) return null;
  let docs = lots.flat();
  // Trop gros pour le téléphone : on raccourcit les textes (le titre et le début restent).
  const taille = docs.reduce((n, d) => n + d.x.length + d.t.length, 0);
  if (taille > MAX_STOCK) {
    const max = Math.max(300, Math.floor((MAX_STOCK / docs.length) - 200));
    docs = docs.map((d) => ({ ...d, x: d.x.slice(0, max) }));
  }
  return { date: maintenant.getTime(), docs };
}

/** Le stock doit-il être relu ? (absent, ou plus vieux que FRAICHEUR) */
export const aRelire = (stock, maintenant = Date.now()) => !stock?.date || maintenant - stock.date > FRAICHEUR;

/** Lignes du serveur → documents compacts { e, id, g, t, x, r } (entité, genre, titre, texte, écran). */
export function versDocuments(source, lignes) {
  return (Array.isArray(lignes) ? lignes : [])
    .map((r) => {
      const titre = texteDe(source.titre(r)).slice(0, 160);
      const texte = texteDe(source.texte(r).filter(Boolean).join("\n")).slice(0, MAX_TEXTE);
      const route = source.route(r);
      return titre && route && (texte || titre) ? { e: source.entite, id: r.id, g: source.genre, t: titre, x: texte, r: route } : null;
    })
    .filter(Boolean);
}

/** Le genre d'un document → comment le citer (« l'article », « les paroles du chant »…). */
export const libelleDe = (doc, langue = "fr") => {
  const l = SOURCES_CONTENUS.find((s) => s.entite === doc.e)?.libelle;
  return l?.[langue] || l?.fr || "le contenu";
};

const plies = new WeakMap(); // document → { t, x } pliés (calculés une fois)
const plie = (plier, s) => ` ${plier(s).replace(/[:.,-]/g, " ")} `;

/**
 * Contenus qui parlent des mots-clés : [{ doc, score, extrait }], les plus pertinents d'abord.
 * `plier`, `motif` et `racine` viennent du moteur de l'assistant (mêmes règles que la recherche dans la Bible).
 * Un contenu doit contenir le mot principal (le premier) ; le titre compte plus que le texte.
 */
export function chercherContenus(docs, mots, { plier, motif, racine, max = 3 } = {}) {
  if (!Array.isArray(docs) || !docs.length || !mots?.length) return [];
  const motifs = mots.slice(0, 3).map((m) => motif(racine(m)));
  const out = [];
  for (const doc of docs) {
    let p = plies.get(doc);
    if (!p) { p = { t: plie(plier, doc.t), x: plie(plier, doc.x) }; plies.set(doc, p); }
    // Gardé s'il contient le mot principal, ou deux mots de la question, ou un mot de la question dans son titre.
    const dans = motifs.map((re) => ({ t: re.test(p.t), x: re.test(p.x) }));
    const trouves = dans.filter((d) => d.t || d.x).length;
    if (!(dans[0].t || dans[0].x) && trouves < 2 && !dans.some((d) => d.t)) continue;
    let score = 0;
    motifs.forEach((re, i) => {
      const poids = i === 0 ? 3 : 1;
      if (dans[i].t) score += 6 * poids;
      const n = dans[i].x ? (p.x.match(new RegExp(re.source, "g")) || []).length : 0;
      score += Math.min(n, 5) * poids;
    });
    const re = motifs.find((m, i) => dans[i].x) || motifs[0];
    out.push({ doc, score, extrait: extraitDe(doc.x, (s) => re.test(plie(plier, s))) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, max);
}

/** La phrase du texte qui contient le mot (pour la citer), 220 signes au plus ; sinon le début du texte. */
export function extraitDe(texte, contient) {
  if (!texte) return "";
  const phrases = String(texte).split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
  const s = (phrases.find((x) => contient(x)) || phrases[0] || "").replace(/\s+/g, " ");
  return s.length > 220 ? `${s.slice(0, 217).replace(/\s+\S*$/, "")}…` : s;
}
