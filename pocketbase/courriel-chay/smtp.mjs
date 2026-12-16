// 1.4.22 — Envoi SMTP minimal (sans dépendance) : message texte UTF-8, TLS direct (OVH : ssl0.ovh.net:465).
// Testé : pocketbase/tests/courriel-chay.test.mjs (avec un faux serveur SMTP local).
import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';

const SANS_RETOUR = /[\r\n]/;

/** Mot d'en-tête : tel quel s'il est en ASCII, sinon encodé (RFC 2047, UTF-8, base64). */
export function encoderMot(s) {
  const t = String(s || '').replace(/[\r\n]+/g, ' ');
  if (/^[\x20-\x7e]*$/.test(t)) return t;
  return `=?UTF-8?B?${Buffer.from(t, 'utf8').toString('base64')}?=`;
}

export function adresse(nom, email) {
  if (SANS_RETOUR.test(String(email)) || !/^[^\s@<>]+@[^\s@<>]+$/.test(String(email))) throw new Error('adresse invalide');
  const n = String(nom || '').replace(/["\r\n]/g, '').trim();
  if (!n) return `<${email}>`;
  return /^[\x20-\x7e]*$/.test(n) ? `"${n}" <${email}>` : `${encoderMot(n)} <${email}>`;
}

const idValide = (id) => typeof id === 'string' && /^<[^<>\s\r\n]{3,250}>$/.test(id);

/** Message complet (en-têtes + corps base64), lignes CRLF. */
export function construireMessage(m) {
  const domaine = String(m.de).split('@')[1] || 'chay.fr';
  const messageId = m.message_id || `<${crypto.randomUUID()}@${domaine}>`;
  const entetes = [
    `From: ${adresse(m.de_nom, m.de)}`,
    `To: ${adresse(m.a_nom, m.a)}`,
    m.repondre_a ? `Reply-To: ${adresse(m.repondre_a_nom || '', m.repondre_a)}` : '',
    `Subject: ${encoderMot(m.sujet)}`,
    `Date: ${(m.date || new Date()).toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${messageId}`,
    idValide(m.in_reply_to) ? `In-Reply-To: ${m.in_reply_to}` : '',
    (m.references || []).filter(idValide).length ? `References: ${(m.references || []).filter(idValide).join(' ')}` : '',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    'Auto-Submitted: no',
  ].filter(Boolean);
  const corps = Buffer.from(String(m.texte || '').replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n');
  return { messageId, source: `${entetes.join('\r\n')}\r\n\r\n${corps}\r\n` };
}

/** Envoi SMTP (AUTH PLAIN). { hote, port, securise, utilisateur, mdp, de, a, source, delaiMs } -> Promise<void>. */
export function envoyerSmtp(o) {
  return new Promise((ok, ko) => {
    if (SANS_RETOUR.test(o.de) || SANS_RETOUR.test(o.a)) { ko(new Error('adresse invalide')); return; }
    const socket = o.securise
      ? tls.connect({ host: o.hote, port: o.port, servername: o.hote })
      : net.connect({ host: o.hote, port: o.port });
    let tampon = '';
    let lignes = [];
    let attente = null;
    let fini = false;
    const finir = (err) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      socket.destroy();
      if (err) ko(err); else ok();
    };
    const minuteur = setTimeout(() => finir(new Error('délai SMTP dépassé')), o.delaiMs || 30000);
    socket.on('error', (e) => finir(new Error(`connexion SMTP impossible (${e.code || 'erreur'})`)));
    socket.on('data', (c) => {
      tampon += c.toString('utf8');
      let i;
      while ((i = tampon.indexOf('\r\n')) >= 0) {
        const l = tampon.slice(0, i);
        tampon = tampon.slice(i + 2);
        lignes.push(l);
        if (/^\d{3} /.test(l) || /^\d{3}$/.test(l)) {
          const rep = { code: Number(l.slice(0, 3)), texte: lignes.join('\n') };
          lignes = [];
          const a = attente;
          attente = null;
          if (a) a(rep);
        }
      }
    });
    const reponse = () => new Promise((r) => { attente = r; });
    const cmd = async (ligne, attendu) => {
      if (ligne !== null) socket.write(`${ligne}\r\n`);
      const r = await reponse();
      if (!attendu.includes(r.code)) throw new Error(`SMTP ${r.code} à « ${String(ligne || 'connexion').split(' ')[0]} »`);
      return r;
    };
    (async () => {
      await cmd(null, [220]);
      await cmd(`EHLO ${String(o.de).split('@')[1] || 'chay.fr'}`, [250]);
      if (o.utilisateur) await cmd(`AUTH PLAIN ${Buffer.from(`\0${o.utilisateur}\0${o.mdp || ''}`, 'utf8').toString('base64')}`, [235]);
      await cmd(`MAIL FROM:<${o.de}>`, [250]);
      await cmd(`RCPT TO:<${o.a}>`, [250, 251]);
      await cmd('DATA', [354]);
      const donnees = String(o.source).replace(/\r\n\./g, '\r\n..');
      await cmd(`${donnees}${donnees.endsWith('\r\n') ? '' : '\r\n'}.`, [250]);
      socket.write('QUIT\r\n');
      finir();
    })().catch(finir);
  });
}
