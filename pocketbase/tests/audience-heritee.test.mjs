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
