import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';
import { collectionAppel, LECTURE_APPELS, collectionAnnonceFete, LECTURE_FETES } from '../scripts/migrer-1-4-19.mjs';

const ap = chargerLib('appels.js');

test('durée lisible', () => {
  assert.equal(ap.duree(35), '35 s');
  assert.equal(ap.duree(240), '4 min');
  assert.equal(ap.duree(3900), '1 h 05');
});

test('message de fin d\'appel', () => {
  assert.equal(ap.resume('audio', 'termine', 240), '📞 Appel vocal · 4 min');
  assert.equal(ap.resume('video', 'manque', 0), '🎥 Appel vidéo manqué');
  assert.equal(ap.resume('audio', 'annule', 0), '📞 Appel vocal manqué');
  assert.equal(ap.resume('audio', 'refuse', 0), '📞 Appel vocal refusé');
});

test('statut de fin : jamais « 0 s » sans réponse', () => {
  assert.equal(ap.statutFin('termine', false, true), 'annule');
  assert.equal(ap.statutFin('termine', false, false), 'manque');
  assert.equal(ap.statutFin('termine', true, true), 'termine');
  assert.equal(ap.statutFin('manque', false, false), 'manque');
  assert.equal(ap.statutFin('occupe', false, false), 'occupe');
  assert.equal(ap.statutFin('refuse', false, false), 'refuse');
});

test('jeton LiveKit : salle seule, identité = id utilisateur', () => {
  const j = ap.contenuJeton('APIx', 'u1', 'Marie R.', 'salle1');
  assert.equal(j.iss, 'APIx');
  assert.equal(j.sub, 'u1');
  assert.deepEqual(j.video, { room: 'salle1', roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  assert.equal(j.video.roomAdmin, undefined);
});

test('sonnerie : manqué après 50 s', () => {
  assert.equal(ap.sonneTropLongtemps(0, 49000), false);
  assert.equal(ap.sonneTropLongtemps(0, 51000), true);
});

test('collection Appel : lecture participants, écriture serveur seulement', () => {
  const c = collectionAppel();
  assert.equal(c.listRule, LECTURE_APPELS);
  assert.equal(c.createRule, null);
  assert.equal(c.updateRule, null);
  assert.equal(c.deleteRule, null);
});

test('collection AnnonceFete : lecture publique des fêtes actives, écriture admins', () => {
  const c = collectionAnnonceFete();
  assert.equal(c.listRule, LECTURE_FETES);
  assert.match(LECTURE_FETES, /actif = true/);
  assert.equal(c.createRule, '@request.auth.role = "admin"');
  assert.ok(c.fields.some((f) => f.name === 'decorations' && f.type === 'json'));
});

test('1.4.22 inviter : membres du groupe pas encore là, sans doublon, invitation valable 60 s', () => {
  const p = { participant_ids: ['a', 'b', 'c', 'd'], presents: ['a', 'b'], invites: [{ id: 'c', par: 'a', at: 1000 }] };
  let r = ap.inviter(p, 'a', ['b', 'c', 'd', 'x', 'a'], 30000);
  assert.deepEqual(r.nouveaux, ['d']); // b déjà là, c déjà invité, x pas membre, a soi-même
  r = ap.inviter(p, 'a', ['c'], 1000 + 61000);
  assert.deepEqual(r.nouveaux, ['c']); // invitation expirée : on peut relancer
  assert.equal(r.invites.filter((x) => x.id === 'c').length, 1);
});

test('1.4.22 masquer : une seule fois par personne', () => {
  assert.deepEqual(ap.masquer({ masque_pour: ['a'] }, 'b'), ['a', 'b']);
  assert.deepEqual(ap.masquer({ masque_pour: ['a'] }, 'a'), ['a']);
  assert.deepEqual(ap.masquer({}, 'a'), ['a']);
});
