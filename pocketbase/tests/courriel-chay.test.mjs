// 1.4.22 — Service courriel (pocketbase/courriel-chay) : message envoyé, envoi SMTP, tri des e-mails reçus.
import assert from 'node:assert/strict';
import net from 'node:net';
import test from 'node:test';
import { adresse, construireMessage, encoderMot, envoyerSmtp } from '../courriel-chay/smtp.mjs';
import { charge, couperCitation, ignorer } from '../courriel-chay/entrant.mjs';

test('en-têtes : accents encodés, Répondre à, fil de discussion, corps base64', () => {
  assert.equal(encoderMot('Bonjour'), 'Bonjour');
  assert.equal(encoderMot('Église'), `=?UTF-8?B?${Buffer.from('Église').toString('base64')}?=`);
  assert.equal(adresse('Jean', 'jean@x.fr'), '"Jean" <jean@x.fr>');
  assert.throws(() => adresse('x', 'a@b.fr\r\nBcc: z@z.fr'));
  const { messageId, source } = construireMessage({
    de: 'fenosoa@chay.fr', de_nom: 'Fenosoa – Église Chay', a: 'jean@x.fr', a_nom: 'Jean', repondre_a: 'chay@chay.fr',
    repondre_a_nom: 'Église Chay', sujet: 'Re: Baptême', texte: 'Bonjour Jean,\nÀ dimanche !', in_reply_to: '<abc@x.fr>',
    references: ['<abc@x.fr>', 'invalide'],
  });
  assert.match(messageId, /^<[0-9a-f-]+@chay\.fr>$/);
  assert.match(source, /^From: =\?UTF-8\?B\?.+\?= <fenosoa@chay\.fr>\r\n/);
  assert.match(source, /\r\nReply-To: =\?UTF-8\?B\?.+\?= <chay@chay\.fr>\r\n/);
  assert.match(source, /\r\nIn-Reply-To: <abc@x\.fr>\r\nReferences: <abc@x\.fr>\r\n/);
  const corps = source.split('\r\n\r\n')[1].replace(/\r\n/g, '');
  assert.equal(Buffer.from(corps, 'base64').toString('utf8'), 'Bonjour Jean,\r\nÀ dimanche !');
});

test('envoi SMTP : AUTH PLAIN, expéditeur, destinataire, données (faux serveur local)', async () => {
  const recu = { lignes: [], data: '' };
  const serveur = net.createServer((s) => {
    let tampon = '';
    let enData = false;
    s.write('220 faux\r\n');
    s.on('data', (c) => {
      tampon += c.toString();
      let i;
      while ((i = tampon.indexOf('\r\n')) >= 0) {
        const l = tampon.slice(0, i);
        tampon = tampon.slice(i + 2);
        if (enData) {
          if (l === '.') { enData = false; s.write('250 OK\r\n'); } else recu.data += `${l}\n`;
          continue;
        }
        recu.lignes.push(l);
        if (l.startsWith('EHLO')) s.write('250-faux\r\n250 AUTH PLAIN\r\n');
        else if (l.startsWith('AUTH')) s.write('235 ok\r\n');
        else if (l === 'DATA') { enData = true; s.write('354 go\r\n'); } else if (l === 'QUIT') s.end('221 bye\r\n');
        else s.write('250 OK\r\n');
      }
    });
  });
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  const { source } = construireMessage({ de: 'meva@chay.fr', de_nom: 'Meva', a: 'jean@x.fr', sujet: 'Test', texte: '.ligne\nfin' });
  await envoyerSmtp({ hote: '127.0.0.1', port: serveur.address().port, securise: false, utilisateur: 'meva@chay.fr', mdp: 'secret', de: 'meva@chay.fr', a: 'jean@x.fr', source });
  serveur.close();
  assert.equal(recu.lignes[0], 'EHLO chay.fr');
  assert.equal(recu.lignes[1], `AUTH PLAIN ${Buffer.from('\0meva@chay.fr\0secret').toString('base64')}`);
  assert.deepEqual(recu.lignes.slice(2, 5), ['MAIL FROM:<meva@chay.fr>', 'RCPT TO:<jean@x.fr>', 'DATA']);
  assert.match(recu.data, /^From: "Meva" <meva@chay\.fr>\n/);
});

test('envoi SMTP refusé : erreur claire', async () => {
  const serveur = net.createServer((s) => {
    s.write('220 faux\r\n');
    s.on('data', (c) => { s.write(String(c).startsWith('EHLO') ? '250 ok\r\n' : '535 auth refusée\r\n'); });
  });
  await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
  await assert.rejects(envoyerSmtp({ hote: '127.0.0.1', port: serveur.address().port, securise: false, utilisateur: 'u@chay.fr', mdp: 'x', de: 'u@chay.fr', a: 'a@b.fr', source: 'x' }), /SMTP 535/);
  serveur.close();
});

const mail = (o) => ({
  from: { value: [{ address: o.de || 'jean@x.fr', name: o.nom || 'Jean' }] },
  subject: o.sujet || 'Question', text: o.texte || 'Bonjour', messageId: '<m1@x.fr>',
  headers: new Map(Object.entries(o.entetes || {})), attachments: o.pj || [],
});

test('tri : robots, réponses automatiques, listes, spam, nos propres adresses', () => {
  assert.equal(ignorer(mail({}), ['chay@chay.fr']), '');
  assert.equal(ignorer(mail({ de: 'Chay@chay.fr' }), ['chay@chay.fr']), 'notre_adresse');
  assert.equal(ignorer(mail({ de: 'mailer-daemon@ovh.net' })), 'robot');
  assert.equal(ignorer(mail({ entetes: { 'auto-submitted': 'auto-replied' } })), 'reponse_automatique');
  assert.equal(ignorer(mail({ entetes: { 'auto-submitted': 'no' } })), '');
  assert.equal(ignorer(mail({ entetes: { precedence: 'bulk' } })), 'liste');
  assert.equal(ignorer(mail({ entetes: { 'x-spam-flag': 'YES' } })), 'spam');
  assert.equal(ignorer(mail({ sujet: '[SPAM] gagnez' })), 'spam');
});

test('historique cité coupé (Gmail, Outlook, « > »)', () => {
  assert.equal(couperCitation('Merci !\n\nLe lun. 15 déc. 2026 à 10:00, Fenosoa <fenosoa@chay.fr> a écrit :\n> Bonjour'), 'Merci !');
  assert.equal(couperCitation('Merci !\nLe lun. 15 déc. 2026 à 10:00, Fenosoa <fenosoa@chay.fr> a\nécrit :\n> Bonjour'), 'Merci !');
  assert.equal(couperCitation('Ok\n\nOn Mon, Dec 15, 2026 at 10:00 AM Meva <meva@chay.fr> wrote:\n> hi'), 'Ok');
  assert.equal(couperCitation('Oui\n\nDe : Meva <meva@chay.fr>\nEnvoyé : lundi\nObjet : Re: x\n\nancien'), 'Oui');
  assert.equal(couperCitation('Texte\n-----Original Message-----\nvieux'), 'Texte');
  assert.equal(couperCitation('Seulement du texte\nsur deux lignes'), 'Seulement du texte\nsur deux lignes');
});

test('données transmises : expéditeur, sujet, texte, pièces jointes (hors images intégrées)', () => {
  const d = charge(mail({ texte: 'Bonjour\n\nLe 1 déc. 2026, X <x@y.fr> a écrit :\n> vieux', pj: [{ filename: 'a.pdf' }, { filename: 'logo.png', related: true }] }));
  assert.deepEqual(d, { de: 'jean@x.fr', nom: 'Jean', sujet: 'Question', texte: 'Bonjour', message_id: '<m1@x.fr>', pieces: ['a.pdf'] });
});
