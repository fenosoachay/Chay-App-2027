// 1.4.11 : contrôle de l'assistant biblique (pb_hooks/lib/assistantControle.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const c = chargerLib('assistantControle.js');

test('même question, autre écriture : même clé', () => {
  assert.equal(c.cleQuestion('Qui est Melchisédek ?'), c.cleQuestion('qui est  melchisedek'));
});

test('question : courte refusée, langue inconnue → fr', () => {
  assert.equal(c.lireQuestion({ question: '?!' }).ok, false);
  assert.deepEqual(c.lireQuestion({ question: ' Qui a écrit l’Apocalypse ? ', langue: 'xx' }), { ok: true, question: 'Qui a écrit l’Apocalypse ?', langue: 'fr', cle: 'qui a ecrit l apocalypse' });
});

test('avis : haut ou bas ; commentaire seulement pour 👎', () => {
  assert.equal(c.lireAvis({ question: 'Qui est Moïse ?', avis: 'moyen' }).ok, false);
  assert.equal(c.lireAvis({ question: 'Qui est Moïse ?', avis: 'haut', commentaire: 'x' }).commentaire, '');
  assert.equal(c.lireAvis({ question: 'Qui est Moïse ?', avis: 'bas', commentaire: ' pas clair ' }).commentaire, 'pas clair');
});

test('limite : 30 par heure et par IP, remise à zéro chaque heure', () => {
  let etat = null;
  let r;
  for (let i = 0; i < 31; i += 1) { r = c.compter(etat, '1.2.3.4', 3600000 * 5 + 10); etat = r.etat; }
  assert.equal(r.depasse, true);
  assert.equal(c.compter(etat, '5.6.7.8', 3600000 * 5 + 20).depasse, false);
  assert.equal(c.compter(etat, '1.2.3.4', 3600000 * 6 + 1).depasse, false);
});
