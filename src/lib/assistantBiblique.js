import { THEMES, ACTIONS_APPLI, DETRESSE, MESSAGE_DETRESSE } from "./assistantThemes.js";
import { PERSONNAGES } from "./assistantPersonnages.js";
import { chercherContenus, libelleDe } from "./assistantContenus.js";
// 1.4.11 : assistant biblique hors connexion. Ce n'est pas une IA qui écrit : il cherche dans des sources
// sûres (réponses des responsables, Bible, dictionnaire Westphal) et les cite, sans rien inventer.
// Fonctions pures (testées par node --test) ; le chargement des données est dans AssistantBiblique.jsx.

export const LANGUES_ASSISTANT = ["fr", "en", "es"];

export function plier(s) {
  return String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toLowerCase()
    .replace(/[’']/g, " ")
    .replace(/[^a-z0-9\s:.,-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MOTS_VIDES = {
  fr: "a ai au aux avec c ce ces cet cette comme dans de des du elle en est et etait etre eu il ils je la le les leur lui ma me mes mon ne ni nous on ou par pas pour qu que quel quelle quelles quels qui quoi sa se ses si son sur ta te tes ton tu un une vos votre vous y dit dire disent bible biblique quand comment pourquoi combien veut signifie signification parle parler explique expliquer definition sens qu est c est ont sont fait faire peut peux doit dois quoi donc alors aussi tout tous toute toutes selon apres avant moi toi sommes suis es etes etaient sera seront serons serai avons avez as avait avaient eut fut furent faut faudrait devons devez devrait pouvons pouvez puis puisque veux voulons voulez voudrais aimerais notre nos leurs mien tien sien quelqu chose choses gens dont lequel laquelle lesquels cela ceci ca rien font fais faisons disait elles eux mais car or plus moins tres bien beaucoup vraiment toujours jamais encore deja quoi hein svp merci bonjour salut",
  en: "a about after an and are as at be been but by can could did do does for from had has have he her his how i in is it its me my no not of on or our she so tell that the their them there they this to was we were what when where which who whom why will with would you your bible biblical mean means meaning say says said explain define definition",
  es: "a al como con cual cuando de del dice dijo donde el ella en es esta este fue ha hay la las le lo los me mi no nos o para pero por porque que quien quienes se ser si sin sobre su sus te tu un una y biblia biblico significa significado explica explicar definicion habla hablar cuantos cuanto cual cuales",
};
// Mots de consigne (« compare », « explique », « différence entre »…) : ce ne sont pas des sujets à chercher.
const CONSIGNES = {
  fr: "compare comparer comparaison comparez difference differences entre rapport lien liens relation explique expliquez expliquer explication resume resumer parle parlez dis donne donnez liste montre montrez cite citez verset versets passage passages trouve trouver cherche chercher enseigne enseignement enseignements nouveau ancien testament plus autre autres encore davantage details detail developpe continue suite exemple",
  en: "compare comparison contrast difference differences between relation relationship link explain summarize summary tell show give list cite verse verses passage passages find search teach teaches teaching new old testament covenant more another other details detail continue rest example",
  es: "compara comparar comparacion diferencia diferencias entre relacion explica explicar explicacion resume resumir dime muestra muestrame da dame lista cita versiculo versiculos pasaje pasajes encuentra busca ensena ensenanza nuevo antiguo testamento pacto mas otro otros detalles continua sigue resto ejemplo",
};
for (const l of Object.keys(MOTS_VIDES)) MOTS_VIDES[l] += ` ${CONSIGNES[l]}`;
const VIDES = Object.fromEntries(Object.entries(MOTS_VIDES).map(([l, m]) => [l, new Set(m.split(" "))]));

/** Mots importants d'une question (pliés, sans mots vides ni chiffres seuls). */
export function motsCles(question, langue = "fr") {
  const vides = VIDES[langue] || VIDES.fr;
  const vus = new Set();
  return plier(question)
    .replace(/[:.,-]/g, " ")
    .split(" ")
    .filter((m) => m.length >= 3 && !/^\d+$/.test(m) && !vides.has(m) && !vus.has(m) && vus.add(m));
}

/** Racine simple (pluriels et terminaisons courantes) pour rapprocher « apôtres » et « apôtre ». */
export function racine(m) {
  if (m.length <= 4) return m;
  const r = m.replace(/(ements|ement|ations|ation|ences|ence|ies|es|s|x)$/, "");
  return r.length >= 4 ? r : m; // « moses » reste « moses » (sinon « mos » trouverait « most »)
}

// Noms de livres reconnus dans les trois langues (+ ceux du fichier biblique chargé).
const NOMS_LIVRES = {
  GEN: ["genese", "genesis", "genesis"], EXO: ["exode", "exodus", "exodo"], LEV: ["levitique", "leviticus", "levitico"],
  NUM: ["nombres", "numbers", "numeros"], DEU: ["deuteronome", "deuteronomy", "deuteronomio"], JOS: ["josue", "joshua"],
  JDG: ["juges", "judges", "jueces"], RUT: ["ruth", "rut"], "1SA": ["1 samuel"], "2SA": ["2 samuel"],
  "1KI": ["1 rois", "1 kings", "1 reyes"], "2KI": ["2 rois", "2 kings", "2 reyes"], "1CH": ["1 chroniques", "1 chronicles", "1 cronicas"],
  "2CH": ["2 chroniques", "2 chronicles", "2 cronicas"], EZR: ["esdras", "ezra"], NEH: ["nehemie", "nehemiah", "nehemias"],
  EST: ["esther", "ester"], JOB: ["job"], PSA: ["psaumes", "psaume", "psalms", "psalm", "salmos", "salmo"],
  PRO: ["proverbes", "proverbs", "proverbios"], ECC: ["ecclesiaste", "ecclesiastes", "eclesiastes"],
  SNG: ["cantique des cantiques", "cantique", "song of solomon", "song of songs", "cantares"],
  ISA: ["esaie", "isaie", "isaiah", "isaias"], JER: ["jeremie", "jeremiah", "jeremias"], LAM: ["lamentations", "lamentaciones"],
  EZK: ["ezechiel", "ezekiel", "ezequiel"], DAN: ["daniel"], HOS: ["osee", "hosea", "oseas"], JOL: ["joel"], AMO: ["amos"],
  OBA: ["abdias", "obadiah"], JON: ["jonas", "jonah"], MIC: ["michee", "micah", "miqueas"], NAM: ["nahum"],
  HAB: ["habacuc", "habakkuk"], ZEP: ["sophonie", "zephaniah", "sofonias"], HAG: ["aggee", "haggai", "hageo"],
  ZEC: ["zacharie", "zechariah", "zacarias"], MAL: ["malachie", "malachi", "malaquias"],
  MAT: ["matthieu", "matthew", "mateo"], MRK: ["marc", "mark", "marcos"], LUK: ["luc", "luke", "lucas"], JHN: ["jean", "john", "juan"],
  ACT: ["actes des apotres", "actes", "acts", "hechos"], ROM: ["romains", "romans", "romanos"],
  "1CO": ["1 corinthiens", "1 corinthians", "1 corintios"], "2CO": ["2 corinthiens", "2 corinthians", "2 corintios"],
  GAL: ["galates", "galatians", "galatas"], EPH: ["ephesiens", "ephesians", "efesios"], PHP: ["philippiens", "philippians", "filipenses"],
  COL: ["colossiens", "colossians", "colosenses"], "1TH": ["1 thessaloniciens", "1 thessalonians", "1 tesalonicenses"],
  "2TH": ["2 thessaloniciens", "2 thessalonians", "2 tesalonicenses"], "1TI": ["1 timothee", "1 timothy", "1 timoteo"],
  "2TI": ["2 timothee", "2 timothy", "2 timoteo"], TIT: ["tite", "titus", "tito"], PHM: ["philemon", "filemon"],
  HEB: ["hebreux", "hebrews", "hebreos"], JAS: ["jacques", "james", "santiago"], "1PE": ["1 pierre", "1 peter", "1 pedro"],
  "2PE": ["2 pierre", "2 peter", "2 pedro"], "1JN": ["1 jean", "1 john", "1 juan"], "2JN": ["2 jean", "2 john", "2 juan"],
  "3JN": ["3 jean", "3 john", "3 juan"], JUD: ["jude", "judas"], REV: ["apocalypse", "revelation", "apocalipsis"],
};
const LISTE_NOMS = Object.entries(NOMS_LIVRES)
  .flatMap(([id, noms]) => noms.map((n) => [n, id]))
  .sort((a, b) => b[0].length - a[0].length);

/**
 * Référence dans la question (« Jean 3:16 », « John 3 », « Hébreux 7:1-3 », « 1 Juan 4:8 ») :
 * { livre, chapitre, debut, fin } ou null. « 1er », « I », « II » sont compris.
 */
export function trouverReference(question) {
  const q = ` ${plier(question).replace(/\b(1|2|3)\s*(?:er|ere|re|e|st|nd|rd|th)\b/g, "$1").replace(/\biii\s/g, "3 ").replace(/\bii\s/g, "2 ").replace(/\bi\s(?=[a-z])/g, "1 ")} `;
  for (const [nom, id] of LISTE_NOMS) {
    const re = new RegExp(`\\s${nom.replace(/ /g, "\\s+")}\\s+(\\d{1,3})(?:\\s*[:.,]\\s*(\\d{1,3})(?:\\s*-\\s*(\\d{1,3}))?)?(?=[\\s?!.]|$)`);
    const m = q.match(re);
    if (m) {
      const debut = m[2] ? Number(m[2]) : null;
      return { livre: id, chapitre: Number(m[1]), debut, fin: m[3] ? Number(m[3]) : debut };
    }
  }
  return null;
}

/**
 * Clé « sonore » d'un mot, pour rapprocher les orthographes d'un même nom propre :
 * Melchisédek, Melchisédec, Melchizedek, Melquisedec → « melkisedek ».
 */
export function cleSonore(m) {
  return plier(m)
    .replace(/ph/g, "f").replace(/th/g, "t").replace(/qu/g, "k").replace(/ch/g, "k").replace(/[cq]/g, "k")
    .replace(/z/g, "s").replace(/y/g, "i").replace(/h/g, "").replace(/(.)\1+/g, "$1").replace(/e$/, "");
}

const sonores = new WeakMap(); // index → textes en clés sonores (calculés une fois, au premier besoin)
function textesSonores(index) {
  let t = sonores.get(index);
  if (!t) {
    t = index.map((v) => ` ${v.plie.trim().split(" ").map(cleSonore).join(" ")} `);
    sonores.set(index, t);
  }
  return t;
}

/** Index des versets d'une Bible (format des fichiers public/data/bibles) : [{ livre, nomLivre, chapitre, verset, texte, plie }]. */
export function indexerBible(brut) {
  const livres = [...(brut?.alliance?.OT?.books || []), ...(brut?.alliance?.NT?.books || [])];
  const out = [];
  for (const b of livres) {
    for (const c of b.chapters || []) {
      for (const v of c.verses || []) {
        const texte = String(v.text || "").replace(/\s+/g, " ").trim();
        if (texte) out.push({ livre: b.book_id, nomLivre: b.book_name, chapitre: Number(c.chapter), verset: Number(v.verse), texte, plie: ` ${plier(texte).replace(/[:.,-]/g, " ")} ` });
      }
    }
  }
  return out;
}

/** Versets d'une référence (chapitre entier si pas de verset). */
export function versetsDeReference(index, ref) {
  if (!ref) return [];
  return index.filter((v) => v.livre === ref.livre && v.chapitre === ref.chapitre && (ref.debut == null || (v.verset >= ref.debut && v.verset <= (ref.fin || ref.debut))));
}

/**
 * Versets qui répondent le mieux aux mots-clés : chaque mot compte selon sa rareté (un mot rare pèse plus
 * qu'un mot courant) ; à score égal, le verset le plus court d'abord. Renvoie { versets, total }.
 */
// Expressions où le mot n'a pas son sens habituel : « actions de grâces » (offrande de remerciement) ≠ la grâce.
const EXPRESSIONS_A_ECARTER = { grace: /actions? de graces?/, graces: /actions? de graces?/ };

export function chercherVersets(index, mots, max = 5, sonore = false) {
  const termes = mots.map(sonore ? cleSonore : racine).filter((r) => r.length >= 3);
  if (!termes.length) return { versets: [], total: 0 };
  // Le mot entier, ou avec une terminaison courte (pardon, pardonne, pardonnés) : « amor » ne trouve pas « Amorrhéen ».
  const motifs = termes.map((r) => motif(r));
  const textes = sonore ? textesSonores(index) : null;
  const freq = motifs.map(() => 0);
  const touches = [];
  for (let k = 0; k < index.length; k += 1) {
    const v = index[k];
    let vus = 0;
    const hits = motifs.map((re, i) => {
      const ok = re.test(textes ? textes[k] : v.plie);
      if (ok) { freq[i] += 1; vus += 1; }
      return ok;
    });
    if (vus && termes.some((tm) => EXPRESSIONS_A_ECARTER[tm]?.test(v.plie)) && vus === 1) continue;
    if (vus) touches.push({ v, hits, vus });
  }
  const poids = freq.map((f) => Math.log(1 + index.length / (1 + f)));
  const scores = touches.map((t) => ({ v: t.v, score: t.hits.reduce((s, h, i) => s + (h ? poids[i] : 0), 0), vus: t.vus }));
  // Quand il y a plusieurs mots, on garde d'abord les versets qui les ont presque tous.
  const meilleurVus = Math.max(0, ...scores.map((s) => s.vus));
  const gardes = scores.filter((s) => s.vus >= Math.max(1, Math.min(meilleurVus, Math.ceil(termes.length * 0.6))));
  // Avant le tri (ordre de la Bible) : première mention et répartition par livre, pour la rédaction.
  const premiere = gardes[0]?.v || null;
  const compte = new Map();
  for (const g of gardes) {
    const c = compte.get(g.v.livre) || { livre: g.v.livre, nomLivre: g.v.nomLivre, n: 0 };
    c.n += 1;
    compte.set(g.v.livre, c);
  }
  const parLivre = [...compte.values()].sort((a, b) => b.n - a.n);
  // 1.4.13 : le chapitre qui en parle le plus (recommandation de lecture).
  const chap = new Map();
  for (const g of gardes) {
    const k = `${g.v.livre}.${g.v.chapitre}`;
    const c = chap.get(k) || { livre: g.v.livre, nomLivre: g.v.nomLivre, chapitre: g.v.chapitre, n: 0 };
    c.n += 1;
    chap.set(k, c);
  }
  const meilleurChapitre = [...chap.values()].sort((a, b) => b.n - a.n)[0] || null;
  gardes.sort((a, b) => b.score - a.score || a.v.texte.length - b.v.texte.length);
  // Rien trouvé : on réessaie avec les clés sonores (autre orthographe d'un nom propre).
  if (!gardes.length && !sonore) return chercherVersets(index, mots, max, true);
  return { versets: gardes.slice(0, max).map((s) => s.v), total: gardes.length, premiere, parLivre, meilleurChapitre };
}

/**
 * Motif d'un mot dans un texte plié : le mot, avec une terminaison courte (pardon → pardonnés). Mot court :
 * seulement le pluriel ou le féminin (« loi » → « lois », pas « loin »).
 */
export function motif(r) {
  const e = r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\s${e}${r.length <= 4 ? "[sxe]{0,2}" : "[a-z]{0,3}"}\\s`);
}

export const LIVRES_NT = new Set(["MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"]);

/**
 * Verset le plus parlant pour un mot (comparaisons) : dans le livre qui en parle le plus — la Nouvelle Alliance
 * d'abord s'il en parle assez (grâce, foi, loi : Romains…) —, un verset ni trop court ni trop long.
 */
export function exempleRepresentatif(index, mot) {
  const r = racine(mot);
  const re = motif(r);
  const ecart = EXPRESSIONS_A_ECARTER[r];
  const trouves = index.filter((v) => re.test(v.plie) && !(ecart && ecart.test(v.plie)));
  if (!trouves.length) return null;
  const parLivre = new Map();
  for (const v of trouves) parLivre.set(v.livre, (parLivre.get(v.livre) || 0) + 1);
  const nt = trouves.filter((v) => LIVRES_NT.has(v.livre)).length;
  const candidats = [...parLivre.entries()].filter(([l]) => nt >= trouves.length * 0.2 ? LIVRES_NT.has(l) : true).sort((a, b) => b[1] - a[1]);
  const livre = candidats[0][0];
  const dansLivre = trouves.filter((v) => v.livre === livre);
  const bons = dansLivre.filter((v) => v.texte.length >= 50 && v.texte.length <= 180);
  return (bons.length ? bons : dansLivre).sort((a, b) => a.texte.length - b.texte.length)[0];
}

/** Versets qui contiennent TOUS les mots (comparaison) : { versets, total }, les plus courts d'abord. */
export function chercherVersetsTous(index, mots, max = 3) {
  const motifs = mots.map(racine).map((r) => motif(r));
  const racines = mots.map(racine);
  const tous = index.filter((v) => motifs.every((re) => re.test(v.plie)) && !racines.some((r) => EXPRESSIONS_A_ECARTER[r]?.test(v.plie)));
  tous.sort((a, b) => a.texte.length - b.texte.length);
  return { versets: tous.slice(0, max), total: tous.length };
}

/** Réponse des responsables la plus proche de la question (même langue), ou null. */
export function trouverNote(notes, question, langue = "fr") {
  const q = new Set(motsCles(question, langue).map(racine));
  const qp = plier(question);
  if (!q.size && !qp) return null;
  let meilleure = null;
  for (const n of notes || []) {
    if ((n.langue || "fr") !== langue) continue;
    const formes = [n.question, ...String(n.variantes || "").split(/\n|;/)].map((x) => String(x || "").trim()).filter(Boolean);
    let score = 0;
    for (const f of formes) {
      const fp = plier(f);
      // 1.4.27 : la forme la plus précise gagne (« Compare grâce et foi » plutôt que « grâce » ; « Combien de type de
      // baptême » plutôt que « baptême ») : question identique > forme plus longue contenue dans la question.
      if (fp && fp === qp) { score = Math.max(score, 2); continue; }
      if (fp && fp.length >= 4 && qp.includes(fp)) { score = Math.max(score, 1 + Math.min(fp.length, 200) / 1000); continue; }
      const m = motsCles(f, langue).map(racine);
      if (!m.length) continue;
      const communs = m.filter((x) => q.has(x)).length;
      score = Math.max(score, communs / Math.max(m.length, q.size));
    }
    if (score >= 0.5 && (!meilleure || score > meilleure.score)) meilleure = { note: n, score };
  }
  return meilleure ? meilleure.note : null;
}

/** Références écrites par un responsable (« Genèse 14:18-20; Hébreux 7:1-3 ») → liste de références. */
export function lireReferences(texte) {
  return String(texte || "")
    .split(/[;\n]/)
    .map((x) => trouverReference(x))
    .filter(Boolean);
}

export const TEXTES = {
  fr: {
    titre: "Assistant biblique", sousTitre: "Fonctionne sans connexion", placeholder: "Posez une question sur la Bible…",
    eglise: "Réponse de l'Église Chay", versets: "Versets", dictionnaire: "Dictionnaire (Westphal)", passage: "Passage",
    autres: (n) => `+ ${n} autre${n > 1 ? "s" : ""} verset${n > 1 ? "s" : ""}`, ouvrir: "Ouvrir dans la Bible", suite: "Lire la suite", moins: "Réduire",
    aussi: "Vous pouvez aussi demander :", rien: "Je n'ai rien trouvé dans la Bible pour cette question. Essayez avec un autre mot, un nom ou une référence (ex. Jean 3:16).",
    accueil: "Posez votre question : un nom, un mot, un thème ou une référence. Je cherche dans la Bible, le dictionnaire et les réponses de l'Église Chay.",
    exemples: ["Qui est Melchisédek ?", "Que dit la Bible sur le pardon ?", "Jean 3:16", "Qu'est-ce que la grâce ?"],
    surTheme: (x) => `Que dit la Bible sur « ${x} » ?`, motSens: (x) => `Que veut dire « ${x} » ?`, chargement: "Je cherche…",
    note: "Réponses tirées de la Bible Louis Segond 1910, du dictionnaire Westphal, des contenus de l'application et des réponses de l'Église Chay.",
  },
  en: {
    titre: "Bible assistant", sousTitre: "Works offline", placeholder: "Ask a question about the Bible…",
    eglise: "Answer from Chay Church", versets: "Verses", dictionnaire: "Dictionary", passage: "Passage",
    autres: (n) => `+ ${n} more verse${n > 1 ? "s" : ""}`, ouvrir: "Open in the Bible", suite: "Read more", moins: "Show less",
    aussi: "You can also ask:", rien: "I found nothing in the Bible for this question. Try another word, a name or a reference (e.g. John 3:16).",
    accueil: "Ask your question: a name, a word, a topic or a reference. I search the Bible and Chay Church's answers.",
    exemples: ["Who is Melchizedek?", "What does the Bible say about forgiveness?", "John 3:16", "What is grace?"],
    surTheme: (x) => `What does the Bible say about “${x}”?`, motSens: (x) => `What does “${x}” mean?`, chargement: "Searching…",
    note: "Answers taken from the King James Version (1769), the app's content and Chay Church's answers.",
  },
  es: {
    titre: "Asistente bíblico", sousTitre: "Funciona sin conexión", placeholder: "Haz una pregunta sobre la Biblia…",
    eglise: "Respuesta de la Iglesia Chay", versets: "Versículos", dictionnaire: "Diccionario", passage: "Pasaje",
    autres: (n) => `+ ${n} versículo${n > 1 ? "s" : ""} más`, ouvrir: "Abrir en la Biblia", suite: "Leer más", moins: "Ver menos",
    aussi: "También puedes preguntar:", rien: "No encontré nada en la Biblia para esta pregunta. Prueba con otra palabra, un nombre o una referencia (ej. Juan 3:16).",
    accueil: "Haz tu pregunta: un nombre, una palabra, un tema o una referencia. Busco en la Biblia y en las respuestas de la Iglesia Chay.",
    exemples: ["¿Quién es Melquisedec?", "¿Qué dice la Biblia sobre el perdón?", "Juan 3:16", "¿Qué es la gracia?"],
    surTheme: (x) => `¿Qué dice la Biblia sobre «${x}»?`, motSens: (x) => `¿Qué significa «${x}»?`, chargement: "Buscando…",
    note: "Respuestas tomadas de la Reina-Valera 1909, de los contenidos de la aplicación y de las respuestas de la Iglesia Chay.",
  },
};

/** Langue probable d'une question (pour proposer de changer) : « fr », « en », « es » ou null. */
export function devinerLangue(question) {
  const mots = plier(question).split(" ");
  const compte = Object.fromEntries(LANGUES_ASSISTANT.map((l) => [l, mots.filter((m) => VIDES[l].has(m)).length]));
  const [l, n] = Object.entries(compte).sort((a, b) => b[1] - a[1])[0];
  const second = Object.values(compte).sort((a, b) => b - a)[1];
  return n >= 2 && n > second ? l : null;
}

/**
 * Réponse complète (sans le dictionnaire, ajouté par l'écran) :
 * { reference, passage, note, versetsNote, versets, total, mots, suggestions }.
 */
export function repondre({ question, langue = "fr", index = [], notes = [], contenus = [] }) {
  const t = TEXTES[langue] || TEXTES.fr;
  const comprise = comprendre(question, langue);
  const reference = trouverReference(question);
  const passage = reference ? versetsDeReference(index, reference).slice(0, 30) : [];
  const note = trouverNote(notes, question, langue);
  const versetsNote = note ? lireReferences(note.versets).flatMap((r) => versetsDeReference(index, r)).slice(0, 6) : [];
  let mots = motsCles(question, langue).filter((m) => !reference || !LISTE_NOMS.some(([n]) => n === m));
  // 1.4.13 : sujet reconnu (guide thématique) : son mot principal d'abord (« foi », pas « sommes »).
  const estComparaison = /\b(compar|differen|contrast|versus|vs|entre|between|diferencia)/.test(plier(question));
  const theme = !reference && !estComparaison && comprise.theme ? comprise.theme : null;
  if (theme && !/\s/.test(theme.mot)) mots = [plier(theme.mot), ...mots.filter((m) => m !== plier(theme.mot))];
  else if (!theme && mots.length > 1 && index.length) {
    // Sans sujet du guide : les noms propres d'abord (« Babel »), puis le mot le plus rare (« rouge » plutôt que « mer »).
    const noms = new Set(String(question).split(/[^\p{L}]+/u).slice(1).filter((w) => /^\p{Lu}/u.test(w)).map((w) => plier(w)));
    const freq = new Map(mots.map((m) => { const re = motif(racine(m)); let n = 0; for (const v of index) if (re.test(v.plie)) n++; return [m, n]; }));
    mots = [...mots].sort((a, b) => (noms.has(b) - noms.has(a)) || ((freq.get(a) || 1e9) - (freq.get(b) || 1e9)) || 0);
    mots = [...mots.filter((m) => freq.get(m) > 0), ...mots.filter((m) => !(freq.get(m) > 0))];
  }
  const { versets, total, premiere = null, parLivre = [], meilleurChapitre = null } = reference && passage.length ? { versets: [], total: 0 } : chercherVersets(index, theme ? mots.slice(0, 1) : mots);
  // « Compare la grâce et la foi », « différence entre loi et grâce », « faith vs works » : un portrait de chaque
  // mot, puis les versets qui les réunissent.
  const pq = plier(question);
  let comparaison = null;
  if (!reference && mots.length >= 2 && /\b(compar|differen|contrast|versus|vs|entre|between|diferencia)/.test(pq)) {
    comparaison = mots.slice(0, 3).map((m) => {
      const c = chercherVersets(index, [m], 3);
      return { mot: m, total: c.total, parLivre: c.parLivre || [], exemple: exempleRepresentatif(index, m) || c.versets[0] || null };
    }).filter((c) => c.total > 0);
    const ensemble = chercherVersetsTous(index, mots.slice(0, 3));
    comparaison = comparaison.length >= 2 ? { termes: comparaison, ensemble } : null;
  }
  const dejaVus = new Set(versetsNote.map((v) => `${v.livre}${v.chapitre}:${v.verset}`));
  const autres = versets.filter((v) => !dejaVus.has(`${v.livre}${v.chapitre}:${v.verset}`));
  const suggestions = [];
  const premier = autres[0] || versetsNote[0] || passage[0];
  if (premier && !reference) suggestions.push(`${premier.nomLivre} ${premier.chapitre}`);
  // Mots tels qu'écrits dans la question (avec accents) pour les suggestions.
  const ecrits = new Map(String(question || "").split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((w) => [plier(w), w]));
  if (mots[0]) suggestions.push(t.motSens(ecrits.get(mots[0]) || mots[0]));
  if (mots[1]) suggestions.push(t.surTheme(ecrits.get(mots[1]) || mots[1]));
  const versetsTheme = theme && !note && !comparaison ? (theme.versets || []).map((c) => passageDeCode(index, c)).filter(Boolean) : [];
  // 1.4.13 : les contenus de l'application (articles, paroles, prédications…) qui parlent du sujet.
  const motsContenus = theme && !/\s/.test(theme.mot) ? [plier(theme.mot), ...mots.filter((m) => m !== plier(theme.mot))] : mots;
  const trouves = reference ? [] : chercherContenus(contenus, motsContenus, { plier, motif, racine, max: 3 });
  return {
    contenus: trouves,
    question, langue, reference, passage, note, versetsNote, versets: autres, total, premiere, parLivre, mots, ecrits, comparaison, suggestions: suggestions.slice(0, 3),
    intention: comprise.intention, theme: versetsTheme.length ? theme : null, versetsTheme, meilleurChapitre,
    // Sujet du guide : les suites (« Explique plus », « Dans la Nouvelle Alliance ») et « À lire et à faire »
    // suffisent ; pas de suggestions tirées des mots de la question (« sauvés »).
    ...(versetsTheme.length ? { suggestions: [] } : {}),
  };
}

// ── Compréhension de la question (1.4.13) ─────────────────────────────────────────────────────────────
const INTENTIONS = {
  fr: [
    ["ressenti", /\b(je (me sens|suis) (triste|seul|seule|deprime|deprimee|perdu|perdue|fatigue|fatiguee|en colere|malade|angoisse|angoissee|decourage|decouragee)|j ai peur|je doute|j ai du mal|je n arrive pas)/],
    ["pourquoi", /\b(pourquoi|pour quelle raison)\b/],
    ["comment", /\b(comment|que faire|quoi faire|que dois je|qu est ce que je dois|conseil)\b/],
    ["qui", /\bqui (est|etait|sont|etaient|fut)\b/],
    ["definition", /\b(qu est ce qu[e]?|c est quoi|que (veut dire|signifie)|definition|signification)\b/],
  ],
  en: [["pourquoi", /\bwhy\b/], ["comment", /\bhow (do|can|should|to)\b|what should i/], ["qui", /\bwho (is|was|were)\b/], ["definition", /\bwhat (is|does .* mean)\b|meaning of/]],
  es: [["pourquoi", /\bpor que\b/], ["comment", /\bcomo (puedo|debo|se)\b|que hago/], ["qui", /\bquien (es|fue|era)\b/], ["definition", /\bque (es|significa)\b/]],
};

/** Ce que demande la question : { intention, theme } (theme : sujet du guide thématique, français). */
export function comprendre(question, langue = "fr") {
  const q = ` ${plier(question).replace(/[:.,-]/g, " ").replace(/\s+/g, " ")} `;
  const intention = ((INTENTIONS[langue] || INTENTIONS.fr).find(([, re]) => re.test(q)) || ["general"])[0];
  if (langue === "fr" && DETRESSE.test(q)) return { intention: "detresse", theme: null };
  let theme = null;
  let meilleur = 0;
  if (langue === "fr") {
    for (const th of THEMES) {
      let score = 0;
      // Un mot plus long (plus précis) ou une expression comptent plus ; certains mots sont « faibles »
      // (« péché » dans « fumer est-il un péché ? »).
      for (const c of th.cles) if (q.includes(` ${c}`)) score += ((c.trim().includes(" ") ? 3 : 1) + c.trim().length / 5) * (th.faibles?.includes(c) ? 0.3 : 1);
      if (score > meilleur) { meilleur = score; theme = th; }
    }
    // Personnages : le nom entier, écrit avec une majuscule (« Pierre », pas « une pierre » ; « Marie », pas
    // « marié »), ou après « qui est ». Un nom compte plus qu'un thème (« Qui est David ? »).
    const majuscules = new Set(String(question).split(/[^\p{L}]+/u).filter((w) => /^\p{Lu}/u.test(w)).map((w) => plier(w)));
    for (const pe of PERSONNAGES) {
      let score = 0;
      for (const c of pe.cles) {
        if (!q.includes(` ${c} `)) continue;
        const ecrit = c.includes(" ") || c.split(" ").some((w) => majuscules.has(w)) || intention === "qui";
        if (ecrit) score += (c.includes(" ") ? 6 : 4) + c.length / 5;
      }
      if (score > meilleur) { meilleur = score; theme = pe; }
    }
  }
  return { intention, theme };
}

// ── 1.4.37 : retrouver un verset d'après une phrase (« un verset qui dit : n'êtes-vous pas scandalisés ») ──────
const DEMANDES_CITATION = [
  /[«"“]\s*([^»"”]{4,}?)\s*[»"”]/,
  /(?:verset|passage|texte|parole)s?\s+(?:qui\s+(?:dit|disent|dirait|parle\s+de|parlent\s+de)|o[uù]\s+(?:il\s+)?(?:est\s+)?(?:dit|[ée]crit)|disant|avec\s+les\s+mots)\s*(?:que\s+|:\s*)?(.+)$/i,
  /o[uù]\s+(?:est[- ]il|c['’]est|est[- ]ce\s+qu['’]il\s+est|trouve[- ]t[- ]on)\s+(?:[ée]crit\s*)?(?:que\s+|:\s*)?(.+)$/i,
  /(?:cherche|retrouve|trouve)[-\s]?(?:moi\s+)?(?:un|le|ce)\s+(?:verset|passage)\s*:\s*(.+)$/i,
  /(?:dans\s+quel(?:le)?\s+(?:livre|verset|passage|chapitre)|qui\s+a\s+dit)\s+(?:est[- ]il\s+(?:dit|[ée]crit)\s+)?(?:que\s+|:\s*)?(.+)$/i,
];

/** Phrase citée dans une demande de verset, ou null (au moins deux mots). */
export function citationDemandee(question) {
  const brut = String(question || "").trim();
  for (const re of DEMANDES_CITATION) {
    const m = brut.match(re);
    if (!m) continue;
    const phrase = m[1].replace(/\s*(?:etc\.?|…|\.{2,})\s*$/i, "").replace(/[?!.\s]+$/, "").trim();
    if ((phrase.match(/[\p{L}]+/gu) || []).length >= 2) return phrase;
  }
  return null;
}

/** « EPH.2.8-9 » → { v (premier verset), ref « Éphésiens 2:8-9 », texte (tous les versets) } dans l'index, ou null. */
export function passageDeCode(index, code) {
  const m = String(code || "").match(/^([0-9A-Z]{3})\.(\d+)\.(\d+)(?:-(\d+))?$/);
  if (!m) return null;
  const debut = Number(m[3]);
  const fin = m[4] ? Number(m[4]) : debut;
  const vs = [];
  for (let n = debut; n <= fin; n++) {
    const v = versetA(index, m[1], Number(m[2]), n);
    if (v) vs.push(v);
  }
  if (!vs.length) return null;
  return { v: vs[0], ref: `${vs[0].nomLivre} ${m[2]}:${debut}${fin > debut ? `-${fin}` : ""}`, texte: vs.map((v) => v.texte).join(" ") };
}

/**
 * Recommandations sous une réponse : chapitres à lire et actions dans l'application.
 * [{ type: "lire", livre, chapitre, libelle } | { type: "appli", route, libelle, icone }]
 */
const BOUTONS_CONTENUS = {
  article: ["Lire l'article", "article"], paroles: ["Paroles", "musique"], predication: ["Écouter", "ecoute"],
  musique: ["Écouter", "musique"], playlist: ["Écouter", "musique"], film: ["Regarder", "film"],
  verset: ["Verset", "livre"], eglise: ["Lire", "eglise"], faq: ["Aide", "aide"], annonce: ["Annonce", "annonce"],
};
const court = (t, n = 38) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
export function recommandations(r, index = []) {
  const base = recommandationsBase(r, index);
  if (!base.length && (!r || r.mode || r.suite)) return base;
  // 1.4.13 : les contenus de l'application cités dans la réponse (2 au plus), après les chapitres à lire.
  const contenus = (r.contenus || [])
    .filter((x) => BOUTONS_CONTENUS[x.doc.g])
    .slice(0, 2)
    .map((x) => ({ type: "appli", route: x.doc.r, libelle: `${BOUTONS_CONTENUS[x.doc.g][0]} : ${court(x.doc.t)}`, icone: BOUTONS_CONTENUS[x.doc.g][1] }));
  const lire = base.filter((x) => x.type === "lire");
  return [...lire, ...contenus, ...base.filter((x) => x.type !== "lire")].slice(0, lire.length + contenus.length + 4).slice(0, 7);
}
function recommandationsBase(r, index = []) {
  if (!r || r.mode || r.suite) return [];
  const out = [];
  const nomDe = (livre) => index.find((v) => v.livre === livre)?.nomLivre || livre;
  const lire = (livre, chapitre) => {
    if (!out.some((x) => x.type === "lire" && x.livre === livre && x.chapitre === chapitre)) out.push({ type: "lire", livre, chapitre, libelle: `${nomDe(livre)} ${chapitre}` });
  };
  if (r.theme) {
    for (const [livre, chapitre] of r.theme.lire || []) lire(livre, chapitre);
    for (const a of r.theme.appli || []) if (ACTIONS_APPLI[a]) out.push({ type: "appli", ...ACTIONS_APPLI[a] });
    return out.slice(0, 5);
  }
  if (r.passage?.length) {
    out.push({ type: "appli", ...ACTIONS_APPLI.notes });
    return out;
  }
  if (r.meilleurChapitre && r.meilleurChapitre.n >= 2) lire(r.meilleurChapitre.livre, r.meilleurChapitre.chapitre);
  if (r.total > 0 && r.langue === "fr") out.push({ type: "appli", ...ACTIONS_APPLI.concordance });
  if (r.definition) out.push({ type: "appli", ...ACTIONS_APPLI.dictionnaire });
  return out.slice(0, 4);
}

export { MESSAGE_DETRESSE };

// ── Rédaction (1.4.11) ─────────────────────────────────────────────────────────────────────────────────
// L'assistant écrit sa réponse avec ses propres phrases, à partir de ce qu'il a trouvé, et numérote ses
// sources [1], [2]… (versets, dictionnaire, réponse de l'Église). Rien n'est inventé : chaque phrase repose
// sur un verset cité, une définition ou une réponse des responsables.

/** Citation raccourcie d'un verset (coupée à un mot, avec « … »). */
export function citer(texte, max = 170) {
  const t = String(texte || "").replace(/\s+/g, " ").trim().replace(/^[-–\s]+/, "");
  if (t.length <= max) return t.replace(/[,;:]\s*$/, "");
  const coupe = t.slice(0, max);
  return `${coupe.slice(0, Math.max(coupe.lastIndexOf(" "), max - 25)).replace(/[,;:.\s]+$/, "")}…`;
}

/** Une ou deux premières phrases d'une définition du dictionnaire. */
export function resumerDefinition(contenu, max = 220) {
  // Le texte du dictionnaire a parfois des mots collés (« deSalem ») et des renvois coupés (« 20). ») : on les répare.
  const t = String(contenu || "")
    .replace(/\s+/g, " ")
    .replace(/([a-zà-ÿ])([A-ZÀ-Ý])/g, "$1 $2")
    .replace(/\.?\s*\b\d+\)\s*\./g, ".")
    .replace(/\s*\b\d+\)\s*(?=[,;:])/g, "")
    .replace(/\(\s*\)/g, "")
    .trim();
  if (t.length <= max) return t;
  const phrases = t.match(/[^.!?]+[.!?]+(\s|$)/g) || [t];
  let out = "";
  for (const ph of phrases) {
    if ((out + ph).length > max && out) break;
    out += ph;
  }
  return out.length > max ? citer(out, max) : out.trim();
}

const choisir = (graine, liste) => liste[Math.abs([...String(graine)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)) % liste.length];
const refDe = (v) => `${v.nomLivre} ${v.chapitre}:${v.verset}`;

const PHRASES = {
  fr: {
    eglise: (g) => choisir(g, ["Selon l'Église Chay, ", "Voici ce qu'enseigne l'Église Chay : ", "D'après les responsables de l'Église Chay, "]),
    confirme: (g) => choisir(g, ["La Bible le dit en", "On le lit en", "C'est ce que rapporte"]),
    passageUn: (r) => `Voici ce que dit ${r} :`,
    passagePlus: (r, n) => `Voici ${r} (${n} versets). Il commence ainsi :`,
    contexte: (livre, ch) => `Ce passage est tiré de ${livre}, chapitre ${ch}.`,
    compte: (mot, n, livres) => `« ${mot} » apparaît dans ${n} verset${n > 1 ? "s" : ""} de la Bible${livres ? `, surtout dans ${livres}` : ""}.`,
    theme: (mot, n, livres) => `La Bible parle de « ${mot} » dans ${n} verset${n > 1 ? "s" : ""}${livres ? `, en particulier dans ${livres}` : ""}.`,
    premiere: (r) => `La première mention se trouve en ${r} :`,
    exemple: (g, r) => choisir(g, [`Par exemple, en ${r} :`, `On lit ainsi en ${r} :`, `Ainsi, ${r} dit :`]),
    ajoute: (r) => choisir(r, [`${r} ajoute :`, `Plus loin, ${r} précise :`, `Et en ${r} :`]),
    dico: (mot) => `Le dictionnaire biblique de Westphal ${choisir(mot, ["le présente ainsi", "en donne cette définition", "l'explique ainsi"])} :`,
    compIntro: (a) => `Voici ce que la Bible dit de ${a}.`,
    compTerme: (mot, n, livres, r) => `« ${mot} » apparaît dans ${n} verset${n > 1 ? "s" : ""}${livres ? `, surtout dans ${livres}` : ""}${r ? `. Par exemple, en ${r} :` : "."}`,
    compEnsemble: (n, r) => `Les deux sont réunis dans ${n} verset${n > 1 ? "s" : ""}${r ? `, comme en ${r} :` : "."}`,
    compAucun: "La Bible ne les réunit dans aucun verset.",
    de: (m) => `« ${m} »`,
    et: " et ",
    rien: "Je n'ai rien trouvé dans la Bible sur cette question. Essayez avec un autre mot, un nom ou une référence (par exemple Jean 3:16).",
    srcDico: (mot) => `Dictionnaire biblique Westphal, « ${mot} »`,
    srcEglise: "Réponse de l'Église Chay",
    srcConc: (mot, n) => `Concordance (Louis Segond) : « ${mot} », ${n} verset${n > 1 ? "s" : ""}`,
    avant: (r) => `Juste avant, en ${r} :`,
    apres: (r) => `Et juste après, en ${r} :`,
    rejoint: (r) => `Ce passage rejoint ${r} :`,
    rejointAussi: (r) => `On peut aussi lire ${r} :`,
    srcCroisee: (r) => `${r} (LSG) · référence croisée`,
    dicoPassage: (mot) => `Un mot du passage, « ${mot} », est expliqué ainsi par le dictionnaire de Westphal :`,
    suitePassage: (r) => `Voici la suite, ${r} :`,
    finChapitre: "C'est la fin du chapitre. Vous pouvez ouvrir le chapitre suivant dans la Bible.",
    alliance: (nt, mot, n, livres) => `Dans ${nt ? "la Nouvelle" : "l'Ancienne"} Alliance, « ${mot} » revient dans ${n} verset${n > 1 ? "s" : ""}${livres ? `, surtout dans ${livres}` : ""}.`,
    allianceRien: (nt, mot) => `« ${mot} » n'apparaît pas dans ${nt ? "la Nouvelle" : "l'Ancienne"} Alliance.`,
    plus: (mot) => `Voici d'autres passages sur « ${mot} ».`,
    autre: (r) => `Voici un autre verset, ${r} :`,
    plusRien: "Je n'ai pas d'autre verset à vous proposer sur ce sujet.",
    accroche: (intention, g, mot) => ({
      pourquoi: choisir(g, ["C'est une question essentielle.", "Bonne question, et la Bible y répond clairement.", "La Bible donne la raison."]),
      comment: choisir(g, ["Voici comment la Bible nous guide.", "La Bible donne des repères concrets.", "Bonne question : voici ce que la Bible conseille."]),
      definition: choisir(g, [`Voici ce que veut dire « ${mot} » dans la Bible.`, "En quelques mots :", "Voici l'essentiel."]),
      qui: `Voici ce que la Bible nous apprend.`,
      // Un robot ne remplace pas une écoute : il renvoie aux versets et à un responsable de l'Église.
      ressenti: "Je ne suis qu'un programme et je ne peux pas vous écouter ; parlez-en à un responsable de l'Église. Voici ce que dit la Bible sur ce sujet.",
    }[intention] || choisir(g, ["Voici ce que la Bible en dit.", "Bonne question.", "Voici l'essentiel."])),
    accrocheMot: (intention, g, mot, nom) => (intention === "qui" || nom
      ? choisir(g, [`Voici ce que la Bible nous apprend sur ${mot}.`, `${mot} est un personnage de la Bible ; voici l'essentiel.`, `Parlons de ${mot}.`])
      : intention === "definition"
        ? `Voici ce que veut dire « ${mot} » dans la Bible.`
        : choisir(g, [`Voici ce que j'ai trouvé dans la Bible sur « ${mot} ».`, `La Bible parle de « ${mot} » ; voici les passages les plus clairs.`, `Sur « ${mot} », voici ce que dit la Bible.`])),
    cite: (i, g, r) => [choisir(g, [`La Bible le dit en ${r} :`, `On le lit en ${r} :`, `Comme l'écrit ${r} :`]), choisir(g + r, [`${r} ajoute :`, `Et en ${r} :`, `On lit aussi en ${r} :`]), `Enfin, ${r} :`][Math.min(i, 2)],
    accrochePersonne: (g, mot) => choisir(g + mot, [`Voici ce que la Bible nous apprend sur ${mot}.`, `Parlons de ${mot}.`, `Voici l'essentiel sur ${mot}.`]),
    concretement: "Concrètement :",
    enTout: (mot, n, livres) => `En tout, « ${mot} » revient dans ${n} verset${n > 1 ? "s" : ""}${livres ? `, surtout dans ${livres}` : ""}.`,
    lireChapitre: (c) => `Pour aller plus loin, lisez ${c}, le chapitre qui en parle le plus.`,
    srcGuide: (mot) => `Guide thématique de l'assistant, « ${mot} »`,
    titreContenu: (t) => `« ${t} »`,
    appli: (lib, titre, extrait) => `Dans l'application, ${lib} « ${titre} » en parle${extrait ? " :" : "."}`,
    appliAussi: (liste) => `Voir aussi ${liste}.`,
    srcAppli: (lib, titre) => `Application Chay, ${lib} « ${titre} »`,
    lire: "À lire et à faire",
    version: "LSG",
  },
  en: {
    eglise: (g) => choisir(g, ["According to Chay Church, ", "Chay Church teaches that ", "Chay Church's leaders explain: "]),
    confirme: (g) => choisir(g, ["The Bible says so in", "We read it in", "This is what is recorded in"]),
    passageUn: (r) => `Here is what ${r} says:`,
    passagePlus: (r, n) => `Here is ${r} (${n} verses). It begins:`,
    contexte: (livre, ch) => `This passage is taken from ${livre}, chapter ${ch}.`,
    compte: (mot, n, livres) => `“${mot}” appears in ${n} verse${n > 1 ? "s" : ""} of the Bible${livres ? `, mostly in ${livres}` : ""}.`,
    theme: (mot, n, livres) => `The Bible speaks about “${mot}” in ${n} verse${n > 1 ? "s" : ""}${livres ? `, especially in ${livres}` : ""}.`,
    premiere: (r) => `It is first mentioned in ${r}:`,
    exemple: (g, r) => `${choisir(g, ["For example,", "For instance,", "Notably,"])} ${r} says:`,
    ajoute: (r) => choisir(r, [`${r} adds:`, `Later, ${r} says:`, `And in ${r}:`]),
    dico: () => "A Bible dictionary explains:",
    compIntro: (a) => `Here is what the Bible says about ${a}.`,
    compTerme: (mot, n, livres, r) => `“${mot}” appears in ${n} verse${n > 1 ? "s" : ""}${livres ? `, mostly in ${livres}` : ""}${r ? `. For example, ${r}:` : "."}`,
    compEnsemble: (n, r) => `Both appear together in ${n} verse${n > 1 ? "s" : ""}${r ? `, such as ${r}:` : "."}`,
    compAucun: "The Bible never mentions them in the same verse.",
    de: (m) => `“${m}”`,
    et: " and ",
    rien: "I found nothing in the Bible for this question. Try another word, a name or a reference (e.g. John 3:16).",
    srcDico: (mot) => `Westphal Bible dictionary, “${mot}”`,
    srcEglise: "Answer from Chay Church",
    srcConc: (mot, n) => `Concordance: “${mot}”, ${n} verse${n > 1 ? "s" : ""}`,
    avant: (r) => `Just before, in ${r}:`,
    apres: (r) => `And just after, in ${r}:`,
    rejoint: (r) => `This passage echoes ${r}:`,
    rejointAussi: (r) => `See also ${r}:`,
    srcCroisee: (r) => `${r} (KJV) · cross-reference`,
    dicoPassage: (mot) => `A word of the passage, “${mot}”, is explained this way:`,
    suitePassage: (r) => `Here is what follows, ${r}:`,
    finChapitre: "This is the end of the chapter. You can open the next chapter in the Bible.",
    alliance: (nt, mot, n, livres) => `In the ${nt ? "New" : "Old"} Covenant, “${mot}” appears in ${n} verse${n > 1 ? "s" : ""}${livres ? `, mostly in ${livres}` : ""}.`,
    allianceRien: (nt, mot) => `“${mot}” does not appear in the ${nt ? "New" : "Old"} Covenant.`,
    plus: (mot) => `Here are more passages about “${mot}”.`,
    autre: (r) => `Here is another verse, ${r}:`,
    plusRien: "I have no other verse to suggest on this topic.",
    accroche: (intention, g) => ({ pourquoi: "That is an essential question.", comment: "Here is how the Bible guides us.", ressenti: "I am only a program and cannot listen to you; please talk to a Church leader. Here is what the Bible says." }[intention] || "Here is what the Bible says."),
    accrocheMot: (intention, g, mot, nom) => (intention === "qui" || nom ? `Here is what the Bible teaches about ${mot}.` : intention === "definition" ? `Here is what “${mot}” means in the Bible.` : choisir(g, [`Here is what I found in the Bible about “${mot}”.`, `On “${mot}”, here is what the Bible says.`])),
    cite: (i, g, r) => [`The Bible says in ${r}:`, `${r} adds:`, `Finally, ${r}:`][Math.min(i, 2)],
    accrochePersonne: (g, mot) => `Here is what the Bible teaches about ${mot}.`,
    concretement: "In practice:",
    enTout: (mot, n, livres) => `In all, “${mot}” appears in ${n} verse${n > 1 ? "s" : ""}${livres ? `, mostly in ${livres}` : ""}.`,
    lireChapitre: (c) => `To go further, read ${c}, the chapter that speaks about it most.`,
    srcGuide: (mot) => `Assistant's topic guide, “${mot}”`,
    titreContenu: (t) => `“${t}”`,
    appli: (lib, titre, extrait) => `In the app, ${lib} “${titre}” talks about it${extrait ? ":" : "."}`,
    appliAussi: (liste) => `See also ${liste}.`,
    srcAppli: (lib, titre) => `Chay app, ${lib} “${titre}”`,
    lire: "Read and do",
    version: "KJV",
  },
  es: {
    eglise: (g) => choisir(g, ["Según la Iglesia Chay, ", "La Iglesia Chay enseña que ", "Los responsables de la Iglesia Chay explican: "]),
    confirme: (g) => choisir(g, ["La Biblia lo dice en", "Lo leemos en", "Así lo relata"]),
    passageUn: (r) => `Esto es lo que dice ${r}:`,
    passagePlus: (r, n) => `Aquí está ${r} (${n} versículos). Comienza así:`,
    contexte: (livre, ch) => `Este pasaje está tomado de ${livre}, capítulo ${ch}.`,
    compte: (mot, n, livres) => `«${mot}» aparece en ${n} versículo${n > 1 ? "s" : ""} de la Biblia${livres ? `, sobre todo en ${livres}` : ""}.`,
    theme: (mot, n, livres) => `La Biblia habla de «${mot}» en ${n} versículo${n > 1 ? "s" : ""}${livres ? `, en particular en ${livres}` : ""}.`,
    premiere: (r) => `La primera mención está en ${r}:`,
    exemple: (g, r) => `${choisir(g, ["Por ejemplo,", "Así,", "Entre otros,"])} ${r} dice:`,
    ajoute: (r) => choisir(r, [`${r} añade:`, `Más adelante, ${r} dice:`, `Y en ${r}:`]),
    dico: () => "Un diccionario bíblico explica:",
    compIntro: (a) => `Esto es lo que dice la Biblia sobre ${a}.`,
    compTerme: (mot, n, livres, r) => `«${mot}» aparece en ${n} versículo${n > 1 ? "s" : ""}${livres ? `, sobre todo en ${livres}` : ""}${r ? `. Por ejemplo, en ${r}:` : "."}`,
    compEnsemble: (n, r) => `Ambos aparecen juntos en ${n} versículo${n > 1 ? "s" : ""}${r ? `, como en ${r}:` : "."}`,
    compAucun: "La Biblia no los menciona en el mismo versículo.",
    de: (m) => `«${m}»`,
    et: " y ",
    rien: "No encontré nada en la Biblia para esta pregunta. Prueba con otra palabra, un nombre o una referencia (ej. Juan 3:16).",
    srcDico: (mot) => `Diccionario bíblico Westphal, «${mot}»`,
    srcEglise: "Respuesta de la Iglesia Chay",
    srcConc: (mot, n) => `Concordancia: «${mot}», ${n} versículo${n > 1 ? "s" : ""}`,
    avant: (r) => `Justo antes, en ${r}:`,
    apres: (r) => `Y justo después, en ${r}:`,
    rejoint: (r) => `Este pasaje se relaciona con ${r}:`,
    rejointAussi: (r) => `Véase también ${r}:`,
    srcCroisee: (r) => `${r} (RV1909) · referencia cruzada`,
    dicoPassage: (mot) => `Una palabra del pasaje, «${mot}», se explica así:`,
    suitePassage: (r) => `Esto es lo que sigue, ${r}:`,
    finChapitre: "Es el final del capítulo. Puedes abrir el capítulo siguiente en la Biblia.",
    alliance: (nt, mot, n, livres) => `En el ${nt ? "Nuevo" : "Antiguo"} Pacto, «${mot}» aparece en ${n} versículo${n > 1 ? "s" : ""}${livres ? `, sobre todo en ${livres}` : ""}.`,
    allianceRien: (nt, mot) => `«${mot}» no aparece en el ${nt ? "Nuevo" : "Antiguo"} Pacto.`,
    plus: (mot) => `Aquí hay otros pasajes sobre «${mot}».`,
    autre: (r) => `Aquí hay otro versículo, ${r}:`,
    plusRien: "No tengo otro versículo que proponer sobre este tema.",
    accroche: (intention, g) => ({ pourquoi: "Es una pregunta esencial.", comment: "Así nos guía la Biblia.", ressenti: "Solo soy un programa y no puedo escucharte; habla con un responsable de la Iglesia. Esto dice la Biblia." }[intention] || "Esto es lo que dice la Biblia."),
    accrocheMot: (intention, g, mot, nom) => (intention === "qui" || nom ? `Esto es lo que la Biblia enseña sobre ${mot}.` : intention === "definition" ? `Esto es lo que significa «${mot}» en la Biblia.` : choisir(g, [`Esto es lo que encontré en la Biblia sobre «${mot}».`, `Sobre «${mot}», esto dice la Biblia.`])),
    cite: (i, g, r) => [`La Biblia lo dice en ${r}:`, `${r} añade:`, `Por último, ${r}:`][Math.min(i, 2)],
    accrochePersonne: (g, mot) => `Esto es lo que la Biblia enseña sobre ${mot}.`,
    concretement: "En la práctica:",
    enTout: (mot, n, livres) => `En total, «${mot}» aparece en ${n} versículo${n > 1 ? "s" : ""}${livres ? `, sobre todo en ${livres}` : ""}.`,
    lireChapitre: (c) => `Para ir más lejos, lee ${c}, el capítulo que más habla de ello.`,
    srcGuide: (mot) => `Guía temática del asistente, «${mot}»`,
    titreContenu: (t) => `«${t}»`,
    appli: (lib, titre, extrait) => `En la aplicación, ${lib} «${titre}» habla de ello${extrait ? ":" : "."}`,
    appliAussi: (liste) => `Vea también ${liste}.`,
    srcAppli: (lib, titre) => `Aplicación Chay, ${lib} «${titre}»`,
    lire: "Leer y hacer",
    version: "RV1909",
  },
};

// ── Concordance (1.4.12) ──────────────────────────────────────────────────────────────────────────────
// Index de la concordance (public/data/concordance/concordance-fr.json : { books, verses, index }) : le mot
// exact (avec ses accents) et les versets qui le contiennent. Clés regroupées sans accents, calculé une fois.
const clesPliees = new WeakMap();
/**
 * Compte d'un mot dans la concordance : { mot, total, parLivre: [{ nomLivre, n }] } (livres du plus au moins
 * fréquent), ou null si le mot n'y est pas. `mot` est le mot tel que la Bible l'écrit (« grace » → « grâce »).
 */
export function compterConcordance(conc, motCle, alliance = null) {
  if (!conc?.index || !Array.isArray(conc.verses) || !motCle) return null;
  let carte = clesPliees.get(conc);
  if (!carte) {
    carte = new Map();
    for (const k of Object.keys(conc.index)) {
      const p = plier(k);
      if (!carte.has(p)) carte.set(p, []);
      carte.get(p).push(k);
    }
    clesPliees.set(conc, carte);
  }
  const cles = carte.get(plier(motCle));
  if (!cles?.length) return null;
  const versets = new Set();
  const garder = alliance ? (i) => (alliance === "nt") === LIVRES_NT.has(conc.books?.[conc.verses[i]?.[0]]?.id) : () => true;
  for (const k of cles) for (const i of conc.index[k] || []) if (garder(i)) versets.add(i);
  if (!versets.size) return null;
  const parLivre = new Map();
  for (const i of versets) {
    const b = conc.verses[i]?.[0];
    parLivre.set(b, (parLivre.get(b) || 0) + 1);
  }
  // Le mot affiché : la clé la plus fréquente (« grâce » plutôt que « Grâce »).
  const mot = [...cles].sort((a, b) => (conc.index[b]?.length || 0) - (conc.index[a]?.length || 0))[0];
  return {
    mot,
    total: versets.size,
    parLivre: [...parLivre.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([b, n]) => ({ nomLivre: conc.books?.[b]?.name || "", n }))
      .filter((x) => x.nomLivre),
  };
}

/** Comptes de la concordance pour les mots-clés : { motPlie: compte } (seulement ceux trouvés). */
export function concordancePour(conc, mots, alliance = null) {
  const out = {};
  for (const m of (mots || []).slice(0, 3)) {
    const c = compterConcordance(conc, m, alliance);
    if (c) out[plier(m)] = c;
  }
  return out;
}

const concordanceDe = (r, m) => (m && r.concordance ? r.concordance[plier(m)] || null : null);

/** Liste lisible : « Hébreux, Genèse et Psaumes ». */
function enumerer(noms, et) {
  if (noms.length <= 1) return noms.join("");
  return `${noms.slice(0, -1).join(", ")}${et}${noms[noms.length - 1]}`;
}

/**
 * Rédige la réponse. `r` = résultat de repondre(), `definition` = { mot, titre, contenu } ou null.
 * Renvoie { paragraphes: [[morceau]], sources: [{ n, type: "verset"|"dico"|"eglise"|"concordance", libelle, verset? }] }
 * 1.4.12 : `r.concordance` (concordancePour) donne le compte exact des mots, cité comme source.
 * où un morceau est un texte, une citation { citation } ou un renvoi { source: n }.
 */
export function rediger(r, definition = null) {
  const L = PHRASES[r.langue] || PHRASES.fr;
  const g = r.question || "";
  const sources = [];
  const source = (type, libelle, verset, route) => {
    const deja = sources.find((x) => x.libelle === libelle);
    if (deja) return deja.n;
    sources.push({ n: sources.length + 1, type, libelle, verset, ...(route ? { route } : {}) });
    return sources.length;
  };
  const srcVerset = (v) => source("verset", `${refDe(v)} (${L.version})`, v);
  const paragraphes = [];

  // 1.4.13 : question de suite (« explique plus », « dans la Nouvelle Alliance », « un autre verset »).
  if (r.suite) {
    const t = r.suite.type;
    const motBase = r.mots?.[0] ? (r.ecrits?.get?.(r.mots[0]) || r.mots[0]) : "";
    if (t === "passage" && r.passage.length) {
      const v0 = r.passage[0];
      const ref = r.passage.length === 1 ? refDe(v0) : `${refDe(v0)}-${r.passage[r.passage.length - 1].verset}`;
      paragraphes.push([L.suitePassage(ref), " ", { citation: citer(r.passage.map((v) => v.texte).join(" "), 420) }, { source: srcVerset(v0) }]);
    } else if (t === "fin") {
      paragraphes.push([L.finChapitre]);
    } else if (t === "nt" || t === "at") {
      const nt = t === "nt";
      const cc = concordanceDe(r, r.mots?.[0]);
      const total = cc ? cc.total : r.total;
      if (!total) paragraphes.push([L.allianceRien(nt, cc ? cc.mot : motBase)]);
      else {
        const livres = enumerer((cc ? cc.parLivre : r.parLivre).slice(0, 3).map((b) => b.nomLivre), L.et);
        const p = [L.alliance(nt, cc ? cc.mot : motBase, total, livres)];
        if (cc) p.push({ source: source("concordance", L.srcConc(cc.mot, cc.total)) });
        r.versets.slice(0, 2).forEach((v, i) => {
          p.push(" ", i === 0 ? L.exemple(g, refDe(v)) : L.ajoute(refDe(v)), " ", { citation: citer(v.texte) }, { source: srcVerset(v) });
        });
        paragraphes.push(p);
      }
    } else if (!r.versets.length) {
      paragraphes.push([L.plusRien]);
    } else if (t === "autre") {
      const v = r.versets[0];
      paragraphes.push([L.autre(refDe(v)), " ", { citation: citer(v.texte) }, { source: srcVerset(v) }]);
    } else {
      const p = [L.plus(motBase)];
      r.versets.slice(0, 3).forEach((v, i) => {
        p.push(" ", i === 0 ? L.exemple(g, refDe(v)) : L.ajoute(refDe(v)), " ", { citation: citer(v.texte) }, { source: srcVerset(v) });
      });
      paragraphes.push(p);
    }
    if (definition && t === "plus") {
      paragraphes.push([L.dico(definition.mot), " ", resumerDefinition(definition.contenu), { source: source("dico", L.srcDico(definition.mot)) }]);
    }
    return { paragraphes, sources };
  }

  // 1.4.37 : verset retrouvé d'après une phrase : le plus proche, puis les autres.
  if (r.citation && r.versets.length) {
    const [v0, ...autres] = r.versets;
    paragraphes.push([`Le verset le plus proche de « ${r.citation.phrase} » : ${refDe(v0)}.`, " ", { citation: citer(v0.texte, 420) }, { source: srcVerset(v0) }]);
    if (autres.length) {
      const p = ["Autres versets proches :"];
      autres.slice(0, 3).forEach((v) => p.push(" ", `${refDe(v)}`, " ", { citation: citer(v.texte) }, { source: srcVerset(v) }));
      paragraphes.push(p);
    }
    return { paragraphes, sources };
  }

  // 1. Réponse des responsables, appuyée par ses versets.
  if (r.note) {
    const n = source("eglise", L.srcEglise);
    const p = [L.eglise(g) + String(r.note.reponse || "").trim(), { source: n }];
    const v = r.versetsNote[0];
    if (v) p.push(` ${L.confirme(g)} ${refDe(v)}${r.langue === "fr" ? " :" : ":"} `, { citation: citer(v.texte) }, { source: srcVerset(v) });
    paragraphes.push(p);
  }

  // 2. Une référence : le passage, avec son contexte.
  if (r.passage.length) {
    const v0 = r.passage[0];
    const ref = r.passage.length === 1 ? refDe(v0) : `${v0.nomLivre} ${v0.chapitre}:${v0.verset}-${r.passage[r.passage.length - 1].verset}`;
    paragraphes.push([
      r.passage.length === 1 ? L.passageUn(ref) : L.passagePlus(ref, r.passage.length), " ",
      { citation: citer(r.passage.map((v) => v.texte).join(" "), 420) }, { source: srcVerset(v0) },
    ]);
    // 1.4.13 : contexte (verset juste avant et juste après) et références croisées.
    const vN = r.passage[r.passage.length - 1];
    if (r.avant) paragraphes.push([L.contexte(v0.nomLivre, v0.chapitre), " ", L.avant(refDe(r.avant)), " ", { citation: citer(r.avant.texte) }, { source: srcVerset(r.avant) }]);
    else paragraphes.push([L.contexte(v0.nomLivre, v0.chapitre)]);
    if (r.apres && refDe(r.apres) !== refDe(vN)) paragraphes[paragraphes.length - 1].push(" ", L.apres(refDe(r.apres)), " ", { citation: citer(r.apres.texte) }, { source: srcVerset(r.apres) });
    (r.croisees || []).slice(0, 2).forEach((v, i) => {
      paragraphes.push([(i === 0 ? L.rejoint : L.rejointAussi)(refDe(v)), " ", { citation: citer(v.texte) }, { source: source("verset", L.srcCroisee(refDe(v)), v) }]);
    });
  }

  // 3a. Comparaison : un portrait de chaque mot, puis les versets qui les réunissent.
  if (r.comparaison) {
    // Le mot avec ses accents tel que la Bible l'écrit (« grace » tapé sans accent → « grâce »).
    const nom = (m) => {
      const ex = r.comparaison.termes.find((c) => c.mot === m)?.exemple;
      const dansBible = ex && ex.texte.split(/[^\p{L}]+/u).find((w) => plier(w) === m);
      return dansBible ? dansBible.toLowerCase() : r.ecrits?.get?.(m) || m;
    };
    paragraphes.push([L.compIntro(enumerer(r.comparaison.termes.map((c) => L.de(nom(c.mot))), L.et))]);
    for (const c of r.comparaison.termes) {
      // 1.4.12 : la concordance donne le compte exact du mot (et le renvoi vers elle).
      const cc = concordanceDe(r, c.mot);
      const livres = enumerer((cc ? cc.parLivre : c.parLivre).slice(0, 2).map((b) => b.nomLivre), L.et);
      const p = cc
        ? [L.compTerme(cc.mot, cc.total, livres, null), { source: source("concordance", L.srcConc(cc.mot, cc.total)) }, ...(c.exemple ? [" ", L.exemple(g + c.mot, refDe(c.exemple))] : [])]
        : [L.compTerme(nom(c.mot), c.total, livres, c.exemple && refDe(c.exemple))];
      if (c.exemple) p.push(" ", { citation: citer(c.exemple.texte) }, { source: srcVerset(c.exemple) });
      paragraphes.push(p);
    }
    const e = r.comparaison.ensemble;
    const v = e.versets[0];
    paragraphes.push(e.total ? [L.compEnsemble(e.total, v && refDe(v)), ...(v ? [" ", { citation: citer(v.texte) }, { source: srcVerset(v) }] : [])] : [L.compAucun]);
  }

  // 3. 1.4.13 : un sujet du guide thématique : d'abord la réponse (« En bref »), puis la Bible, puis quoi faire.
  if (r.theme && !r.comparaison && !r.passage.length && !r.note) {
    const th = r.theme;
    paragraphes.push([th.personne ? L.accrochePersonne(g, th.mot) : L.accroche(r.intention, g, th.mot), " ", th.resume, { source: source("guide", L.srcGuide(th.mot)) }]);
    if (r.intention === "pourquoi" && th.pourquoi) paragraphes.push([th.pourquoi]);
    if (r.intention === "comment" && th.comment) paragraphes.push([th.comment]);
    const p = [];
    r.versetsTheme.slice(0, 3).forEach((x, i) => {
      if (i) p.push(" ");
      p.push(L.cite(i, g, x.ref), " ", { citation: citer(x.texte, 220) }, { source: source("verset", `${x.ref} (${L.version})`, x.v) });
    });
    if (p.length) paragraphes.push(p);
    if (th.pratique) paragraphes.push([L.concretement, " ", r.langue === "fr" ? th.pratique.charAt(0).toLowerCase() + th.pratique.slice(1) : th.pratique]);
    // Le compte exact du mot du sujet (pas pour un sujet en plusieurs mots, comme « lire la Bible »).
    const cc = /\s/.test(th.mot) ? null : concordanceDe(r, plier(th.mot));
    const motConc = th.personne ? th.mot : cc?.mot; // un nom garde sa majuscule (« Moïse »)
    if (cc && cc.total >= 3) paragraphes.push([L.enTout(motConc, cc.total, enumerer(cc.parLivre.slice(0, 2).map((b) => b.nomLivre), L.et)), { source: source("concordance", L.srcConc(motConc, cc.total)) }]);
  } else if (!r.comparaison && !r.passage.length && r.total > 0 && r.mots.length) {
    // 3b. Un mot ou un nom : on montre qu'on a compris la question, puis le dictionnaire (qui / définition),
    // les versets, le compte exact (concordance) et le chapitre à lire.
    const cc = concordanceDe(r, r.mots[0]);
    const mot = r.ecrits?.get?.(r.mots[0]) || r.mots[0];
    const nomPropre = /^\p{Lu}/u.test(mot) || r.parLivre.length <= 4;
    const affiche = nomPropre ? mot : (cc ? cc.mot : mot);
    if (!r.note) paragraphes.push([L.accrocheMot(r.intention, g, affiche, nomPropre)]); // après une fiche de l'Église : pas de nouvelle introduction
    if (definition && (r.intention === "qui" || r.intention === "definition" || nomPropre)) {
      paragraphes.push([L.dico(definition.mot), " ", resumerDefinition(definition.contenu), { source: source("dico", L.srcDico(definition.mot)) }]);
      definition = null;
    }
    const p = [];
    const deja = new Set(r.versetsNote.map((v) => refDe(v)));
    const choisis = [];
    if (nomPropre && r.premiere && !deja.has(refDe(r.premiere))) choisis.push(["premiere", r.premiere]);
    for (const v of r.versets) {
      if (choisis.length >= 3) break;
      if (!choisis.some(([, x]) => refDe(x) === refDe(v)) && !deja.has(refDe(v))) choisis.push(["autre", v]);
    }
    choisis.forEach(([genre, v], i) => {
      const intro = genre === "premiere" ? L.premiere(refDe(v)) : i === 0 ? L.exemple(g, refDe(v)) : i === 1 ? L.ajoute(refDe(v)) : L.cite(2, g, refDe(v));
      if (i) p.push(" ");
      p.push(intro, " ", { citation: citer(v.texte) }, { source: srcVerset(v) });
    });
    if (p.length) paragraphes.push(p);
    const livres = enumerer((cc ? cc.parLivre : r.parLivre).slice(0, 3).map((b) => b.nomLivre), L.et);
    const total = cc ? cc.total : r.total;
    const fin = [L.enTout(affiche, total, livres)];
    if (cc) fin.push({ source: source("concordance", L.srcConc(affiche, cc.total)) });
    if (r.meilleurChapitre && r.meilleurChapitre.n >= 2) fin.push(" ", L.lireChapitre(`${r.meilleurChapitre.nomLivre} ${r.meilleurChapitre.chapitre}`));
    paragraphes.push(fin);
  }
  if (definition && !r.comparaison && !(r.theme && !r.passage.length && !r.note)) {
    const intro = r.passage.length ? L.dicoPassage(definition.mot) : L.dico(definition.mot);
    paragraphes.push([intro, " ", resumerDefinition(definition.contenu), { source: source("dico", L.srcDico(definition.mot)) }]);
  }

  // 1.4.13 : documents de l'Église (Admin › Assistant › Documents) : leurs phrases complètent la réponse, juste
  // après l'introduction, sans citer le document (`r.enseignement`, trouvé par le serveur).
  const enseignement = (r.enseignement || []).map((x) => String(x).trim()).filter(Boolean);
  if (enseignement.length && !r.suite) paragraphes.splice(Math.min(1, paragraphes.length), 0, [enseignement.join(" ")]);

  // 1.4.13 : ce que disent les contenus de l'application (articles, paroles des chants, prédications…).
  if (r.contenus?.length) {
    const lib = (x) => libelleDe(x.doc, r.langue);
    const srcC = (x) => source("appli", L.srcAppli(lib(x), x.doc.t), undefined, x.doc.r);
    const [a, ...b] = r.contenus;
    const extrait = a.extrait && plier(a.extrait) !== plier(a.doc.t) ? a.extrait : "";
    const p = [L.appli(lib(a), a.doc.t, !!extrait)];
    if (extrait) p.push(" ", { citation: citer(extrait, 220) });
    p.push({ source: srcC(a) });
    if (b.length) p.push(" ", L.appliAussi(enumerer(b.map((x) => `${lib(x)} ${L.titreContenu(x.doc.t)}`), L.et)), ...b.map((x) => ({ source: srcC(x) })));
    paragraphes.push(p);
  }

  if (!paragraphes.length) paragraphes.push([L.rien]);
  return { paragraphes, sources };
}

// ── Conversation, passages expliqués, partage (1.4.13) ───────────────────────────────────────────────────
const cleV = (v) => `${v.livre}.${v.chapitre}.${v.verset}`;
const cartes = new WeakMap();
function carte(index) {
  let c = cartes.get(index);
  if (!c) {
    const versets = new Map();
    const rangs = new Map();
    const livres = [];
    for (const v of index) {
      versets.set(cleV(v), v);
      if (!rangs.has(v.livre)) { rangs.set(v.livre, rangs.size + 1); livres.push(v.livre); }
    }
    c = { versets, rangs, livres };
    cartes.set(index, c);
  }
  return c;
}
/** Rang canonique (1 = Genèse … 66 = Apocalypse) d'un livre de l'index. */
export const rangDe = (index, livre) => carte(index).rangs.get(livre) || null;
export const versetA = (index, livre, chapitre, verset) => carte(index).versets.get(`${livre}.${chapitre}.${verset}`) || null;

/** Verset juste avant et juste après un passage (dans le même chapitre), ou null. */
export function contextePassage(index, passage) {
  if (!passage?.length) return { avant: null, apres: null };
  const a = passage[0];
  const z = passage[passage.length - 1];
  return { avant: versetA(index, a.livre, a.chapitre, a.verset - 1), apres: versetA(index, z.livre, z.chapitre, z.verset + 1) };
}

/** Références croisées (lireReference : { b, c, v }) → premiers versets dans l'index (`max` au plus, sans doublon). */
export function versetsCroises(index, refs, max = 2) {
  const { livres } = carte(index);
  const out = [];
  for (const r of refs || []) {
    const v = versetA(index, livres[r.b - 1], r.c, r.v);
    if (v && !out.some((x) => cleV(x) === cleV(v))) out.push(v);
    if (out.length >= max) break;
  }
  return out;
}

const NOMS_DIVINS = new Set(["dieu", "eternel", "seigneur", "christ", "jesus", "esprit", "fils", "pere", "god", "lord", "jesus", "spirit", "father", "son", "dios", "senor", "jehova", "espiritu", "padre", "hijo"]);
/** Noms propres d'un passage à chercher dans le dictionnaire (les plus rares d'abord ; pas les noms de Dieu). */
export function motsDuPassage(passage, langue = "fr", frequence = () => 0) {
  const vides = VIDES[langue] || VIDES.fr;
  const vus = new Set();
  const mots = [];
  for (const v of passage || []) {
    for (const w of String(v.texte).split(/[^\p{L}]+/u)) {
      const p = plier(w);
      if (p.length < 4 || vides.has(p) || vus.has(p)) continue;
      vus.add(p);
      mots.push({ p, n: frequence(p), nom: /^\p{Lu}/u.test(w) && w !== String(v.texte).trim().split(/\s/)[0] });
    }
  }
  // Les noms propres peu courants d'abord (Nicodème, Moïse ; pas Dieu ni Fils), puis les mots rares.
  // Seulement les noms propres peu courants (Nicodème, Moïse ; pas Dieu ni Fils) : les définitions des mots
  // ordinaires (« unique ») parlent rarement du passage.
  return mots.filter((m) => m.nom && m.n > 0 && m.n < 1000 && !NOMS_DIVINS.has(m.p)).sort((x, y) => x.n - y.n).map((m) => m.p).slice(0, 6);
}

// Questions de suite : courtes, sans nouveau sujet.
const SUITES = {
  // Reconnaissance de ce que tape l'utilisateur : l'ancienne formulation est encore comprise (réponses : « Alliance »).
  fr: { nt: /nouveau testament|nouvelle alliance/, at: /ancien testament|ancienne alliance/, autre: /autres? (verset|passage|exemple)|encore un verset/, plus: /(explique|dis|raconte|developpe)\b.*\b(plus|davantage|encore)\b|plus de details|en savoir plus|la suite|continue|^plus$/ },
  en: { nt: /new (testament|covenant)/, at: /old (testament|covenant)/, autre: /(another|other) (verse|passage|example)|one more verse/, plus: /(tell|explain|say)\b.*\bmore\b|more details|the rest|go on|continue/ },
  es: { nt: /nuevo (testamento|pacto)/, at: /antiguo (testamento|pacto)/, autre: /otro (versiculo|pasaje|ejemplo)/, plus: /(explica|dime|cuentame)\b.*\bmas\b|mas detalles|el resto|continua|sigue/ },
};
/**
 * Question de suite ? { type: "nt" | "at" | "autre" | "plus", sujet } ou null. `sujet` : la question apporte
 * aussi un sujet (« Que dit la Nouvelle Alliance sur la grâce ? ») : on y répond, limité à cette partie de la Bible.
 */
export function detecterSuite(question, langue = "fr") {
  const q = plier(question);
  if (!q || q.split(" ").length > 12) return null;
  const s = SUITES[langue] || SUITES.fr;
  for (const type of ["nt", "at", "autre", "plus"]) {
    if (s[type].test(q)) {
      // « Nouvelle Alliance », « Ancienne Alliance » : pas un sujet (mais « l'alliance » seule en est un).
      const reste = q.replace(/\b(nouvelle|ancienne) alliance\b/g, " ");
      return { type, sujet: motsCles(reste, langue).length > 0 && !trouverReference(question) };
    }
  }
  return null;
}

/** Libellés des questions de suite proposées sous une réponse (chacun est reconnu par detecterSuite). */
export const SUITES_LIBELLES = {
  fr: { plus: "Explique plus", passage: "La suite du passage", nt: "Dans la Nouvelle Alliance", at: "Dans l'Ancienne Alliance", autre: "Un autre verset", chapitre: "Lire tout le chapitre" },
  en: { plus: "Explain more", passage: "The rest of the passage", nt: "In the New Covenant", at: "In the Old Covenant", autre: "Another verse", chapitre: "Read the whole chapter" },
  es: { plus: "Explica más", passage: "El resto del pasaje", nt: "En el Nuevo Pacto", at: "En el Antiguo Pacto", autre: "Otro versículo", chapitre: "Leer todo el capítulo" },
};

/** Suites proposées sous une réponse : [{ type, libelle }] (« chapitre » : ouvrir la Bible). */
export function suitesPossibles(r) {
  const L = SUITES_LIBELLES[r.langue] || SUITES_LIBELLES.fr;
  if (r.mode || r.note) return [];
  if (r.passage?.length) {
    return r.suite?.type === "fin" ? [] : [{ type: "plus", libelle: L.passage }, { type: "chapitre", libelle: L.chapitre }];
  }
  if (r.suite?.type === "fin") return [];
  if (!(r.mots?.length) || !(r.total > 0 || r.comparaison)) return [];
  const t = r.suite?.type;
  const out = [];
  if (!r.comparaison) out.push({ type: "plus", libelle: L.plus });
  if (t !== "nt") out.push({ type: "nt", libelle: L.nt });
  if (t !== "at") out.push({ type: "at", libelle: L.at });
  if (!r.comparaison) out.push({ type: "autre", libelle: L.autre });
  return out.slice(0, 3);
}

/**
 * Réponse à une question de suite, à partir de la réponse précédente `prec` (qui garde `cites`, les versets
 * déjà cités). Renvoie un résultat comme repondre(), avec `suite: { type }`, ou null (rien à poursuivre).
 */
export function repondreSuite({ type, prec, index, question }) {
  if (!prec || prec.mode) return null;
  const cites = new Set(prec.cites || []);
  const base = {
    question, langue: prec.langue, reference: null, passage: [], note: null, versetsNote: [], versets: [], total: 0,
    premiere: null, parLivre: [], mots: prec.mots || [], ecrits: prec.ecrits, comparaison: null, suggestions: [], cites,
  };
  // Un passage : « explique plus » ou « un autre verset » = la suite du passage (5 versets).
  if (prec.passage?.length && (type === "plus" || type === "autre")) {
    const z = prec.passage[prec.passage.length - 1];
    const depuis = z.verset + (prec.apres ? 1 : 0); // le verset « juste après » a déjà été cité
    const suite = index.filter((v) => v.livre === z.livre && v.chapitre === z.chapitre && v.verset > depuis).slice(0, 5);
    if (!suite.length) return { ...base, suite: { type: "fin" } };
    return { ...base, passage: suite, reference: { livre: z.livre, chapitre: z.chapitre, debut: suite[0].verset, fin: suite[suite.length - 1].verset }, suite: { type: "passage" } };
  }
  const mots = prec.comparaison ? prec.comparaison.termes.map((c) => c.mot) : prec.mots;
  if (!mots?.length) return null;
  const neufs = (vs) => vs.filter((v) => !cites.has(cleV(v)));
  if (type === "nt" || type === "at") {
    const sous = index.filter((v) => (type === "nt") === LIVRES_NT.has(v.livre));
    const c = chercherVersets(sous, mots.slice(0, 1), 12);
    return { ...base, mots: mots.slice(0, 1), versets: neufs(c.versets), total: c.total, premiere: c.premiere || null, parLivre: c.parLivre || [], suite: { type } };
  }
  const c = chercherVersets(index, mots, 60);
  return { ...base, versets: neufs(c.versets).slice(0, type === "autre" ? 1 : 3), total: c.total, parLivre: c.parLivre || [], suite: { type } };
}

/** Versets cités dans une réponse rédigée (pour ne pas les redonner dans la suite). */
export function versetsCites(redaction, avant = []) {
  const out = new Set(avant);
  for (const s of redaction?.sources || []) if (s.verset) out.add(cleV(s.verset));
  return [...out];
}

/** Texte simple d'une réponse rédigée : pour la lecture à voix haute, la copie et le partage. */
export function texteSimple(redaction, langue = "fr", { sources = false, voix = false } = {}) {
  const [o, f] = { fr: ["« ", " »"], en: ["“", "”"], es: ["«", "»"] }[langue] || ["« ", " »"];
  let corps = (redaction?.paragraphes || [])
    .map((p) => p.map((m) => (typeof m === "string" ? m : m.citation ? `${o}${m.citation}${f}` : "")).join("").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n\n");
  if (voix) corps = pourLaVoix(corps, langue);
  if (!sources || !redaction?.sources?.length) return corps;
  const titre = { fr: "Sources :", en: "Sources:", es: "Fuentes:" }[langue] || "Sources :";
  return `${corps}\n\n${titre}\n${redaction.sources.map((s) => `• ${s.libelle}`).join("\n")}`;
}

/**
 * Texte lu à voix haute : « Proverbes 12:11 » se lit « Proverbes, chapitre 12, verset 11 » (et non « 12 h 11 »),
 * « Jean 3:16-18 » « Jean, chapitre 3, versets 16 à 18 » ; les guillemets et les abréviations ne sont pas lus.
 */
export function pourLaVoix(texte, langue = "fr") {
  const m = { fr: ["chapitre", "verset", "versets", "à"], en: ["chapter", "verse", "verses", "to"], es: ["capítulo", "versículo", "versículos", "al"] }[langue] || ["chapitre", "verset", "versets", "à"];
  return String(texte || "")
    .replace(/(\d{1,3})\s*:\s*(\d{1,3})\s*[-–]\s*(\d{1,3})/g, (_, c, a, b) => `, ${m[0]} ${c}, ${m[2]} ${a} ${m[3]} ${b}`)
    .replace(/(\d{1,3})\s*:\s*(\d{1,3})/g, (_, c, v) => `, ${m[0]} ${c}, ${m[1]} ${v}`)
    .replace(/\s*\((LSG|KJV|RV1909)\)/g, "")
    .replace(/[«»“”]/g, "")
    .replace(/\s+,/g, ",")
    .replace(/[ \t]+/g, " ");
}

/** Texte à partager : la question, la réponse, les sources et le lien de l'application. */
export function texteAPartager(question, redaction, langue = "fr", lien = "") {
  const signature = { fr: "— Assistant biblique de l'application Église Chay", en: "— Bible assistant of the Chay Church app", es: "— Asistente bíblico de la aplicación Iglesia Chay" }[langue];
  return `📖 ${String(question || "").trim()}\n\n${texteSimple(redaction, langue, { sources: true })}\n\n${signature}${lien ? `\n${lien}` : ""}`;
}

// Question du jour : liée au verset du jour quand il est connu (un mot de son thème), sinon une question
// de la liste, qui change chaque jour.
const QUESTIONS_DU_JOUR = {
  fr: ["Que dit la Bible sur le pardon ?", "Qu'est-ce que la grâce ?", "Que dit la Bible sur la prière ?", "Qui est Melchisédek ?", "Que dit la Bible sur l'espérance ?", "Qu'est-ce que la foi ?", "Que dit la Bible sur la paix ?", "Qui était Ruth ?", "Que dit la Bible sur la joie ?", "Qu'est-ce que l'amour selon la Bible ?", "Que dit la Bible sur le courage ?", "Qui était Daniel ?", "Que dit la Bible sur la sagesse ?", "Que dit la Bible sur la patience ?", "Qui était Esther ?", "Que dit la Bible sur l'humilité ?", "Qu'est-ce que le salut ?", "Que dit la Bible sur la reconnaissance ?", "Qui était Gédéon ?", "Que dit la Bible sur la fidélité ?", "Psaume 23", "Que dit la Bible sur la peur ?", "Qui était Nicodème ?", "Que dit la Bible sur l'obéissance ?", "Jean 3:16", "Que dit la Bible sur la lumière ?", "Qui était Élie ?", "Que dit la Bible sur la vérité ?", "Que dit la Bible sur la générosité ?", "Matthieu 5:3-12"],
  en: ["What does the Bible say about forgiveness?", "What is grace?", "What does the Bible say about prayer?", "Who is Melchizedek?", "What does the Bible say about hope?", "What is faith?", "What does the Bible say about peace?", "Who was Ruth?", "What does the Bible say about joy?", "What does the Bible say about courage?", "Who was Daniel?", "What does the Bible say about wisdom?", "Psalm 23", "John 3:16", "What does the Bible say about fear?"],
  es: ["¿Qué dice la Biblia sobre el perdón?", "¿Qué es la gracia?", "¿Qué dice la Biblia sobre la oración?", "¿Quién es Melquisedec?", "¿Qué dice la Biblia sobre la esperanza?", "¿Qué es la fe?", "¿Qué dice la Biblia sobre la paz?", "¿Quién fue Rut?", "¿Qué dice la Biblia sobre el gozo?", "¿Qué dice la Biblia sobre el valor?", "¿Quién fue Daniel?", "¿Qué dice la Biblia sobre la sabiduría?", "Salmos 23", "Juan 3:16", "¿Qué dice la Biblia sobre el miedo?"],
};
const jourDeLAnnee = (d) => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);

/**
 * Question du jour : { question, reference } (reference = celle du verset du jour, ou null).
 * `verset` = { reference, texte } du verset du jour (français) ; `frequence(motPlie)` = versets où le mot apparaît.
 */
export function questionDuJour(langue = "fr", date = new Date(), verset = null) {
  if (langue === "fr" && verset?.texte) {
    const mots = String(verset.texte).split(/[^\p{L}]+/u).map((w) => plier(w));
    const theme = THEMES_FR.find(([cle]) => mots.includes(cle));
    if (theme) return { question: TEXTES.fr.surTheme(theme[1]), reference: verset.reference || null };
    if (trouverReference(verset.reference || "")) return { question: `Explique ${verset.reference}`, reference: verset.reference };
  }
  const liste = QUESTIONS_DU_JOUR[langue] || QUESTIONS_DU_JOUR.fr;
  return { question: liste[jourDeLAnnee(date) % liste.length], reference: null };
}
// Thèmes reconnus dans le verset du jour (mot plié, mot affiché), du plus parlant au plus général.
const THEMES_FR = [
  ["courage", "courage"], ["pardon", "pardon"], ["pardonne", "pardon"], ["grace", "grâce"], ["foi", "foi"], ["esperance", "espérance"],
  ["paix", "paix"], ["joie", "joie"], ["amour", "amour"], ["aime", "amour"], ["sagesse", "sagesse"], ["priere", "prière"], ["prie", "prière"],
  ["misericorde", "miséricorde"], ["salut", "salut"], ["lumiere", "lumière"], ["verite", "vérité"], ["patience", "patience"],
  ["humilite", "humilité"], ["humble", "humilité"], ["fidelite", "fidélité"], ["fidele", "fidélité"], ["force", "force"], ["confiance", "confiance"],
  ["crainte", "crainte"], ["peur", "peur"], ["louange", "louange"], ["loue", "louange"], ["benediction", "bénédiction"], ["beni", "bénédiction"],
  ["justice", "justice"], ["bonte", "bonté"], ["consolation", "consolation"], ["console", "consolation"], ["repos", "repos"], ["berger", "berger"],
  ["royaume", "royaume"], ["esprit", "Esprit"], ["vie", "vie"], ["coeur", "cœur"], ["parole", "parole"], ["gloire", "gloire"],
];

// ── Contrôle par les admins (1.4.11) ───────────────────────────────────────────────────────────────────
/** Sujet réservé trouvé dans la question (liste des admins, un sujet par ligne ou séparés par « , »), ou null. */
export function sujetReserve(question, sujets) {
  const q = ` ${plier(question).replace(/[:.,-]/g, " ")} `;
  for (const s of String(sujets || "").split(/[\n,;]/)) {
    const p = plier(s).replace(/[:.,-]/g, " ").trim();
    if (p.length >= 3 && new RegExp(`\\s${p.replace(/\s+/g, "\\s+")}[sxe]{0,2}\\s`).test(q)) return s.trim();
  }
  return null;
}

export const CONTROLE = {
  fr: {
    strict: "Je n'ai pas encore de réponse validée par l'Église Chay pour cette question. Je l'ai transmise aux responsables. 🙏",
    strictTitre: "En attente d'une réponse validée",
    reserve: "Pour cette question, parlez-en à un responsable de l'Église Chay.",
    reserveTitre: "Sujet réservé",
    aide: "Cette réponse vous aide ?", merci: "Merci pour votre avis !", pourquoi: "Qu'est-ce qui n'allait pas ? (facultatif)", envoyer: "Envoyer",
  },
  en: {
    strict: "I don't have an answer approved by Chay Church for this question yet. I've passed it on to the leaders. 🙏",
    strictTitre: "Waiting for an approved answer",
    reserve: "For this question, please talk to a leader of Chay Church.",
    reserveTitre: "Reserved topic",
    aide: "Was this answer helpful?", merci: "Thank you for your feedback!", pourquoi: "What was wrong? (optional)", envoyer: "Send",
  },
  es: {
    strict: "Todavía no tengo una respuesta validada por la Iglesia Chay para esta pregunta. La he transmitido a los responsables. 🙏",
    strictTitre: "En espera de una respuesta validada",
    reserve: "Para esta pregunta, habla con un responsable de la Iglesia Chay.",
    reserveTitre: "Tema reservado",
    aide: "¿Te ayuda esta respuesta?", merci: "¡Gracias por tu opinión!", pourquoi: "¿Qué no estaba bien? (opcional)", envoyer: "Enviar",
  },
};
