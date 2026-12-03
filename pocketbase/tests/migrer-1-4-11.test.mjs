// 1.4.11 : collection AssistantNote (lecture publique, écriture admins).
import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionAssistantNote, migrer } from '../scripts/migrer-1-4-11.mjs';

test('AssistantNote : champs, lecture publique, écriture admins', () => {
  const c = collectionAssistantNote();
  assert.equal(c.listRule, '');
  assert.equal(c.viewRule, '');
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
  assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), ['AssistantNote']);
  assert.ok(appels.some(([m]) => m === 'POST'));
});
