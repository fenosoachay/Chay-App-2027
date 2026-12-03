// 1.4.9 : message de bienvenue de « Chay » (pb_hooks/lib/bienvenue.js) reconnu par l'appli (src/lib/bienvenue.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';
import { estBienvenue, DEBUT_MALGACHE } from '../../src/lib/bienvenue.js';

const b = chargerLib('bienvenue.js');

test('Shalom + prénom seul, phrase malgache, bienvenue en français, signature', () => {
  const t = b.texteBienvenue('Hery Jean');
  assert.match(t, /^Shalom Hery ! 🕊️\n/);
  assert.ok(t.includes("Tongasoa eto amin'ny Application an'ny Fiangonana Chay."));
  assert.ok(t.includes("Bienvenue sur l'application de l'Église Chay !"));
  assert.ok(t.endsWith("— L'équipe de l'Église Chay"));
  assert.match(b.texteBienvenue(''), /^Shalom ! /);
});

test("l'appli reconnaît le message (et seulement lui)", () => {
  assert.equal(DEBUT_MALGACHE, b.DEBUT_MALGACHE);
  assert.equal(estBienvenue(b.texteBienvenue('Hery')), true);
  assert.equal(estBienvenue('Shalom, le problème technique que vous avez signalé a été résolu'), false);
  assert.equal(estBienvenue(''), false);
});
