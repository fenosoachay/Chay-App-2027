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
  fr: "a ai au aux avec c ce ces cet cette comme dans de des du elle en est et etait etre eu il ils je la le les leur lui ma me mes mon ne ni nous on ou par pas pour qu que quel quelle quelles quels qui quoi sa se ses si son sur ta te tes ton tu un une vos votre vous y dit dire disent bible biblique quand comment pourquoi combien veut signifie signification parle parler explique expliquer definition sens qu est c est ont sont fait faire peut peux doit dois quoi donc alors aussi tout tous toute toutes selon apres avant moi toi",
  en: "a about after an and are as at be been but by can could did do does for from had has have he her his how i in is it its me my no not of on or our she so tell that the their them there they this to was we were what when where which who whom why will with would you your bible biblical mean means meaning say says said explain define definition",
  es: "a al como con cual cuando de del dice dijo donde el ella en es esta este fue ha hay la las le lo los me mi no nos o para pero por porque que quien quienes se ser si sin sobre su sus te tu un una y biblia biblico significa significado explica explicar definicion habla hablar cuantos cuanto cual cuales",
};
// Mots de consigne (« compare », « explique », « différence entre »…) : ce ne sont pas des sujets à chercher.
const CONSIGNES = {
  fr: "compare comparer comparaison comparez difference differences entre rapport lien liens relation explique expliquez expliquer explication resume resumer parle parlez dis donne donnez liste montre montrez cite citez verset versets passage passages trouve trouver cherche chercher enseigne enseignement enseignements",
  en: "compare comparison contrast difference differences between relation relationship link explain summarize summary tell show give list cite verse verses passage passages find search teach teaches teaching",
  es: "compara comparar comparacion diferencia diferencias entre relacion explica explicar explicacion resume resumir dime muestra muestrame da dame lista cita versiculo versiculos pasaje pasajes encuentra busca ensena ensenanza",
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
  const livres = [...(brut?.testament?.OT?.books || []), ...(brut?.testament?.NT?.books || [])];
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
  gardes.sort((a, b) => b.score - a.score || a.v.texte.length - b.v.texte.length);
  // Rien trouvé : on réessaie avec les clés sonores (autre orthographe d'un nom propre).
  if (!gardes.length && !sonore) return chercherVersets(index, mots, max, true);
  return { versets: gardes.slice(0, max).map((s) => s.v), total: gardes.length, premiere, parLivre };
}

/**
 * Motif d'un mot dans un texte plié : le mot, avec une terminaison courte (pardon → pardonnés). Mot court :
 * seulement le pluriel ou le féminin (« loi » → « lois », pas « loin »).
 */
export function motif(r) {
  const e = r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\s${e}${r.length <= 4 ? "[sxe]{0,2}" : "[a-z]{0,3}"}\\s`);
}

const LIVRES_NT = new Set(["MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"]);

/**
 * Verset le plus parlant pour un mot (comparaisons) : dans le livre qui en parle le plus — le Nouveau Testament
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
      if (fp && (fp === qp || (fp.length >= 4 && qp.includes(fp)))) { score = Math.max(score, 1); continue; }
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
    note: "Réponses tirées de la Bible Louis Segond 1910, du dictionnaire Westphal et des réponses de l'Église Chay.",
  },
  en: {
    titre: "Bible assistant", sousTitre: "Works offline", placeholder: "Ask a question about the Bible…",
    eglise: "Answer from Chay Church", versets: "Verses", dictionnaire: "Dictionary", passage: "Passage",
    autres: (n) => `+ ${n} more verse${n > 1 ? "s" : ""}`, ouvrir: "Open in the Bible", suite: "Read more", moins: "Show less",
    aussi: "You can also ask:", rien: "I found nothing in the Bible for this question. Try another word, a name or a reference (e.g. John 3:16).",
    accueil: "Ask your question: a name, a word, a topic or a reference. I search the Bible and Chay Church's answers.",
    exemples: ["Who is Melchizedek?", "What does the Bible say about forgiveness?", "John 3:16", "What is grace?"],
    surTheme: (x) => `What does the Bible say about “${x}”?`, motSens: (x) => `What does “${x}” mean?`, chargement: "Searching…",
    note: "Answers taken from the King James Version (1769) and Chay Church's answers.",
  },
  es: {
    titre: "Asistente bíblico", sousTitre: "Funciona sin conexión", placeholder: "Haz una pregunta sobre la Biblia…",
    eglise: "Respuesta de la Iglesia Chay", versets: "Versículos", dictionnaire: "Diccionario", passage: "Pasaje",
    autres: (n) => `+ ${n} versículo${n > 1 ? "s" : ""} más`, ouvrir: "Abrir en la Biblia", suite: "Leer más", moins: "Ver menos",
    aussi: "También puedes preguntar:", rien: "No encontré nada en la Biblia para esta pregunta. Prueba con otra palabra, un nombre o una referencia (ej. Juan 3:16).",
    accueil: "Haz tu pregunta: un nombre, una palabra, un tema o una referencia. Busco en la Biblia y en las respuestas de la Iglesia Chay.",
    exemples: ["¿Quién es Melquisedec?", "¿Qué dice la Biblia sobre el perdón?", "Juan 3:16", "¿Qué es la gracia?"],
    surTheme: (x) => `¿Qué dice la Biblia sobre «${x}»?`, motSens: (x) => `¿Qué significa «${x}»?`, chargement: "Buscando…",
    note: "Respuestas tomadas de la Reina-Valera 1909 y de las respuestas de la Iglesia Chay.",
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
export function repondre({ question, langue = "fr", index = [], notes = [] }) {
  const t = TEXTES[langue] || TEXTES.fr;
  const reference = trouverReference(question);
  const passage = reference ? versetsDeReference(index, reference).slice(0, 30) : [];
  const note = trouverNote(notes, question, langue);
  const versetsNote = note ? lireReferences(note.versets).flatMap((r) => versetsDeReference(index, r)).slice(0, 6) : [];
  const mots = motsCles(question, langue).filter((m) => !reference || !LISTE_NOMS.some(([n]) => n === m));
  const { versets, total, premiere = null, parLivre = [] } = reference && passage.length ? { versets: [], total: 0 } : chercherVersets(index, mots);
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
  return { question, langue, reference, passage, note, versetsNote, versets: autres, total, premiere, parLivre, mots, ecrits, comparaison, suggestions: suggestions.slice(0, 3) };
}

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
export function compterConcordance(conc, motCle) {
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
  for (const k of cles) for (const i of conc.index[k] || []) versets.add(i);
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
export function concordancePour(conc, mots) {
  const out = {};
  for (const m of (mots || []).slice(0, 3)) {
    const c = compterConcordance(conc, m);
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
  const source = (type, libelle, verset) => {
    const deja = sources.find((x) => x.libelle === libelle);
    if (deja) return deja.n;
    sources.push({ n: sources.length + 1, type, libelle, verset });
    return sources.length;
  };
  const srcVerset = (v) => source("verset", `${refDe(v)} (${L.version})`, v);
  const paragraphes = [];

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
    paragraphes.push([L.contexte(v0.nomLivre, v0.chapitre)]);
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

  // 3. Un mot, un nom ou un thème : ce que dit la Bible, puis le dictionnaire.
  if (!r.comparaison && !r.passage.length && r.total > 0 && r.mots.length) {
    const cc = concordanceDe(r, r.mots[0]); // 1.4.12 : compte exact de la concordance, avec son renvoi
    const mot = r.ecrits?.get?.(r.mots[0]) || r.mots[0];
    const livres = enumerer((cc ? cc.parLivre : r.parLivre).slice(0, 3).map((b) => b.nomLivre), L.et);
    const nomPropre = /^\p{Lu}/u.test(mot) || r.parLivre.length <= 4;
    const total = cc ? cc.total : r.total;
    const p = [nomPropre ? L.compte(mot, total, livres) : L.theme(cc ? cc.mot : mot, total, livres)];
    if (cc) p.push({ source: source("concordance", L.srcConc(nomPropre && plier(mot) === plier(cc.mot) ? mot : cc.mot, cc.total)) });
    const deja = new Set(r.versetsNote.map((v) => refDe(v)));
    const choisis = [];
    if (nomPropre && r.premiere && !deja.has(refDe(r.premiere))) choisis.push(["premiere", r.premiere]);
    for (const v of r.versets) {
      if (choisis.length >= 2) break;
      if (!choisis.some(([, x]) => refDe(x) === refDe(v)) && !deja.has(refDe(v))) choisis.push(["autre", v]);
    }
    choisis.forEach(([genre, v], i) => {
      const intro = genre === "premiere" ? L.premiere(refDe(v)) : i === 0 ? L.exemple(g, refDe(v)) : L.ajoute(refDe(v));
      p.push(" ", intro, " ", { citation: citer(v.texte) }, { source: srcVerset(v) });
    });
    paragraphes.push(p);
  }
  if (definition && !r.passage.length && !r.comparaison) {
    paragraphes.push([L.dico(definition.mot), " ", resumerDefinition(definition.contenu), { source: source("dico", L.srcDico(definition.mot)) }]);
  }

  if (!paragraphes.length) paragraphes.push([L.rien]);
  return { paragraphes, sources };
}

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
