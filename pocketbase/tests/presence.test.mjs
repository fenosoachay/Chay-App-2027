// 1.4.35 : présence à l'heure du serveur, recopiée sur les profils en double (pb_hooks/lib/presence.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const p = chargerLib('presence.js');

test('heure serveur : ISO UTC', () => {
  assert.equal(p.heureServeur(Date.UTC(2026, 11, 30, 14, 5, 0)), '2026-12-30T14:05:00.000Z');
});

test('doublon en retard : vide ou plus ancien seulement (pas de boucle entre doublons)', () => {
  const n = '2026-12-30 14:05:00.000Z';
  assert.equal(p.doublonEnRetard('', n), true);
  assert.equal(p.doublonEnRetard('2026-11-30 10:00:00.000Z', n), true);
  assert.equal(p.doublonEnRetard(n, n), false);
  assert.equal(p.doublonEnRetard('2026-12-30T14:06:00.000Z', n), false);
  assert.equal(p.doublonEnRetard('2026-11-30', ''), false);
});
