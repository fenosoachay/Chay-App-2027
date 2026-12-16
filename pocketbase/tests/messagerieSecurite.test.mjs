import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const s = chargerLib('messagerieSecurite.js');
const membres = [{ id: 'a', prenom: 'Hélène', nom: 'Rabe' }, { id: 'b', prenom: 'Jean', nom: 'Paul' }, { id: 'c', prenom: 'Jeanne', nom: 'D' }];

test('mentions : @Prénom ou @Prénom Nom, sans accents, mot entier', () => {
  assert.deepEqual(s.mentionnes('Merci @helene !', membres, 'x'), ['a']);
  assert.deepEqual(s.mentionnes('@Jean Paul tu viens ?', membres, 'x'), ['b']);
  assert.deepEqual(s.mentionnes('@Jeanne oui', membres, 'x'), ['c']); // pas Jean
  assert.deepEqual(s.mentionnes('bonjour à tous', membres, 'x'), []);
  assert.deepEqual(s.mentionnes('@Jean', membres, 'b'), []); // jamais soi-même
});

test('type de notification : réponse > mention > message', () => {
  assert.equal(s.typeNotification('a', 'a', ['a']), 'reponse');
  assert.equal(s.typeNotification('b', 'a', ['b']), 'mention');
  assert.equal(s.typeNotification('c', 'a', ['b']), 'message');
  assert.equal(s.titre('reponse', 'Marie', 'Chorale'), 'Marie a répondu à votre message');
  assert.equal(s.titre('mention', 'Marie', 'Chorale'), 'Marie vous a mentionné dans « Chorale »');
});

test('blocages', () => {
  assert.deepEqual(s.bloquer(['x'], 'y', true), ['x', 'y']);
  assert.deepEqual(s.bloquer(['x', 'y'], 'y', false), ['x']);
  assert.deepEqual(s.bloquer(['y'], 'y', true), ['y']);
  assert.match(s.raisonBlocage(['b'], [], 'a', 'b'), /Vous avez bloqué/);
  assert.match(s.raisonBlocage([], ['a'], 'a', 'b'), /ne pouvez pas/);
  assert.equal(s.raisonBlocage([], [], 'a', 'b'), '');
});
