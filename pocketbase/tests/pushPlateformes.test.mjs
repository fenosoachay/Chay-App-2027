import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const p = chargerLib('pushPlateformes.js');
const cibles = [
  { ref: 'a', user: 'u1', platform: 'android' },
  { ref: 'i', user: 'u2', platform: 'ios' },
  { ref: 'v', user: 'u2', platform: 'ios-voip' },
  { ref: 'j', user: 'u3', platform: 'ios' },
];
const refs = (l) => l.map((t) => t.ref).join(',');

test('appel qui sonne : VoIP pour les iPhone qui l’ont, sans la notification classique en double', () => {
  assert.equal(refs(p.filtrer(cibles, { canal: 'appel' })), 'a,v,j');
});

test('tout le reste (messages, fin de sonnerie) : jamais de VoIP', () => {
  assert.equal(refs(p.filtrer(cibles, { title: 'x' })), 'a,i,j');
  assert.equal(refs(p.filtrer(cibles, { canal: 'appel_fin' })), 'a,i,j');
});

test('texte du jeton de refus', () => {
  assert.equal(p.texteRefus('ap1', 'u2'), 'refus-appel:ap1:u2');
});
