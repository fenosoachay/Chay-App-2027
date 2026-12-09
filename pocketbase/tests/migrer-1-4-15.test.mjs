import test from 'node:test';
import assert from 'node:assert/strict';
import { migrer, CHAMPS } from '../scripts/migrer-1-4-15.mjs';

test('1.4.15 : ajoute seulement les champs manquants, puis ne refait rien', async () => {
  const cols = { GalleryImage: [{ name: 'title' }], Paroles: [{ name: 'title' }, { name: 'tempo' }] };
  const vieux = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    const nom = String(u).split('/').pop();
    if (o.method === 'PATCH') { cols[nom] = JSON.parse(o.body).fields; return { ok: true, json: async () => ({}) }; }
    if (o.method === 'POST') { const c = JSON.parse(o.body); cols[c.name] = c.fields; return { ok: true, json: async () => ({}) }; }
    if (!cols[nom]) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, json: async () => ({ fields: cols[nom] }) };
  };
  try {
    const faits = await migrer('http://x', {}, { appliquer: true });
    assert.deepEqual(faits, ['GalleryImage.description', 'Paroles.accords', 'Paroles.tonalite', 'Paroles.capo', 'Paroles.partition_url', 'Karaoke']);
    assert.equal(cols.Paroles.length, 1 + CHAMPS.Paroles.length);
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), []);
  } finally { globalThis.fetch = vieux; }
});
