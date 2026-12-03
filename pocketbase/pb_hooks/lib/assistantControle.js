// 1.4.11 : contrôle de l'assistant biblique (routes : pb_hooks/assistant.pb.js). Fonctions pures, testées.
//  - questions posées sans fiche de l'Église (anonymes) : regroupées par clé (même question, autre écriture) ;
//  - avis 👍/👎 sur les réponses (anonymes) ;
//  - limite anti-abus par adresse IP (30 envois par heure).

const LANGUES = ['fr', 'en', 'es'];
const MAX_PAR_HEURE = 30;

function plier(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Clé d'une question : pliée, sans ponctuation (« Qui est Melchisédek ? » = « qui est melchisedek »). */
function cleQuestion(q) {
  return plier(q).slice(0, 300);
}

function texte(v, max) {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** { ok, question, langue, cle } ou { ok: false, erreur }. */
function lireQuestion(body) {
  const b = body && typeof body === 'object' ? body : {};
  const question = texte(b.question, 300);
  const langue = LANGUES.indexOf(b.langue) !== -1 ? b.langue : 'fr';
  const cle = cleQuestion(question);
  if (cle.length < 3) return { ok: false, erreur: 'Question invalide' };
  return { ok: true, question, langue, cle };
}

/** { ok, question, langue, avis, fiche, resume, commentaire } ou { ok: false, erreur }. */
function lireAvis(body) {
  const b = body && typeof body === 'object' ? body : {};
  const q = lireQuestion(b);
  if (!q.ok) return q;
  if (b.avis !== 'haut' && b.avis !== 'bas') return { ok: false, erreur: 'Avis invalide' };
  return {
    ok: true,
    question: q.question,
    langue: q.langue,
    avis: b.avis,
    fiche: texte(b.fiche, 300),
    resume: texte(b.resume, 600),
    commentaire: b.avis === 'bas' ? texte(b.commentaire, 500) : '',
  };
}

/** Compteur horaire par IP ; renvoie { depasse, etat } (etat à garder en mémoire). */
function compter(etat, ip, maintenant) {
  const heure = Math.floor(maintenant / 3600000);
  const e = etat && etat.heure === heure ? etat : { heure, n: {} };
  const cle = String(ip || 'inconnue');
  e.n[cle] = (e.n[cle] || 0) + 1;
  return { depasse: e.n[cle] > MAX_PAR_HEURE, etat: e };
}

/** Limite anti-abus avec la mémoire de PocketBase (app.store) : true si l'IP a dépassé la limite. */
function limiter(app, ip) {
  let etat = null;
  try { etat = JSON.parse(app.store().get('assistant_limite') || 'null'); } catch (_) { etat = null; }
  const r = compter(etat, ip, Date.now());
  try { app.store().set('assistant_limite', JSON.stringify(r.etat)); } catch (_) { /* sans mémoire */ }
  return r.depasse;
}

module.exports = { LANGUES, MAX_PAR_HEURE, cleQuestion, lireQuestion, lireAvis, compter, limiter };
