// 1.4.8 : « C'est pour » sur les playlists (pocketbase/scripts/migrer-1-4-8.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { majDescription, majPlaylist, migrer, REGLE_AUDIENCE } from '../scripts/migrer-1-4-8.mjs';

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
  globalThis.fetch = async (u, o = {}) => {
    appels.push(o.method || 'GET');
    if (u.endsWith('/VideoEnfant')) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => col() };
  };
  try {
    assert.deepEqual(await migrer('http://x', {}, { appliquer: false }), ['Playlist', 'Playlist.description', 'MusicTrack.description', 'Sermon.description', 'Video.description']);
    assert.ok(appels.every((m) => m === 'GET'));
  } finally { globalThis.fetch = fetchAvant; }
});

test('description : ajoutée seulement si absente (musique, playlists, prédications, vidéos)', () => {
  const m = majDescription(col());
  assert.ok(m.fields.some((f) => f.name === 'description' && f.type === 'text'));
  assert.equal(majDescription({ fields: [{ name: 'description' }] }), null);
});
