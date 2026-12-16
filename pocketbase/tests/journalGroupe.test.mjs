import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const j = chargerLib('journalGroupe.js');
const noms = { a: 'Marie', b: 'Paul', c: 'Jean', d: 'Léa' };
const nomDe = (id) => noms[id] || '';
const g = (o) => Object.assign({ type: 'group', participant_ids: ['a', 'b', 'c'], name: 'Chorale', photo_url: 'p1', admin_id: 'a' }, o);

test('ajout, retrait, départ', () => {
  const ev = j.changements(g(), g({ participant_ids: ['a', 'c', 'd'] }), 'a');
  assert.deepEqual(ev.map((e) => e.action), ['ajout', 'retrait']);
  assert.equal(j.texte(ev[0], nomDe), 'Marie a ajouté Léa au groupe');
  assert.equal(j.texte(ev[1], nomDe), 'Marie a retiré Paul du groupe');
  const dep = j.changements(g(), g({ participant_ids: ['a', 'c'] }), 'b');
  assert.deepEqual(dep.map((e) => e.action), ['depart']);
  assert.equal(j.texte(dep[0], nomDe), 'Paul a quitté le groupe');
});

test('nom, photo, description, administrateur', () => {
  const ev = j.changements(g(), g({ name: 'Chorale Chay', photo_url: 'p2', description: 'x', admin_id: 'c' }), 'a');
  assert.deepEqual(ev.map((e) => e.action), ['nom', 'photo', 'description', 'admin']);
  assert.equal(j.texte(ev[0], nomDe), 'Marie a renommé le groupe « Chorale Chay »');
  assert.equal(j.texte(ev[3], nomDe), 'Jean est maintenant administrateur du groupe');
});

test('rien pour une conversation directe ou sans changement', () => {
  assert.deepEqual(j.changements(g({ type: 'direct' }), g({ type: 'direct', name: 'x' }), 'a'), []);
  assert.deepEqual(j.changements(g(), g(), 'a'), []);
});

test('plusieurs ajouts : « A, B et C »', () => {
  const ev = j.changements(g({ participant_ids: ['a'] }), g({ participant_ids: ['a', 'b', 'c', 'd'] }), 'a');
  assert.equal(j.texte(ev[0], nomDe), 'Marie a ajouté Paul, Jean et Léa au groupe');
});

test('création, suppression, successeur, masquer', () => {
  assert.equal(j.texte({ action: 'creation', acteur: 'a', valeur: 'Chorale' }, nomDe), 'Marie a créé le groupe « Chorale »');
  assert.equal(j.texte({ action: 'suppression', acteur: 'a' }, nomDe), 'Marie a supprimé le groupe');
  assert.equal(j.successeur(['a', 'b'], 'a'), 'b');
  assert.equal(j.successeur(['a'], 'a'), '');
  assert.deepEqual(j.masquer({ x: '1' }, 'a', '2'), { x: '1', a: '2' });
  assert.deepEqual(j.masquer(null, 'a', '2'), { a: '2' });
});
