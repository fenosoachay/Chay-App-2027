// 1.4.32 : compteur de messages non lus et « marquer lu » côté serveur (pb_hooks/lib/messagesLus.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const l = chargerLib('messagesLus.js');
const msg = (o) => ({ conversation_id: 'c1', sender_id: 'b', participant_ids: ['a', 'b'], read_by: ['b'], text: 'Salut', created: '2026-12-10 10:00:00.000Z', ...o });
const conv = (o) => ({ id: 'c1', participant_ids: ['a', 'b'], ...o });

test('un message reçu non lu compte ; lu, envoyé par moi ou pas pour moi : non', () => {
  assert.equal(l.compter([msg()], { c1: conv() }, 'a'), 1);
  assert.equal(l.compter([msg({ read_by: ['b', 'a'] })], { c1: conv() }, 'a'), 0);
  assert.equal(l.compter([msg({ sender_id: 'a' })], { c1: conv() }, 'a'), 0);
  assert.equal(l.compter([msg({ participant_ids: ['b', 'c'] })], { c1: conv() }, 'a'), 0);
});

test('read_by absent ou en texte JSON', () => {
  assert.equal(l.compter([msg({ read_by: null })], { c1: conv() }, 'a'), 1);
  assert.equal(l.compter([msg({ read_by: '["b","a"]' })], { c1: conv() }, 'a'), 0);
});

test('invisible dans ma liste : pas compté (groupe quitté ou supprimé, conversation retirée, sans contenu)', () => {
  assert.equal(l.compter([msg()], { c1: conv({ participant_ids: ['b'] }) }, 'a'), 0, 'groupe quitté');
  assert.equal(l.compter([msg()], { c1: conv({ supprime: true }) }, 'a'), 0, 'groupe supprimé');
  assert.equal(l.compter([msg()], {}, 'a'), 0, 'conversation effacée');
  assert.equal(l.compter([msg()], { c1: conv({ masques: { a: '2026-12-11T00:00:00.000Z' } }) }, 'a'), 0, 'retirée de ma liste');
  assert.equal(l.compter([msg({ created: '2026-12-12 08:00:00.000Z' })], { c1: conv({ masques: { a: '2026-12-11T00:00:00.000Z' } }) }, 'a'), 1, 'nouveau message après');
  assert.equal(l.compter([msg({ text: '' })], { c1: conv() }, 'a'), 0);
  assert.equal(l.compter([msg({ text: '', piece_jointe: { url: 'https://x/v.mp3' } })], { c1: conv() }, 'a'), 1);
});

test("marquer lu : j'ajoute mon id sans effacer les autres lecteurs", () => {
  assert.deepEqual(l.ajouterLecteur(['b', 'c'], 'a'), ['b', 'c', 'a']);
  assert.deepEqual(l.ajouterLecteur(['b', 'a'], 'a'), ['b', 'a']);
  assert.deepEqual(l.ajouterLecteur(null, 'a'), ['a']);
});
