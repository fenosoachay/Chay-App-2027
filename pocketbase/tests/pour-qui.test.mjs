// 1.4.35 : « Spécialement pour » (pb_hooks/lib/pourQui.js) : règles de lecture et destinataires des notifications.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const pq = chargerLib('pourQui.js');

test('règle : « C\'est pour » connue -> personnes choisies OU règle d\'avant si personne n\'est choisi ; admins toujours', () => {
  const avant = `@request.auth.id != "" && ${pq.REGLE_AUDIENCE}`;
  const apres = pq.regleAvecPourQui(avant);
  assert.ok(apres.startsWith('@request.auth.id != "" && (('));
  assert.ok(apres.includes(`(${pq.REGLE_AUDIENCE} && pour_qui:length = 0)`));
  assert.ok(apres.includes('pour_qui.id ?= @request.auth.id'));
  assert.ok(apres.includes('@request.auth.role = "admin")'));
  assert.equal(pq.regleAvecPourQui(apres), apres); // idempotent
});

test('règle : autre règle -> clause ajoutée en ET ; vide (public) -> clause ; null (superusers) inchangée', () => {
  assert.equal(pq.regleAvecPourQui('@request.auth.id != ""'), `(@request.auth.id != "") && ${pq.CLAUSE}`);
  assert.equal(pq.regleAvecPourQui(''), pq.CLAUSE);
  assert.equal(pq.regleAvecPourQui(null), null);
});

test('destinataires : personnes choisies seulement ; sinon filtre « C\'est pour »', () => {
  const users = [{ id: 'a', vip: true }, { id: 'b', vip: false }, { id: 'c', vip: true }];
  assert.deepEqual(pq.destinataires(users, ['b'], (u) => u.vip).map((u) => u.id), ['b']);
  assert.deepEqual(pq.destinataires(users, [], (u) => u.vip).map((u) => u.id), ['a', 'c']);
  assert.deepEqual(pq.destinataires(users, undefined, () => true).map((u) => u.id), ['a', 'b', 'c']);
});
