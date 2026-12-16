import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { chargerLib } from './charger-cjs.mjs';

const l = chargerLib('livekitWebhook.js');

test('empreinte hex -> base64 identique à celle de LiveKit', () => {
  for (const corps of ['', 'a', 'ab', '{"event":"participant_left","room":{"name":"é"}}']) {
    const d = createHash('sha256').update(corps, 'utf8');
    const hex = d.copy().digest('hex');
    assert.equal(l.hexVersBase64(hex), d.digest('base64'));
  }
  assert.equal(l.hexVersBase64('zz'), '');
  assert.equal(l.hexVersBase64('abc'), '');
});

test('signature : clé et empreinte doivent correspondre', () => {
  assert.equal(l.signatureValide({ iss: 'APIx', sha256: 'h=' }, 'APIx', 'h='), true);
  assert.equal(l.signatureValide({ iss: 'APIy', sha256: 'h=' }, 'APIx', 'h='), false);
  assert.equal(l.signatureValide({ iss: 'APIx', sha256: 'g=' }, 'APIx', 'h='), false);
  assert.equal(l.signatureValide(null, 'APIx', 'h='), false);
  assert.equal(l.jeton('Bearer abc'), 'abc');
  assert.equal(l.jeton('abc'), 'abc');
});

test('événements reconnus, les autres ignorés', () => {
  const salle = { name: 'abcdefghij12345' };
  assert.equal(JSON.stringify(l.decision({ event: 'participant_left', room: salle, participant: { identity: 'useruseruser1', sid: 'PA_1' } })),
    JSON.stringify({ type: 'parti', salle: salle.name, uid: 'useruseruser1', sid: 'PA_1' }));
  assert.equal(l.decision({ event: 'participant_joined', room: salle, participant: { identity: 'useruseruser1', sid: 'PA_1' } }).type, 'rejoint');
  assert.equal(l.decision({ event: 'room_finished', room: salle }).type, 'fin');
  assert.equal(l.decision({ event: 'track_published', room: salle, participant: { identity: 'useruseruser1' } }), null);
  assert.equal(l.decision({ event: 'room_finished', room: { name: '../x' } }), null);
  assert.equal(l.decision({ event: 'participant_left', room: salle, participant: { identity: 'x"y' } }), null);
});

test('départ différé : retour avant 20 s = rien ; ancienne session ignorée', () => {
  const T = 1_000_000;
  const rejoint = l.apresRejoint('PA_2');
  assert.equal(l.apresParti(rejoint, 'PA_1', T), null); // départ de l'ancienne session après la reconnexion
  const parti = l.apresParti(rejoint, 'PA_2', T);
  assert.equal(l.departConfirme(parti, T + 19_000), false);
  assert.equal(l.departConfirme(parti, T + 20_000), true);
  assert.equal(l.departConfirme(l.apresRejoint('PA_3'), T + 60_000), false);
  assert.equal(l.departConfirme(l.apresParti(null, 'PA_9', T), T + 25_000), true); // jamais vu rejoindre
});
