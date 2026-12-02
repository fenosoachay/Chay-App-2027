// 1.4.8 : « C'est pour » sur les playlists (pocketbase/scripts/migrer-1-4-8.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { majPlaylist, migrer, REGLE_AUDIENCE } from '../scripts/migrer-1-4-8.mjs';

const col = (o = {}) => ({ listRule: '@request.auth.id != ""', viewRule: '@request.auth.id != ""', fields: [{ name: 'name' }], ...o });

test('Playlist : champ audience ajouté et lecture selon le niveau, règle existante gardée', () => {
  const m = majPlaylist(col());
  assert.ok(m.fields.some((f) => f.name === 'audience' && f.values.join() === 'tous,membre,vip'));
  assert.equal(m.listRule, `(@request.auth.id != "") && ${REGLE_AUDIENCE}`);
  assert.equal(m.viewRule, m.listRule);
});

test('Playlist : idempotente ; règle null (superusers) inchangée', () => {
  const deja = majPlaylist(col());
  assert.equal(majPlaylist({ ...col(), ...deja }), null);
  assert.equal(majPlaylist(col({ listRule: null, viewRule: null })).listRule, null);
});

test('migrer : simulation sans écriture', async () => {
  const appels = [];
  const fetchAvant = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => { appels.push(o.method || 'GET'); return { ok: true, json: async () => col() }; };
  try {
    assert.deepEqual(await migrer('http://x', {}, { appliquer: false }), ['Playlist']);
    assert.deepEqual(appels, ['GET']);
  } finally { globalThis.fetch = fetchAvant; }
});
