// 1.4.38 — Jeux en ligne : accès à la base (collections Defi, DefiJoueur, ClassementEnLigne ; migration_1_4_38.pb.js).
// Tout passe par les routes de defis.pb.js (règles des collections fermées) : les bonnes réponses ne quittent
// jamais le serveur, et c'est le serveur qui chronomètre (heure du serveur, pas celle du téléphone).

const d = require(`${__hooks}/lib/defis.js`);
const fn = require(`${__hooks}/lib/fn.js`);

const aleatoire = () => ($security.randomStringWithAlphabet(6, '0123456789') | 0) / 1000000;
const maintenant = () => Date.now();

function nomDe(u) {
  return [u.getString('first_name'), u.getString('last_name')].filter(Boolean).join(' ') || u.getString('name') || 'Joueur';
}
const photoDe = (u) => u.getString('profile_photo_url') || u.getString('photo_url') || '';

/** Étapes avec leurs questions : Bible Trivia (questions du Quiz), Énigme rapide (liste de lib/defis.js). */
function construireEtapes(app, spec) {
  let pool = [];
  try { pool = app.findRecordsByFilter('QuizQuestion', "question != ''", '', 2000, 0); } catch (_) { pool = []; }
  let ids = fn.shuffle(pool.map((q) => q.id));
  let enig = fn.shuffle(d.ENIGMES.map((_, i) => i));
  return spec.map((e) => {
    if (d.estJeu(e.type)) return { type: e.type, questions: [{ jeu: e.type, graine: Math.floor(aleatoire() * 1e9) }] };
    if (e.type === 'trivia') {
      if (ids.length < e.n) ids = ids.concat(fn.shuffle(pool.map((q) => q.id))); // petite banque : on réutilise
      const pris = ids.slice(0, e.n); ids = ids.slice(e.n);
      return { type: 'trivia', questions: pris.map((id) => ({ id })) };
    }
    if (enig.length < e.n) enig = enig.concat(fn.shuffle(d.ENIGMES.map((_, i) => i)));
    const pris = enig.slice(0, e.n); enig = enig.slice(e.n);
    return { type: 'enigmes', questions: pris.map((i) => ({ i })) };
  }).filter((e) => e.questions.length > 0);
}

/** Question sans la réponse : { texte, options } ; null si introuvable. */
function questionPublique(app, etape, ref) {
  if (!ref) return null;
  if (etape.type === 'enigmes') return d.enigmePublique(ref.i);
  let q = null;
  try { q = app.findRecordById('QuizQuestion', ref.id); } catch (_) { q = null; }
  if (!q) return null;
  return { texte: q.getString('question'), options: { A: q.getString('option_a'), B: q.getString('option_b'), C: q.getString('option_c'), D: q.getString('option_d') } };
}

/** Bonne réponse (lettre) et explication. */
function reponseDe(app, etape, ref) {
  if (etape.type === 'enigmes') { const e = d.ENIGMES[ref.i]; return { lettre: e ? e.r : '', explication: '' }; }
  let q = null;
  try { q = app.findRecordById('QuizQuestion', ref.id); } catch (_) { q = null; }
  return q ? { lettre: String(q.getString('correct_answer') || '').toUpperCase(), explication: q.getString('explanation') || '' } : { lettre: '', explication: '' };
}

const joueursDe = (app, defiId) => app.findRecordsByFilter('DefiJoueur', 'defi = {:d}', 'created', d.MAX_JOUEURS + 5, 0, { d: defiId });
const plainJ = (r) => fn.plain(r);

function ajouterAuClassement(app, userId, nom, photo, points, victoire) {
  let c = fn.findOne(app, 'ClassementEnLigne', 'user = {:u}', '', { u: userId });
  if (!c) c = fn.newRecord(app, 'ClassementEnLigne', { user: userId, nom, photo, points: 0, defis: 0, victoires: 0 });
  c.set('nom', nom); c.set('photo', photo);
  c.set('points', (c.getInt('points') || 0) + Math.max(0, points | 0));
  // victoire = "seule" : +1 victoire (le défi est déjà compté pour ce joueur) ; sinon : +1 défi joué.
  if (victoire === 'seule') c.set('victoires', (c.getInt('victoires') || 0) + 1);
  else c.set('defis', (c.getInt('defis') || 0) + 1);
  app.save(c);
}

/** Joueur qui a fini : ses points vont au classement (une seule fois). */
function compter(app, jr) {
  if (jr.getBool('compte')) return;
  jr.set('compte', true);
  ajouterAuClassement(app, jr.getString('user'), jr.getString('nom'), jr.getString('photo'), jr.getInt('points'), false);
}

/** Défi terminé : vainqueur (défi à plusieurs, au moins 2 joueurs, plus de 0 point) = +1 victoire. */
function terminerDefi(app, defi, joueurs) {
  if (defi.getString('statut') === 'fini') return;
  defi.set('statut', 'fini');
  defi.set('fini_le', maintenant());
  for (const jr of joueurs) { if (!jr.getBool('termine')) jr.set('termine', true); compter(app, jr); app.save(jr); }
  app.save(defi);
  if (defi.getString('mode') !== 'multi') return;
  const actifs = joueurs.filter((j) => !j.getBool('quitte'));
  if (actifs.length < 2) return;
  const c = d.classer(actifs.map((j) => ({ user: j.getString('user'), nom: j.getString('nom'), photo: j.getString('photo'), points: j.getInt('points'), temps: j.getInt('temps') })));
  if (c[0] && c[0].points > 0) ajouterAuClassement(app, c[0].user, c[0].nom, c[0].photo, 0, 'seule');
}

/**
 * Fait avancer le joueur (à chaque lecture de l'état) : temps dépassé -> réponse vide ; étape finie -> suivante si
 * permis ; question suivante servie (son chrono démarre maintenant) ; fin du défi. Enregistre les changements.
 */
function avancer(app, defi, jr, joueurs) {
  const etapes = fn.plain(defi).etapes || [];
  const t = maintenant();
  let change = false;
  let p = d.position(etapes, plainJ(jr));
  // Question servie et délai passé : réponse vide (0 point).
  const limite = p.fini || p.etapeFinie ? d.DUREE_QUESTION_MS : d.limiteMs((etapes[p.etape] || {}).type);
  const marge = d.estJeu((etapes[p.etape] || {}).type) ? d.GRACE_MS + 5000 : d.GRACE_MS;
  if (!p.fini && !p.etapeFinie && jr.getInt('q_debut') > 0 && t - jr.getInt('q_debut') > limite + marge) {
    enregistrerReponse(jr, p, '', false, limite + marge, 0, t);
    change = true;
    p = d.position(etapes, plainJ(jr));
  }
  if (!p.fini && p.etapeFinie) {
    if (!jr.getInt('fin_etape')) { jr.set('fin_etape', t); change = true; }
    const autres = joueurs.filter((x) => x.id !== jr.id).map(plainJ);
    if (d.peutContinuer({ mode: defi.getString('mode'), etapes, moi: plainJ(jr), autres, maintenant: t })) {
      jr.set('etape', p.etape + 1); jr.set('question', 0); jr.set('q_debut', 0); jr.set('fin_etape', 0);
      change = true;
      p = d.position(etapes, plainJ(jr));
    }
  }
  if (p.fini) {
    if (!jr.getBool('termine')) { jr.set('termine', true); compter(app, jr); change = true; }
  } else if (!p.etapeFinie && !jr.getInt('q_debut')) {
    jr.set('q_debut', t); change = true; // le chrono de la question démarre maintenant
  }
  jr.set('vu_le', t);
  app.save(jr);
  if (change) {
    const tous = joueursDe(app, defi.id);
    const multi = defi.getString('mode') === 'multi';
    if (multi && tous.every((x) => x.getBool('termine') || x.getBool('quitte'))) terminerDefi(app, defi, tous);
    if (defi.getString('mode') === 'solo' && jr.getBool('termine')) terminerDefi(app, defi, tous);
  }
}

function enregistrerReponse(jr, p, choix, juste, ms, points, t) {
  const rep = (fn.plain(jr).reponses || []).concat([{ e: p.etape, q: p.question, c: choix || '', ok: juste, ms, pts: points }]);
  jr.set('reponses', rep);
  jr.set('points', jr.getInt('points') + points);
  jr.set('temps', jr.getInt('temps') + Math.min(ms, 300000));
  jr.set('question', p.question + 1);
  jr.set('q_debut', 0);
  if (p.question + 1 >= p.n) jr.set('fin_etape', t);
}

/** État envoyé au téléphone. */
function etat(app, defi, joueurs, userId) {
  const pd = fn.plain(defi);
  const etapes = pd.etapes || [];
  const moi = joueurs.find((j) => j.getString('user') === userId) || null;
  const t = maintenant();
  let question = null;
  let attente = null;
  if (moi && pd.statut === 'en_cours' && !moi.getBool('termine')) {
    const p = d.position(etapes, plainJ(moi));
    if (!p.fini && !p.etapeFinie && moi.getInt('q_debut') > 0) {
      const e = etapes[p.etape];
      if (d.estJeu(e.type)) {
        // Jeu : une partie ; graine commune à tous les joueurs (même placement, mêmes dés au départ).
        question = { etape: p.etape, index: p.question, total: p.n, type: e.type, jeu: true, nom: d.JEUX[e.type].nom,
          graine: (e.questions[p.question] || {}).graine || 1, debut: moi.getInt('q_debut'), fin: moi.getInt('q_debut') + d.limiteMs(e.type) };
      } else {
        const pub = questionPublique(app, e, e.questions[p.question]);
        question = pub && { etape: p.etape, index: p.question, total: p.n, type: e.type, texte: pub.texte, options: pub.options,
          debut: moi.getInt('q_debut'), fin: moi.getInt('q_debut') + d.DUREE_QUESTION_MS };
      }
    } else if (p.etapeFinie && !p.fini) {
      attente = { etape: p.etape, jusqua: (moi.getInt('fin_etape') || t) + d.ATTENTE_ETAPE_MS };
    }
  }
  const liste = joueurs.map((j) => {
    const pj = plainJ(j);
    const p = d.position(etapes, pj);
    return { user: pj.user, nom: pj.nom, photo: pj.photo, pret: pj.pret, quitte: pj.quitte, points: pj.points || 0, temps: pj.temps || 0,
      etape: p.etape, question: p.question, termine: pj.termine,
      derniere: (pj.reponses || []).slice(-1)[0] || null };
  });
  return {
    maintenant: t,
    defi: { id: defi.id, code: pd.code, mode: pd.mode, statut: pd.statut, createur: pd.createur, max: pd.max_joueurs, jour: pd.jour || '',
      etapes: etapes.map((e) => ({ type: e.type, n: (e.questions || []).length })) },
    joueurs: liste,
    classement: d.classer(liste.filter((x) => !x.quitte)),
    moi: moi ? { ...liste.find((x) => x.user === userId), reponses: (fn.plain(moi).reponses || []) } : null,
    question,
    attente,
    duree: d.DUREE_QUESTION_MS,
  };
}

function nouveauJoueur(app, defi, u) {
  return fn.newRecord(app, 'DefiJoueur', { defi: defi.id, user: u.id, nom: nomDe(u), photo: photoDe(u), pret: false, quitte: false,
    points: 0, temps: 0, etape: 0, question: 0, q_debut: 0, fin_etape: 0, termine: false, compte: false, reponses: [], vu_le: maintenant() });
}

function codeLibre(app) {
  for (let k = 0; k < 20; k++) {
    const c = d.genererCode(aleatoire);
    if (!fn.findOne(app, 'Defi', "code = {:c} && statut != 'fini' && statut != 'annule'", '', { c })) return c;
  }
  return d.genererCode(aleatoire) + String(Math.floor(aleatoire() * 10));
}

/** Jeu du défi du jour : un jeu différent chaque jour (dans l'ordre de la liste). */
function jeuDuJour(jour) {
  const jeux = Object.keys(d.JEUX);
  const n = Math.floor(Date.parse(`${jour}T12:00:00Z`) / 86400000);
  return jeux[((n % jeux.length) + jeux.length) % jeux.length];
}

/** Défi du jour : créé au premier passage du jour (mêmes questions pour tous), ouvert toute la journée. */
function defiDuJour(app) {
  const jour = d.jourParis(new Date());
  let defi = fn.findOne(app, 'Defi', "mode = 'jour' && jour = {:j}", '', { j: jour });
  if (defi) return defi;
  // Ancien défi du jour : fermé (ses joueurs restants sont comptés).
  for (const ancien of app.findRecordsByFilter('Defi', "mode = 'jour' && statut = 'en_cours' && jour != {:j}", '', 20, 0, { j: jour })) {
    terminerDefi(app, ancien, joueursDe(app, ancien.id));
  }
  defi = fn.newRecord(app, 'Defi', { code: codeLibre(app), createur: '', mode: 'jour', statut: 'en_cours', max_joueurs: 100000,
    etapes: construireEtapes(app, [{ type: 'trivia', n: 5 }, { type: jeuDuJour(jour), n: 1 }, { type: 'enigmes', n: 5 }]), invites: [], jour, lance_le: maintenant() });
  app.save(defi);
  return defi;
}

module.exports = { jeuDuJour, aleatoire, maintenant, nomDe, photoDe, construireEtapes, questionPublique, reponseDe, joueursDe, ajouterAuClassement,
  compter, terminerDefi, avancer, enregistrerReponse, etat, nouveauJoueur, codeLibre, defiDuJour };
