// 1.4.8 : « C'est pour » hérité des playlists (pb_hooks/lib/audienceHeritee.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const a = chargerLib('audienceHeritee.js');
const PL = { p1: { audience: 'vip', parent_id: '' }, s1: { audience: 'tous', parent_id: 'p1' }, s2: { audience: 'membre', parent_id: 's1' }, o: { audience: 'membre', parent_id: '' }, boucle: { audience: '', parent_id: 'boucle' } };
const lire = (id) => PL[id] || null;

test('la plus réservée gagne : Utilisateur < Membre < VIP', () => {
  assert.equal(a.plusReservee('tous', 'membre'), 'membre');
  assert.equal(a.plusReservee('vip', 'membre', ''), 'vip');
  assert.equal(a.plusReservee('', undefined), 'tous');
});

test('chaîne de playlists : une sous-playlist d\'une playlist VIP est VIP', () => {
  assert.equal(a.audienceChaine('s2', lire), 'vip');
  assert.equal(a.audienceChaine('o', lire), 'membre');
  assert.equal(a.audienceChaine('inconnue', lire), 'tous');
  assert.equal(a.audienceChaine('boucle', lire), 'tous'); // pas de boucle infinie
});

// Faux $app et faux enregistrements PocketBase (getString / set / collection().fields.getByName).
function faux(col, donnees, champs = ['audience', 'parent_id', 'playlist_id', 'resource_type', 'resource_id']) {
  const d = { ...donnees };
  return {
    id: d.id, d,
    collection: () => ({ name: col, fields: { getByName: (n) => (champs.includes(n) ? { name: n } : null) } }),
    getString: (k) => String(d[k] ?? ''),
    set: (k, v) => { d[k] = v; },
  };
}
const APP = {
  findRecordById(col, id) {
    const t = { Playlist: { p1: { audience: 'vip', parent_id: '' }, s1: { audience: 'tous', parent_id: 'p1' } }, MusicTrack: { m1: { audience: 'membre' } } };
    const r = t[col]?.[id];
    if (!r) throw new Error('introuvable');
    return faux(col, { id, ...r });
  },
};

test('1.4.8 hooks : une playlist sans parente garde son choix (bug « Failed to create record »)', () => {
  const r = faux('Playlist', { audience: 'membre', parent_id: '' });
  a.heriterPlaylist(APP, r);
  assert.equal(r.d.audience, 'membre');
  const s = faux('Playlist', { audience: 'tous', parent_id: 's1' });
  a.heriterPlaylist(APP, s);
  assert.equal(s.d.audience, 'vip');
  const sansChamp = faux('Playlist', { parent_id: 'p1' }, ['parent_id']);
  a.heriterPlaylist(APP, sansChamp);
  assert.equal(sansChamp.d.audience, undefined);
});

test('1.4.8 hooks : titre et nouveauté héritent de la playlist et du contenu', () => {
  const t = faux('PlaylistTrack', { audience: 'tous', playlist_id: 's1' });
  a.heriterContenu(APP, t);
  assert.equal(t.d.audience, 'vip');
  const c = faux('Content', { audience: '', resource_type: 'MusicTrack', resource_id: 'm1' });
  a.heriterContenu(APP, c);
  assert.equal(c.d.audience, 'membre');
  const libre = faux('Content', { audience: '' });
  a.heriterContenu(APP, libre);
  assert.equal(libre.d.audience, 'tous');
});
