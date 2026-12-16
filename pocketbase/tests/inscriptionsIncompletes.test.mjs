import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const l = chargerLib('inscriptionsIncompletes.js');
const T = Date.parse('2026-12-16T12:00:00Z');

test('fenêtre d’alerte : créés entre il y a 7 jours et il y a 24 h', () => {
  const f = l.fenetreAlerte(T);
  assert.equal(f.debut, '2026-12-09 12:00:00.000Z');
  assert.equal(f.fin, '2026-12-15 12:00:00.000Z');
});

test('inscription incomplète : pas de conditions acceptées et ni prénom ni nom', () => {
  assert.equal(l.incomplete({ consents_accepted: false, first_name: '', last_name: '' }), true);
  assert.equal(l.incomplete({ consents_accepted: true, first_name: '', last_name: '' }), false);
  assert.equal(l.incomplete({ consents_accepted: false, first_name: 'Jean', last_name: '' }), false);
});

test('notification sans doublon (identifiant stable) et relance toutes les 12 h au plus', () => {
  const n = l.notification('abc', 'jean@x.fr');
  assert.equal(n.notification_id, 'inscription_incomplete_abc');
  assert.equal(n.route, '/admin/membres?membre=abc');
  assert.match(n.body, /jean@x\.fr/);
  assert.equal(l.relanceAutorisee(0, T), true);
  assert.equal(l.relanceAutorisee(T - 3600 * 1000, T), false);
  assert.equal(l.relanceAutorisee(T - 13 * 3600 * 1000, T), true);
});

test('e-mail de relance : sujet, bouton, texte', () => {
  const mail = { appUrl: () => 'https://membres.chay.fr', shell: (t, b) => `<h1>${t}</h1>${b}`, paragraph: (t) => `<p>${t}</p>`, button: (u, t) => `<a href="${u}">${t}</a>` };
  const m = l.emailRelance(mail);
  assert.equal(m.sujet, 'Terminez votre inscription à l\'Église Chay');
  assert.match(m.html, /href="https:\/\/membres\.chay\.fr\/ouvrir">Terminer mon inscription/);
  assert.match(m.texte, /https:\/\/membres\.chay\.fr\/ouvrir$/);
});
