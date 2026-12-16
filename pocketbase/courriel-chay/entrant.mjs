// 1.4.22 — E-mails reçus sur chay@chay.fr : tri (robots, boucles, spam) et texte à ranger dans l'app.
// Fonctions pures (testées : pocketbase/tests/courriel-chay.test.mjs) ; `parsed` = résultat de mailparser.
const entete = (parsed, nom) => {
  const v = parsed?.headers?.get ? parsed.headers.get(nom) : undefined;
  if (v == null) return '';
  return typeof v === 'string' ? v : (v.value || v.text || String(v));
};

/** Raison de ne PAS ranger ce message dans l'app, ou '' s'il faut le ranger. `nos` : nos propres adresses. */
export function ignorer(parsed, nos = []) {
  const de = String(parsed?.from?.value?.[0]?.address || '').toLowerCase();
  if (!de) return 'sans_expediteur';
  if (nos.map((x) => String(x).toLowerCase()).includes(de)) return 'notre_adresse';
  if (/^(mailer-daemon|postmaster|no-?reply|ne-?pas-?repondre)@/i.test(de)) return 'robot';
  const auto = entete(parsed, 'auto-submitted').toLowerCase();
  if (auto && auto !== 'no') return 'reponse_automatique';
  if (/^(bulk|junk|list)$/i.test(entete(parsed, 'precedence').trim())) return 'liste';
  if (/^yes/i.test(entete(parsed, 'x-spam-flag').trim()) || /^\s*\[?\*{0,5}\s*spam/i.test(String(parsed.subject || ''))) return 'spam';
  return '';
}

/** Coupe l'historique cité sous la réponse (« Le … a écrit : », « -----Original Message----- », lignes « > »). */
export function couperCitation(texte) {
  const lignes = String(texte || '').replace(/\r\n/g, '\n').split('\n');
  const debut = /^\s*(-{2,}\s*(original message|message d'origine|message transféré|forwarded message)\s*-{2,})\s*$/i;
  const ecrit = /^\s*(le|on)\s.{0,300}(a\s+écrit|wrote)\s*:\s*$/i;
  const outlook = /^\s*(de|from)\s*:\s.+$/i;
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    const deux = `${l} ${lignes[i + 1] || ''}`;
    if (i > 0 && (debut.test(l) || ecrit.test(l) || (/^\s*(le|on)\s/i.test(l) && ecrit.test(deux)))) return nettoyer(lignes.slice(0, i));
    if (i > 0 && outlook.test(l) && lignes.slice(i + 1, i + 6).some((x) => /^\s*(envoyé|sent|objet|subject)\s*:/i.test(x))) return nettoyer(lignes.slice(0, i));
  }
  return nettoyer(lignes);
}

function nettoyer(lignes) {
  const l = lignes.slice();
  while (l.length && (/^\s*>/.test(l[l.length - 1]) || !l[l.length - 1].trim())) l.pop();
  return l.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Données envoyées à PocketBase pour un e-mail reçu. */
export function charge(parsed) {
  const exp = parsed?.from?.value?.[0] || {};
  const brut = String(parsed.text || '').trim() || '';
  const pieces = (parsed.attachments || []).filter((a) => !a.related).map((a) => String(a.filename || 'fichier').slice(0, 120));
  return {
    de: String(exp.address || '').toLowerCase(),
    nom: String(exp.name || '').slice(0, 80),
    sujet: String(parsed.subject || '').slice(0, 200),
    texte: (couperCitation(brut) || brut).slice(0, 20000),
    message_id: String(parsed.messageId || '').slice(0, 300),
    pieces: pieces.slice(0, 20),
  };
}
