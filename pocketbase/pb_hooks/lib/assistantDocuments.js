// 1.4.13 : documents d'entraînement de l'assistant biblique (collection AssistantDocument, admins seulement).
// Les admins y déposent des documents (Word, PDF, texte…) ; l'appli en extrait le texte. Pour une question,
// POST /api/fn/assistantDocuments renvoie seulement les phrases qui y répondent le mieux : l'assistant les reprend
// dans sa réponse, sans citer le document. Les documents eux-mêmes restent invisibles pour les membres.
// Mêmes règles de mots que l'assistant (src/lib/assistantBiblique.js : plier, racine, motif).

const MAX_MOTS = 6;
const MIN_PHRASE = 30;
const MAX_PHRASE = 420;
const MAX_EXTRAIT = 520;
// Une phrase qui continue la précédente (« Il… », « Cela… », « En effet… ») : gardée avec elle.
const SUITE = /^(il|elle|ils|elles|cela|ceci|ce|c'est|c’est|car|ainsi|donc|mais|en effet|de plus|pour cela|celui|celle|ceux|it|this|they|he|she|so|but|el|ella|esto|pero|así)\b/i;

function plier(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function racine(m) {
  if (m.length <= 4) return m;
  const r = m.replace(/(ements|ement|ations|ation|ences|ence|ies|es|s|x)$/, '');
  return r.length >= 4 ? r : m;
}

function motif(r) {
  const e = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\s${e}${r.length <= 4 ? '[sxe]{0,2}' : '[a-z]{0,3}'}\\s`);
}

/** Corps de la demande : { question, mots: [mots pliés de la question, le principal d'abord] }. */
function lireDemande(body) {
  const mots = (Array.isArray(body && body.mots) ? body.mots : [])
    .map((m) => plier(m))
    .filter((m) => /^[a-z0-9]{3,30}$/.test(m));
  const uniques = [...new Set(mots)].slice(0, MAX_MOTS);
  if (!uniques.length) return { ok: false, erreur: 'Mots manquants.' };
  return { ok: true, mots: uniques };
}

/** Texte d'un document → phrases (une ligne ou une phrase ; les trop courtes ou trop longues sont écartées). */
function phrasesDe(texte) {
  return String(texte || '')
    .replace(/\r/g, '')
    .replace(/([.!?…])\s+(?=[A-ZÀ-ÖØ-Þ«"“(0-9])/g, '$1\n')
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= MIN_PHRASE && p.length <= MAX_PHRASE && /[a-zà-ÿ]{3}/i.test(p));
}

/**
 * Les passages des documents qui répondent le mieux aux mots : [texte] (2 au plus). Un passage = la meilleure
 * phrase, suivie de la phrase d'après si elle continue l'idée. Le mot principal (le premier) compte double ;
 * un mot rare compte plus qu'un mot fréquent. Une phrase doit contenir le mot principal, ou deux mots.
 */
function chercher(docs, mots, max = 2) {
  const motifs = mots.map((m) => motif(racine(m)));
  const phrases = [];
  (docs || []).forEach((d, di) => {
    phrasesDe(d.texte).forEach((p, pi) => phrases.push({ di, pi, texte: p, plie: ` ${plier(p)} ` }));
  });
  if (!phrases.length) return [];
  const df = motifs.map((re) => phrases.filter((p) => re.test(p.plie)).length);
  const poids = df.map((n, i) => (n ? Math.log(1 + phrases.length / n) : 0) * (i === 0 ? 2 : 1));
  const notes = phrases.map((p) => {
    const dans = motifs.map((re) => re.test(p.plie));
    const n = dans.filter(Boolean).length;
    if (!dans[0] && n < 2) return 0;
    return dans.reduce((s, ok, i) => s + (ok ? poids[i] : 0), 0) + n * 0.25;
  });
  const ordre = phrases.map((p, i) => i).filter((i) => notes[i] > 0).sort((a, b) => notes[b] - notes[a]);
  const pris = [];
  const utilises = new Set();
  for (const i of ordre) {
    if (pris.length >= max) break;
    if (utilises.has(i) || (pris.length && notes[i] < notes[ordre[0]] * 0.6)) continue;
    // Même phrase dans deux documents (un Word et son PDF) : une seule fois.
    if (pris.some((t) => plier(t).includes(plier(phrases[i].texte)))) continue;
    let texte = phrases[i].texte;
    utilises.add(i);
    const suite = phrases[i + 1];
    if (suite && suite.di === phrases[i].di && suite.pi === phrases[i].pi + 1 && texte.length + suite.texte.length < MAX_EXTRAIT
      && (notes[i + 1] > 0 || SUITE.test(suite.texte))) {
      texte = `${texte} ${suite.texte}`;
      utilises.add(i + 1);
    }
    if (!/[.!?…»"”)]$/.test(texte)) texte += '.';
    pris.push(texte);
  }
  return pris;
}

module.exports = { MAX_MOTS, plier, racine, lireDemande, phrasesDe, chercher };
