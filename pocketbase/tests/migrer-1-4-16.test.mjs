import test from 'node:test';
import assert from 'node:assert/strict';
import { migrer, collectionBibleReglage } from '../scripts/migrer-1-4-16.mjs';

test('1.4.16 : crée BibleReglage une seule fois', async () => {
  const cols = {};
  const vieux = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    const nom = String(u).split('/').pop();
    if (o.method === 'POST') { const c = JSON.parse(o.body); cols[c.name] = c; return { ok: true, json: async () => ({}) }; }
    if (!cols[nom]) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, json: async () => cols[nom] };
  };
  try {
    assert.deepEqual(await migrer('http://x', {}, { appliquer: false }), ['BibleReglage']);
    assert.equal(cols.BibleReglage, undefined, 'simulation : rien écrit');
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), ['BibleReglage']);
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), []);
    const c = collectionBibleReglage();
    assert.equal(c.updateRule, '@request.auth.role = "admin"');
    assert.ok(c.fields.some((f) => f.name === 'valeur' && f.max >= 5000));
  } finally { globalThis.fetch = vieux; }
});
