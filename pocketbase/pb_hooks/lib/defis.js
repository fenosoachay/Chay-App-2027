// 1.4.38 — Jeux en ligne : défis de 2 à 10 joueurs, Bible Trivia en solo, défi du jour. Règles PURES (testées par
// node --test, pocketbase/tests/defis.test.mjs) ; les routes sont dans defis.pb.js.
//
// Un défi = plusieurs étapes (Bible Trivia : questions du Quiz ; Énigme rapide : « Qui suis-je ? » ci-dessous).
// 15 secondes par question ; le plus rapide marque le plus : 1 000 points à 0 s, 500 à 15 s, 0 si faux ou trop tard.
// Chaque joueur avance à son rythme ; en défi à plusieurs, on attend les autres à la fin d'une étape (20 s au plus).

const DUREE_QUESTION_MS = 15000;
const GRACE_MS = 2000; // réseau lent : une réponse reçue jusqu'à 2 s après la fin compte encore
const ATTENTE_ETAPE_MS = 20000;
const MAX_JOUEURS = 10;
const MAX_ETAPES = 5;
// 1.4.38 : jeux (une partie par joueur, contre l'ordinateur ou au score ; score de 0 à 1 000 envoyé en fin de partie) :
// durée maximale de la partie (s) et durée minimale plausible (s).
const JEUX = {
  ludo: { nom: 'Chay Ludo', max: 240, min: 15 },
  dames: { nom: 'Dames', max: 240, min: 15 },
  echecs: { nom: 'Échecs éclair', max: 300, min: 15 },
  dominos: { nom: 'Dominos', max: 180, min: 10 },
  bataille: { nom: 'Bataille navale', max: 180, min: 10 },
  billard: { nom: 'Billard', max: 150, min: 8 },
  carrom: { nom: 'Carrom', max: 150, min: 8 },
  flechettes: { nom: 'Fléchettes', max: 90, min: 6 },
  bowling: { nom: 'Bowling', max: 120, min: 8 },
  golf: { nom: 'Mini-golf', max: 180, min: 8 },
  arc: { nom: 'Tir à l\'arc', max: 90, min: 6 },
};
const TYPES = ['trivia', 'enigmes'].concat(Object.keys(JEUX));
const estJeu = (type) => Object.prototype.hasOwnProperty.call(JEUX, type);
/** Durée maximale d'une question ou d'une partie (ms). */
const limiteMs = (type) => (estJeu(type) ? JEUX[type].max * 1000 : DUREE_QUESTION_MS);
/** Points d'une partie : score envoyé (0..1 000), refusé si la partie est trop courte pour être vraie ou hors délai. */
function pointsJeu(type, score, ms) {
  if (!estJeu(type)) return 0;
  const t = Number(ms) || 0;
  if (t < JEUX[type].min * 1000 || t > JEUX[type].max * 1000 + GRACE_MS + 3000) return 0;
  return Math.max(0, Math.min(1000, Math.round(Number(score) || 0)));
}
const ALPHABET_CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans I ni O (confondus avec 1 et 0)
const LETTRES = ['A', 'B', 'C', 'D'];

// Énigmes rapides « Qui suis-je ? » (réponse : lettre de la bonne option).
const ENIGMES = [
  { q: "J'ai construit une arche pour sauver ma famille et les animaux du déluge.", o: ['Abraham', 'Noé', 'Moïse', 'Jacob'], r: 'B' },
  { q: "J'ai été vendu par mes frères et je suis devenu gouverneur d'Égypte.", o: ['Joseph', 'Benjamin', 'Ruben', 'Juda'], r: 'A' },
  { q: "J'ai vaincu le géant Goliath avec une fronde et une pierre.", o: ['Saül', 'Jonathan', 'David', 'Samson'], r: 'C' },
  { q: "J'ai passé une nuit dans la fosse aux lions sans être dévoré.", o: ['Daniel', 'Élie', 'Jérémie', 'Ézéchiel'], r: 'A' },
  { q: "J'ai été avalé par un grand poisson et recraché après trois jours.", o: ['Élisée', 'Jonas', 'Amos', 'Osée'], r: 'B' },
  { q: "J'étais d'une force extraordinaire tant que mes cheveux n'étaient pas coupés.", o: ['Gédéon', 'Samson', 'Jephthé', 'Barak'], r: 'B' },
  { q: "J'ai reçu les dix commandements sur le mont Sinaï.", o: ['Aaron', 'Josué', 'Moïse', 'Caleb'], r: 'C' },
  { q: "Je suis la mère de Jésus.", o: ['Élisabeth', 'Marthe', 'Marie', 'Anne'], r: 'C' },
  { q: "J'ai renié Jésus trois fois avant que le coq chante.", o: ['Jean', 'Pierre', 'Thomas', 'Judas'], r: 'B' },
  { q: "J'ai trahi Jésus pour trente pièces d'argent.", o: ['Judas Iscariot', 'Pilate', 'Caïphe', 'Barabbas'], r: 'A' },
  { q: "J'ai baptisé Jésus dans le Jourdain.", o: ['Pierre', 'Jean-Baptiste', 'André', 'Zacharie'], r: 'B' },
  { q: "J'étais collecteur d'impôts et je suis monté sur un sycomore pour voir Jésus.", o: ['Matthieu', 'Zachée', 'Lévi', 'Nicodème'], r: 'B' },
  { q: "J'ai été ramené à la vie par Jésus après quatre jours dans le tombeau.", o: ['Lazare', 'Jaïrus', 'Bartimée', 'Étienne'], r: 'A' },
  { q: "Je suis monté au ciel dans un char de feu.", o: ['Énoch', 'Élisée', 'Élie', 'Moïse'], r: 'C' },
  { q: "J'étais persécuteur des chrétiens ; sur le chemin de Damas, j'ai rencontré Jésus.", o: ['Barnabas', 'Silas', 'Paul (Saul)', 'Timothée'], r: 'C' },
  { q: "J'ai dit à ma belle-mère : « Ton peuple sera mon peuple, et ton Dieu sera mon Dieu. »", o: ['Ruth', 'Orpa', 'Esther', 'Rahab'], r: 'A' },
  { q: "Je suis devenue reine de Perse et j'ai sauvé mon peuple.", o: ['Vasthi', 'Esther', 'Débora', 'Jézabel'], r: 'B' },
  { q: "J'ai été le premier homme créé par Dieu.", o: ['Adam', 'Seth', 'Abel', 'Caïn'], r: 'A' },
  { q: "J'ai tué mon frère Abel.", o: ['Seth', 'Caïn', 'Lamech', 'Hénoc'], r: 'B' },
  { q: "J'étais prêt à offrir mon fils Isaac, mais Dieu a fourni un bélier.", o: ['Abraham', 'Isaac', 'Jacob', 'Lot'], r: 'A' },
  { q: "J'ai échangé mon droit d'aînesse contre un plat de lentilles.", o: ['Jacob', 'Ésaü', 'Ismaël', 'Ruben'], r: 'B' },
  { q: "J'ai lutté avec l'ange de Dieu et mon nom est devenu Israël.", o: ['Isaac', 'Jacob', 'Joseph', 'Lévi'], r: 'B' },
  { q: "J'ai conduit Israël dans le pays promis ; les murailles de Jéricho sont tombées.", o: ['Moïse', 'Caleb', 'Josué', 'Gédéon'], r: 'C' },
  { q: "Enfant, j'ai entendu Dieu m'appeler la nuit dans le temple : « Parle, car ton serviteur écoute. »", o: ['Samuel', 'Salomon', 'Josias', 'Joas'], r: 'A' },
  { q: "J'ai demandé à Dieu la sagesse, et j'ai construit le temple de Jérusalem.", o: ['David', 'Salomon', 'Ézéchias', 'Roboam'], r: 'B' },
  { q: "J'ai perdu mes biens et mes enfants, mais je n'ai pas renié Dieu.", o: ['Job', 'Jérémie', 'Lot', 'Tobie'], r: 'A' },
  { q: "J'étais juge et prophétesse en Israël, je siégeais sous un palmier.", o: ['Débora', 'Anne', 'Myriam', 'Jaël'], r: 'A' },
  { q: "Avec 300 hommes, des trompettes et des cruches, j'ai vaincu les Madianites.", o: ['Samson', 'Gédéon', 'Jephthé', 'Othniel'], r: 'B' },
  { q: "J'ai douté de la résurrection tant que je n'avais pas vu les marques des clous.", o: ['Philippe', 'Thomas', 'Barthélemy', 'Jacques'], r: 'B' },
  { q: "Je suis le premier martyr chrétien, lapidé à Jérusalem.", o: ['Étienne', 'Jacques', 'Philippe', 'Matthias'], r: 'A' },
  { q: "Pharisien, je suis venu voir Jésus de nuit ; il m'a parlé de naître de nouveau.", o: ['Gamaliel', 'Nicodème', 'Joseph d\'Arimathée', 'Caïphe'], r: 'B' },
  { q: "J'étais aveugle et je mendiais près de Jéricho ; Jésus m'a rendu la vue.", o: ['Bartimée', 'Lazare', 'Malchus', 'Zachée'], r: 'A' },
  { q: "J'ai écrit l'Évangile qui commence par « Au commencement était la Parole ».", o: ['Matthieu', 'Marc', 'Luc', 'Jean'], r: 'D' },
  { q: "Médecin, j'ai écrit un Évangile et les Actes des apôtres.", o: ['Luc', 'Marc', 'Tite', 'Silas'], r: 'A' },
  { q: "Je suis la ville où Jésus est né.", o: ['Nazareth', 'Jérusalem', 'Bethléem', 'Capernaüm'], r: 'C' },
  { q: "J'ai lavé mes mains devant la foule en disant : « Je suis innocent du sang de ce juste. »", o: ['Hérode', 'Pilate', 'Caïphe', 'Anne'], r: 'B' },
  { q: "Femme d'Abraham, j'ai ri quand Dieu m'a promis un fils ; Isaac est né quand j'avais 90 ans.", o: ['Sara', 'Rebecca', 'Rachel', 'Léa'], r: 'A' },
  { q: "J'ai caché les espions israélites à Jéricho avec un cordon rouge à ma fenêtre.", o: ['Rahab', 'Ruth', 'Tamar', 'Dalila'], r: 'A' },
  { q: "J'ai été enlevé au ciel sans mourir, car j'avais marché avec Dieu (Genèse 5).", o: ['Énoch', 'Mathusalem', 'Noé', 'Seth'], r: 'A' },
  { q: "Je suis celui qui a vécu le plus longtemps dans la Bible : 969 ans.", o: ['Adam', 'Noé', 'Mathusalem', 'Jéred'], r: 'C' },
];

/** Code de 4 lettres (rand : fonction 0..1). */
function genererCode(rand) {
  let c = '';
  for (let i = 0; i < 4; i++) c += ALPHABET_CODE[Math.floor(rand() * ALPHABET_CODE.length) % ALPHABET_CODE.length];
  return c;
}

/** Points d'une réponse : 1 000 à 0 s, 500 à 15 s ; 0 si faux ou hors délai (grâce comprise). */
function pointsReponse(juste, ms) {
  if (!juste) return 0;
  const t = Math.max(0, Number(ms) || 0);
  if (t > DUREE_QUESTION_MS + GRACE_MS) return 0;
  return Math.round(1000 - 500 * Math.min(t, DUREE_QUESTION_MS) / DUREE_QUESTION_MS);
}

/**
 * Étapes tirées au sort (1.4.38) : 3 étapes différentes parmi tous les types (Bible Trivia, Énigme rapide, jeux) :
 * chaque défi est unique (parfois Trivia, parfois Ludo, Billard, Fléchettes…). Une question de la Bible au moins.
 */
function etapesAleatoires(rand) {
  const tous = TYPES.slice();
  const out = [];
  const premiere = rand() < 0.5 ? 'trivia' : 'enigmes';
  out.push(premiere);
  for (let essai = 0; out.length < 3 && essai < 200; essai++) {
    const type = tous[Math.floor(rand() * tous.length) % tous.length];
    if (out.indexOf(type) === -1) out.push(type);
  }
  for (const type of Object.keys(JEUX)) if (out.length < 3 && out.indexOf(type) === -1) out.push(type); // au cas où
  // Mélange : l'étape de la Bible n'est pas toujours la première.
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)) % (i + 1); const x = out[i]; out[i] = out[j]; out[j] = x; }
  return out.map((type) => ({ type, n: estJeu(type) ? 1 : type === 'trivia' ? 8 : 5 }));
}

/** Étapes demandées par le créateur, nettoyées (types connus, 3 à 15 questions, 1 à 5 étapes) ; null si invalide. */
function nettoyerEtapes(liste) {
  if (!Array.isArray(liste) || !liste.length) return null;
  const out = [];
  for (const e of liste.slice(0, MAX_ETAPES)) {
    if (!e || TYPES.indexOf(e.type) === -1) return null;
    const n = estJeu(e.type) ? 1 : Math.max(3, Math.min(15, Math.round(Number(e.n) || 0) || (e.type === 'trivia' ? 8 : 5)));
    out.push({ type: e.type, n });
  }
  return out;
}

/** Nombre de questions au total. */
const totalQuestions = (etapes) => (etapes || []).reduce((s, e) => s + ((e.questions || []).length || e.n || 0), 0);

/** Énigme n° i (sans la réponse) ; null si hors liste. */
function enigmePublique(i) {
  const e = ENIGMES[i];
  if (!e) return null;
  return { texte: `Qui suis-je ? ${e.q}`, options: { A: e.o[0], B: e.o[1], C: e.o[2], D: e.o[3] } };
}

/** Classement : points décroissants, puis temps total croissant, puis nom. */
function classer(joueurs) {
  return (joueurs || []).slice().sort((a, b) => (b.points || 0) - (a.points || 0)
    || (a.temps || 0) - (b.temps || 0) || String(a.nom || '').localeCompare(String(b.nom || '')));
}

/** Jour à Paris « AAAA-MM-JJ ». */
function jourParis(date) {
  const d = date instanceof Date ? date : new Date(date);
  // Europe/Paris : +1 h (hiver) ou +2 h (été : du dernier dimanche de mars au dernier dimanche d'octobre, 1 h UTC).
  const an = d.getUTCFullYear();
  const dernierDimanche = (mois) => { const x = new Date(Date.UTC(an, mois + 1, 0, 1)); x.setUTCDate(x.getUTCDate() - x.getUTCDay()); return x.getTime(); };
  const ete = d.getTime() >= dernierDimanche(2) && d.getTime() < dernierDimanche(9);
  const p = new Date(d.getTime() + (ete ? 2 : 1) * 3600000);
  return p.toISOString().slice(0, 10);
}

/**
 * Où en est un joueur : { etape, question, fini } d'après ses pointeurs et les étapes.
 * question = nombre de questions de l'étape quand l'étape est finie (en attente des autres ou de la suivante).
 */
function position(etapes, j) {
  const e = Math.max(0, Number(j.etape) || 0);
  const q = Math.max(0, Number(j.question) || 0);
  const n = ((etapes[e] || {}).questions || []).length;
  const derniere = e >= etapes.length - 1;
  return { etape: e, question: q, n, etapeFinie: q >= n, fini: e >= etapes.length || (derniere && q >= n) };
}

/**
 * Peut-on passer à l'étape suivante ? Défi à plusieurs : quand tous les joueurs restants ont fini cette étape, ou
 * 20 s après avoir fini (pour ne pas attendre un joueur parti). Solo et défi du jour : tout de suite.
 */
function peutContinuer({ mode, etapes, moi, autres, maintenant }) {
  const p = position(etapes, moi);
  if (!p.etapeFinie || p.fini) return false;
  if (mode !== 'multi') return true;
  if ((Number(moi.fin_etape) || 0) > 0 && maintenant - Number(moi.fin_etape) >= ATTENTE_ETAPE_MS) return true;
  return (autres || []).filter((a) => !a.quitte).every((a) => {
    const pa = position(etapes, a);
    return pa.fini || pa.etape > p.etape || (pa.etape === p.etape && pa.etapeFinie);
  });
}

module.exports = {
  DUREE_QUESTION_MS, GRACE_MS, ATTENTE_ETAPE_MS, MAX_JOUEURS, MAX_ETAPES, TYPES, JEUX, estJeu, limiteMs, pointsJeu, ALPHABET_CODE, LETTRES, ENIGMES,
  genererCode, pointsReponse, etapesAleatoires, nettoyerEtapes, totalQuestions, enigmePublique, classer, jourParis,
  position, peutContinuer,
};
