// Comptes inactifs (pb_hooks/lib/inactivite.js). Lancement : node --test pocketbase/tests/inactivite.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const lib = chargerLib('inactivite.js');
const J = lib.JOUR;
const t = (s) => Date.parse(s);
const mail = { escapeHtml: (s) => s, shell: (titre, corps) => `${titre}|${corps}`, paragraph: (s) => s, button: (u, l) => `[${l}]`, appUrl: () => 'https://membres.chay.fr' };

test('avant le 11 janvier 2027 : rien ne se passe', () => {
  assert.equal(lib.decision({ role: 'user', created: '2020-01-01 00:00:00.000Z' }, t('2027-01-10T12:00:00Z')), 'attendre');
});

test('admins jamais concernés', () => {
  assert.equal(lib.decision({ role: 'admin', created: '2020-01-01' }, t('2027-06-01T00:00:00Z')), 'garder');
});

test('30 jours sans ouvrir l’app -> suppression directe (pas d’avertissement)', () => {
  const u = { role: 'user', created: '2020-01-01 00:00:00.000Z', derniere_activite: '2027-01-20 10:00:00.000Z' };
  assert.equal(lib.decision(u, t('2027-02-18T10:00:00Z')), 'actif');
  assert.equal(lib.decision(u, t('2027-02-19T10:00:00Z')), 'supprimer');
  u.derniere_activite = '2027-02-18 08:00:00.000Z';
  assert.equal(lib.decision(u, t('2027-02-19T10:00:00Z')), 'actif', 'ouvrir l’app remet le compteur à zéro');
});

test('activité inconnue : on compte à partir du 12 décembre 2026 (pas de suppression surprise)', () => {
  const u = { role: 'user', created: '2025-01-01 00:00:00.000Z' };
  assert.equal(lib.reference(u), lib.SUIVI);
  assert.equal(lib.decision(u, t('2027-01-11T09:15:00Z')), 'supprimer');
  assert.equal(lib.decision({ role: 'user', created: '2027-01-05 00:00:00.000Z' }, t('2027-01-11T09:15:00Z')), 'actif');
});

test('modèle d’annonce (modifiable par l’admin) et e-mail de suppression', () => {
  const n = lib.modeleAnnonce();
  assert.match(n.message, /11 janvier 2027/);
  assert.match(n.message, /30 jours/);
  assert.match(n.message, /pas d'avertissement/);
  assert.doesNotMatch(n.message, /7 jours|administrateur|responsable/);
  const s = lib.courrielSuppression(mail, '');
  assert.match(s.texte, /plus de 30 jours/);
  assert.match(s.texte, /nouveau compte/);
});
