// 1.4.22 — Adresse chay@chay.fr reliée à l'app (docs/COURRIEL.md).
//  - un e-mail reçu sur chay@chay.fr (lu par le service courriel-chay) ou un message du formulaire du site arrive
//    dans UNE conversation par correspondant, partagée par les membres reliés (COURRIEL_MEMBRES) ;
//  - une réponse écrite dans cette conversation part par e-mail depuis l'adresse @chay.fr du membre qui répond
//    (« Fenosoa – Église Chay <fenosoa@chay.fr> »), avec « Répondre à » chay@chay.fr : la suite revient dans l'app.
// Règles pures testées : pocketbase/tests/courrielChay.test.mjs.

const MAX_TEXTE = 20000;
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/;

/** COURRIEL_MEMBRES = « uid:adresse@chay.fr:Prénom, … » -> [{ uid, email, nom }]. */
function liens(valeur) {
  return String(valeur || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
    const [uid = '', email = '', nom = ''] = x.split(':').map((y) => String(y || '').trim());
    return { uid, email: email.toLowerCase(), nom: nom || '' };
  }).filter((l) => /^[A-Za-z0-9]{1,32}$/.test(l.uid) && EMAIL_RE.test(l.email));
}

function emailValide(e) {
  const v = String(e || '').trim().toLowerCase();
  return EMAIL_RE.test(v) && v.length <= 254 ? v : '';
}

/** « Re: » une seule fois. */
function sujetReponse(sujet) {
  const s = String(sujet || '').trim() || 'Votre message à l’Église Chay';
  return /^(re|tr|fwd?)\s*:/i.test(s) ? s.slice(0, 200) : `Re: ${s}`.slice(0, 200);
}

/** Texte affiché dans l'app pour un message reçu. */
function texteEntrant(d) {
  const lignes = [];
  if (d.date) lignes.push(`📅 Reçu le ${d.date}`);
  if (d.source === 'site') lignes.push('🌐 Message du formulaire du site chay.fr');
  if (d.sujet) lignes.push(`Objet : ${String(d.sujet).slice(0, 200)}`);
  const corps = String(d.texte || '').trim();
  const pieces = (Array.isArray(d.pieces) ? d.pieces : []).map((p) => String(p).slice(0, 120)).filter(Boolean).slice(0, 20);
  let t = `${lignes.join('\n')}${lignes.length ? '\n\n' : ''}${corps || '(message vide)'}`;
  if (pieces.length) t += `\n\n📎 ${pieces.length > 1 ? `${pieces.length} pièces jointes` : 'Pièce jointe'} (voir la boîte e-mail) : ${pieces.join(', ')}`;
  return t.slice(0, MAX_TEXTE);
}

// Signature des réponses : partie personnelle (écrite par chaque membre dans l'app, users.signature_courriel)
// puis bloc fixe de l'église, le même pour tous.
const SIGNATURE_FIXE = 'Église Chay\nhttps://chay.fr\nchay@chay.fr';
const MAX_SIGNATURE = 500;

function nettoyerSignature(t) {
  return String(t || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trimEnd()).join('\n').trim()
    .replace(/\n{3,}/g, '\n\n').slice(0, MAX_SIGNATURE);
}

/** Texte envoyé : message, séparateur « -- », signature personnelle (ou le prénom), bloc fixe de l'église. */
function avecSignature(texte, perso, nomDefaut) {
  const p = nettoyerSignature(perso) || String(nomDefaut || '').trim();
  return `${String(texte || '').trimEnd()}\n\n-- \n${p ? `${p}\n\n` : ''}${SIGNATURE_FIXE}`;
}

/** Fil des Message-ID (pour que la réponse se range dans la même discussion chez le correspondant). */
function fil(references, messageId) {
  const l = (Array.isArray(references) ? references : []).filter((x) => typeof x === 'string' && x);
  if (messageId && l.indexOf(messageId) === -1) l.push(messageId);
  return l.slice(-10);
}

/** « 2026-03-12 14:05:00.000Z » -> « 12/03/2026 » (date d'un ancien message importé). */
function dateFr(pbDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(pbDate || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

function nomConversation(nom, email) {
  return `✉️ ${String(nom || '').trim() || email}`.slice(0, 80);
}

// ── Avec la base (hooks) ─────────────────────────────────────────────────────

function membresRelies() {
  return liens($os.getenv('COURRIEL_MEMBRES')).filter((l) => {
    try { return !$app.findRecordById('users', l.uid).getBool('disabled'); } catch (_) { return false; }
  });
}

function lireJson(rec, champ, defaut) {
  try {
    const t = rec.getString(champ);
    return t ? JSON.parse(t) : defaut;
  } catch (_) {
    return defaut;
  }
}

/** Conversation e-mail d'un correspondant (créée au besoin), membres reliés à jour. */
function conversationDe(app, email, nom, sujet, membres) {
  const fn = require(`${__hooks}/lib/fn.js`);
  const ids = membres.map((m) => m.uid);
  const rows = app.findRecordsByFilter('Conversation', "type = 'group' && courriel.email = {:e}", '-created', 5, 0, { e: email });
  let conv = null;
  for (const r of rows) if (!lireJson(r, 'supprime', null)) { conv = r; break; }
  if (!conv) {
    conv = fn.newRecord(app, 'Conversation', {
      type: 'group', name: nomConversation(nom, email), participant_ids: ids, admin_id: ids[0], created_by_id: ids[0],
      courriel: { email, nom: nom || '', sujet: sujet || '', references: [] },
    });
    app.save(conv);
    return conv;
  }
  const c = lireJson(conv, 'courriel', {}) || {};
  const actuels = lireJson(conv, 'participant_ids', []) || [];
  const tous = actuels.concat(ids.filter((id) => actuels.indexOf(id) === -1));
  conv.set('participant_ids', tous);
  conv.set('courriel', Object.assign({}, c, { email, nom: nom || c.nom || '', sujet: sujet || c.sujet || '' }));
  // Supprimée « pour moi » : elle réapparaît (comme pour un nouveau message ordinaire).
  return conv;
}

/**
 * Message reçu (e-mail ou formulaire du site) : rangé dans la conversation du correspondant, push aux membres.
 * d = { de, nom, sujet, texte, message_id, references, pieces, source: 'email' | 'site' }.
 */
function recevoir(app, d, options) {
  const silencieux = Boolean(options && options.silencieux);
  const fn = require(`${__hooks}/lib/fn.js`);
  const membres = membresRelies();
  if (!membres.length) return { ok: false, raison: 'aucun_membre_relie' };
  const email = emailValide(d.de);
  if (!email) return { ok: false, raison: 'adresse_invalide' };
  const messageId = String(d.message_id || '').slice(0, 300);
  if (messageId) {
    const deja = app.findRecordsByFilter('Message', 'courriel.message_id = {:m}', '', 1, 0, { m: messageId });
    if (deja.length) return { ok: true, doublon: true, message_id: deja[0].id };
  }
  const systeme = require(`${__hooks}/lib/signalements.js`).compteSysteme(app);
  if (!systeme) return { ok: false, raison: 'compte_systeme_absent' };
  const nom = String(d.nom || '').trim().slice(0, 80);
  const sujet = String(d.sujet || '').trim().slice(0, 200);
  const conv = conversationDe(app, email, nom, sujet, membres);
  const c = lireJson(conv, 'courriel', {}) || {};
  conv.set('courriel', Object.assign({}, c, { references: fil(c.references, messageId), dernier_id: messageId || c.dernier_id || '' }));
  const texte = texteEntrant({ sujet, texte: d.texte, pieces: d.pieces, source: d.source, date: d.date });
  // Import d'anciens messages : la conversation garde sa place (date d'origine), sans remonter en tête.
  const at = silencieux && d.at ? String(d.at) : new Date().toISOString();
  if (!silencieux || !conv.getString('last_message_at') || conv.getString('last_message_at') < at) {
    conv.set('last_message_text', texte.slice(0, 200));
    conv.set('last_message_at', at);
  }
  app.save(conv);
  const msg = fn.newRecord(app, 'Message', {
    conversation_id: conv.id,
    participant_ids: lireJson(conv, 'participant_ids', []),
    sender_id: systeme.id,
    sender_name: nom || email,
    text: texte,
    image_url: '',
    reply_to_id: '',
    // Import des anciens messages (silencieux) : déjà lus, sans notification.
    read_by: silencieux ? [systeme.id].concat(membres.map((m) => m.uid)) : [systeme.id],
    created_by_id: systeme.id,
    courriel: { sens: 'entrant', de: email, nom, sujet, message_id: messageId, source: d.source === 'site' ? 'site' : 'email' },
  });
  app.save(msg);
  if (silencieux) return { ok: true, conversation_id: conv.id, message_id: msg.id };
  try {
    require(`${__hooks}/lib/notifications.js`).messagePush(msg);
  } catch (_) {
    app.logger().warn('[courriel] message reçu, notification impossible');
  }
  return { ok: true, conversation_id: conv.id, message_id: msg.id };
}

/** Réponse écrite dans une conversation e-mail : envoyée par le service courriel-chay. Statut noté sur le message. */
function envoyerReponse(app, conv, message, caller) {
  const c = lireJson(conv, 'courriel', null);
  if (!c || !c.email) return null;
  const lien = liens($os.getenv('COURRIEL_MEMBRES')).find((l) => l.uid === caller.id);
  const url = String($os.getenv('COURRIEL_URL') || '').replace(/\/+$/, '');
  const secret = String($os.getenv('COURRIEL_SECRET') || '');
  const sujet = sujetReponse(c.sujet);
  let statut = { sens: 'sortant', a: c.email, sujet, statut: 'echec', erreur: '' };
  if (!lien) statut.erreur = 'Votre compte n’est relié à aucune adresse @chay.fr.';
  else if (!url || secret.length < 32) statut.erreur = 'Envoi d’e-mails non configuré sur le serveur.';
  else {
    const nom = lien.nom || [caller.getString('first_name'), caller.getString('last_name')].filter(Boolean).join(' ') || 'Église Chay';
    try {
      const res = $http.send({
        url: `${url}/envoyer`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Chay-Courriel-Secret': secret },
        body: JSON.stringify({
          de: lien.email, de_nom: `${nom} – Église Chay`, a: c.email, a_nom: c.nom || '', sujet,
          texte: avecSignature(message.getString('text'), caller.getString('signature_courriel'), nom), in_reply_to: c.dernier_id || '', references: Array.isArray(c.references) ? c.references : [],
        }),
        timeout: 40,
      });
      let r = {};
      try { r = JSON.parse(toString(res.body)); } catch (_) { r = {}; }
      if (res.statusCode === 200 && r.ok) statut = { sens: 'sortant', a: c.email, sujet, statut: 'envoye', de: lien.email, message_id: String(r.message_id || '') };
      else statut.erreur = String(r.erreur || `Envoi refusé (HTTP ${res.statusCode}).`).slice(0, 200);
    } catch (_) {
      statut.erreur = 'Service d’e-mail injoignable.';
    }
  }
  message.set('courriel', statut);
  app.save(message);
  if (statut.statut === 'envoye' && statut.message_id) {
    conv.set('courriel', Object.assign({}, c, { references: fil(c.references, statut.message_id) }));
    app.save(conv);
  }
  return statut;
}

module.exports = {
  MAX_TEXTE, SIGNATURE_FIXE, MAX_SIGNATURE, nettoyerSignature, avecSignature, dateFr, liens, emailValide, sujetReponse, texteEntrant, fil, nomConversation, lireJson,
  membresRelies, recevoir, envoyerReponse,
};
