import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const c = chargerLib('courrielChay.js');

test('membres reliés : uid:adresse:prénom, entrées invalides ignorées', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(c.liens('abc123:Fenosoa@Chay.fr:Fenosoa, def456:meva@chay.fr:Meva, mauvais, x:pas-une-adresse:Y'))), [
    { uid: 'abc123', email: 'fenosoa@chay.fr', nom: 'Fenosoa' },
    { uid: 'def456', email: 'meva@chay.fr', nom: 'Meva' },
  ]);
  assert.equal(c.liens('').length, 0);
});

test('sujet de réponse : « Re: » une seule fois, sujet par défaut', () => {
  assert.equal(c.sujetReponse('Baptême'), 'Re: Baptême');
  assert.equal(c.sujetReponse('RE: Baptême'), 'RE: Baptême');
  assert.equal(c.sujetReponse(''), 'Re: Votre message à l’Église Chay');
});

test('texte affiché : source, objet, corps, pièces jointes', () => {
  assert.equal(c.texteEntrant({ sujet: 'Question', texte: 'Bonjour', source: 'email' }), 'Objet : Question\n\nBonjour');
  assert.equal(c.texteEntrant({ sujet: 'Visite', texte: 'Salut', source: 'site' }), '🌐 Message du formulaire du site chay.fr\nObjet : Visite\n\nSalut');
  assert.match(c.texteEntrant({ texte: '', pieces: ['a.pdf', 'b.jpg'] }), /\(message vide\)\n\n📎 2 pièces jointes \(voir la boîte e-mail\) : a\.pdf, b\.jpg$/);
  assert.equal(c.texteEntrant({ texte: 'x'.repeat(30000) }).length, c.MAX_TEXTE);
});

test('fil des Message-ID : sans doublon, 10 au plus', () => {
  assert.deepEqual(c.fil(['<a>'], '<b>'), ['<a>', '<b>']);
  assert.deepEqual(c.fil(['<a>'], '<a>'), ['<a>']);
  assert.equal(c.fil(Array.from({ length: 12 }, (_, i) => `<${i}>`), '<z>').length, 10);
});

test('adresses et nom de conversation', () => {
  assert.equal(c.emailValide(' Jean@Exemple.FR '), 'jean@exemple.fr');
  assert.equal(c.emailValide('jean@'), '');
  assert.equal(c.nomConversation('', 'jean@exemple.fr'), '✉️ jean@exemple.fr');
  assert.equal(c.nomConversation('Jean Rabe', 'jean@exemple.fr'), '✉️ Jean Rabe');
});

test('import des anciens messages : date d’origine', () => {
  assert.equal(c.dateFr('2026-03-12 14:05:00.000Z'), '12/03/2026');
  assert.equal(c.dateFr(''), '');
  assert.equal(c.texteEntrant({ sujet: 'Visite', texte: 'Salut', source: 'site', date: '12/03/2026' }), '📅 Reçu le 12/03/2026\n🌐 Message du formulaire du site chay.fr\nObjet : Visite\n\nSalut');
});

test('signature : partie personnelle puis bloc fixe de l’église', () => {
  assert.equal(c.avecSignature('Bonjour Jean,\nÀ dimanche.  ', 'Fenosoa Rabe\nPasteur\n06 00 00 00 00', 'Fenosoa'),
    'Bonjour Jean,\nÀ dimanche.\n\n-- \nFenosoa Rabe\nPasteur\n06 00 00 00 00\n\nÉglise Chay\nhttps://chay.fr\nchay@chay.fr');
  assert.equal(c.avecSignature('Merci', '', 'Meva'), 'Merci\n\n-- \nMeva\n\nÉglise Chay\nhttps://chay.fr\nchay@chay.fr');
  assert.equal(c.nettoyerSignature('  a  \r\n\n\n\nb '), 'a\n\nb');
  assert.equal(c.nettoyerSignature('x'.repeat(600)).length, c.MAX_SIGNATURE);
});
