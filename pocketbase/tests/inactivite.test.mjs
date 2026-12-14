// Comptes inactifs (pb_hooks/lib/inactivite.js). Lancement : node --test pocketbase/tests/inactivite.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const lib = chargerLib('inactivite.js');
const J = lib.JOUR;
const t = (s) => Date.parse(s);
const mail = { escapeHtml: (s) => s, shell: (titre, corps) => `${titre}|${corps}`, paragraph: (s) => s, button: (u, l) => `[${l}]`, appUrl: () => 'https://membres.chay.fr' };

test('avant le 11 janvier 2027 : au plus l’alerte (jamais de suppression)', () => {
  assert.equal(lib.decision({ role: 'user', created: '2020-01-01 00:00:00.000Z' }, t('2026-12-20T12:00:00Z')), 'attendre');
  const u = { role: 'user', created: '2020-01-01 00:00:00.000Z', alerte_inactivite: '2027-01-04 09:15:00.000Z' };
  assert.equal(lib.decision(u, t('2027-01-10T12:00:00Z')), 'alerte_envoyee');
});

test('admins jamais concernés', () => {
  assert.equal(lib.decision({ role: 'admin', created: '2020-01-01' }, t('2027-06-01T00:00:00Z')), 'garder');
});

test('alerte une semaine avant, puis suppression 7 jours après l’alerte au plus tôt', () => {
  const u = { role: 'user', created: '2020-01-01 00:00:00.000Z', derniere_activite: '2027-01-20 10:00:00.000Z' };
  // suppression prévue le 19/02 10:00 (30 jours) ; alerte à partir du 12/02 10:00
  assert.equal(lib.decision(u, t('2027-02-12T09:00:00Z')), 'actif');
  assert.equal(lib.decision(u, t('2027-02-12T10:15:00Z')), 'alerter');
  u.alerte_inactivite = '2027-02-12 10:15:00.000Z';
  assert.equal(lib.decision(u, t('2027-02-19T10:00:00Z')), 'alerte_envoyee', 'jamais moins de 7 jours après l’alerte');
  assert.equal(lib.decision(u, t('2027-02-19T10:15:00Z')), 'supprimer');
  // l'app rouverte après l'alerte : tout recommence, l'alerte ne compte plus
  u.derniere_activite = '2027-02-15 08:00:00.000Z';
  assert.equal(lib.alerteValide(u), 0);
  assert.equal(lib.decision(u, t('2027-02-19T10:15:00Z')), 'actif');
});

test('cron en retard : jamais de suppression sans alerte d’abord', () => {
  const u = { role: 'user', created: '2020-01-01 00:00:00.000Z', derniere_activite: '2027-01-20 10:00:00.000Z' };
  assert.equal(lib.decision(u, t('2027-03-30T10:00:00Z')), 'alerter');
  u.alerte_inactivite = '2027-03-30 10:00:00.000Z';
  assert.equal(lib.decision(u, t('2027-04-05T10:00:00Z')), 'alerte_envoyee');
  assert.equal(lib.decision(u, t('2027-04-06T10:00:00Z')), 'supprimer');
});

test('activité inconnue : on compte à partir du 12 décembre 2026 ; alerte le 4 janvier, suppression le 11', () => {
  const u = { role: 'user', created: '2025-01-01 00:00:00.000Z' };
  assert.equal(lib.reference(u), lib.SUIVI);
  assert.equal(lib.decision(u, t('2027-01-03T09:15:00Z')), 'attendre');
  assert.equal(lib.decision(u, t('2027-01-04T09:15:00Z')), 'alerter');
  u.alerte_inactivite = '2027-01-04 09:15:00.000Z';
  assert.equal(lib.decision(u, t('2027-01-11T09:15:00Z')), 'supprimer');
  assert.equal(lib.decision({ role: 'user', created: '2027-01-05 00:00:00.000Z' }, t('2027-01-11T09:15:00Z')), 'actif');
});

test('fiche du membre : jours restants', () => {
  const u = { role: 'user', created: '2020-01-01 00:00:00.000Z', derniere_activite: '2027-01-20 10:00:00.000Z' };
  const e = lib.etat(u, t('2027-02-09T10:00:00Z'));
  assert.equal(e.jours_restants, 10);
  assert.equal(e.date_suppression, '19 février 2027');
  assert.equal(e.alerte_envoyee, '');
  assert.equal(lib.etat({ role: 'admin' }, Date.now()).exempte, true);
  assert.equal(lib.etat(u, t('2027-03-01T10:00:00Z')).jours_restants, 0);
});

test('adresse : 3 suppressions -> bloquée ; empreinte, jamais l’adresse', () => {
  assert.equal(lib.reinscriptionsRestantes(0), 3);
  assert.equal(lib.reinscriptionsRestantes(1), 2);
  assert.equal(lib.reinscriptionsRestantes(3), 0);
  const h = (x) => `H(${x})`;
  assert.equal(lib.cleAdresse(' Jean@Mail.com ', h), 'H(chay-inactivite:jean@mail.com)');
  assert.equal(lib.cleAdresse('', h), '');
});

test('e-mails : alerte J-7 et suppression avec réinscriptions restantes', () => {
  const a = lib.courrielAlerte(mail, 'Jean', t('2027-01-11T08:15:00Z'), 23, 0);
  assert.match(a.sujet, /7 jours/);
  assert.match(a.texte, /23 jours/);
  assert.match(a.texte, /11 janvier 2027/);
  assert.match(a.texte, /procédure automatique de suppression/);
  assert.match(a.texte, /2 fois au plus/);
  assert.match(lib.courrielAlerte(mail, '', t('2027-01-11T08:15:00Z'), 23, 2).texte, /plus jamais/);
  assert.match(lib.courrielSuppression(mail, '', 1).texte, /encore 2 fois/);
  assert.match(lib.courrielSuppression(mail, '', 3).texte, /ne peut plus créer de compte/);
  assert.doesNotMatch(lib.courrielSuppression(mail, '', 3).html, /Revenir sur Chay/);
});

test('modèle d’annonce (modifiable par l’admin) et e-mail de suppression', () => {
  const n = lib.modeleAnnonce();
  assert.match(n.message, /11 janvier 2027/);
  assert.match(n.message, /30 jours/);
  assert.match(n.message, /une semaine avant/);
  assert.match(n.message, /3e suppression/);
  assert.doesNotMatch(n.message, /administrateur|responsable/);
  const s = lib.courrielSuppression(mail, '', 1);
  assert.match(s.texte, /plus de 30 jours/);
  assert.match(s.texte, /nouveau compte/);
});
