// 1.4.11 : collection AssistantNote (lecture publique, écriture admins).
import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionAssistantNote, autresCollections, migrer } from '../scripts/migrer-1-4-11.mjs';

test('AssistantNote : fiches publiées lisibles par tous, brouillons par les admins, écriture admins', () => {
  const c = collectionAssistantNote();
  assert.match(c.listRule, /statut = "publie"/);
  assert.match(c.listRule, /admin/);
  assert.deepEqual(c.fields.find((f) => f.name === 'statut').values, ['brouillon', 'publie']);
  assert.match(c.createRule, /admin/);
  const noms = c.fields.map((f) => f.name);
  for (const n of ['question', 'variantes', 'langue', 'reponse', 'versets', 'order', 'created_by_id']) assert.ok(noms.includes(n), n);
  assert.deepEqual(c.fields.find((f) => f.name === 'langue').values, ['fr', 'en', 'es']);
});

test('idempotente : rien à faire si la collection existe ; création sinon', async () => {
  const appels = [];
  const faux = (existe) => async (u, o = {}) => { appels.push([o.method || 'GET', u]); return { ok: existe || o.method === 'POST', status: existe ? 200 : 404, json: async () => ({}), text: async () => '' }; };
  globalThis.fetch = faux(true);
  assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), []);
  globalThis.fetch = faux(false);
  assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), ['AssistantNote', 'AssistantReglage', 'AssistantQuestion', 'AssistantAvis']);
  assert.ok(appels.some(([m]) => m === 'POST'));
});

test('questions et avis : écrits par le serveur seulement, lus par les admins ; réglages lisibles par tous', () => {
  const [reg, q, a] = autresCollections();
  assert.equal(reg.listRule, '');
  for (const c of [q, a]) { assert.equal(c.createRule, null); assert.match(c.listRule, /admin/); }
});
