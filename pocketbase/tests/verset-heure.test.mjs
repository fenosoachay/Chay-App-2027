// Décembre 2026 : verset du jour à l'heure choisie par chaque membre (pb_hooks/lib/versetHeure.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const v = chargerLib('versetHeure.js');
const local = (hhmm, weekday = 'tue', dateStr = '2026-12-01') => ({ hhmm, weekday, dateStr });

test("envoyé dès l'heure choisie atteinte, pas avant", () => {
  assert.equal(v.aEnvoyer(local('20:59'), '21:00').envoyer, false);
  assert.deepEqual(v.aEnvoyer(local('21:00'), '21:00'), { envoyer: true, date: '2026-12-01' });
  assert.equal(v.aEnvoyer(local('21:04'), '21:00').envoyer, true);
});

test('une heure après 07:00 est bien envoyée (avant : jamais)', () => {
  assert.equal(v.aEnvoyer(local('18:30'), '18:30').envoyer, true);
});

test('rattrapage limité à 6 h', () => {
  assert.equal(v.aEnvoyer(local('13:00'), '07:00').envoyer, true);
  assert.equal(v.aEnvoyer(local('13:01'), '07:00').raison, 'trop_tard');
});

test('jours choisis respectés', () => {
  assert.equal(v.aEnvoyer(local('08:00', 'sun'), '07:00', ['mon', 'tue']).raison, 'jour');
  assert.equal(v.aEnvoyer(local('08:00', 'tue'), '07:00', ['mon', 'tue']).envoyer, true);
});

test('heure absente ou invalide : 07:00', () => {
  assert.equal(v.minutes(''), 420);
  assert.equal(v.minutes('25:00'), 420);
  assert.equal(v.minutes('7:05'), 425);
});
