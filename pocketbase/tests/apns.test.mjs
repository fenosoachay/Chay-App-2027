// 1.4.22 — APNs (iPhone) : jeton ES256, requêtes par type, classement des réponses (sidecar-push/apns.mjs).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { apnsClasser, apnsJwt, apnsRequete } from '../sidecar-push/apns.mjs';

test('JWT ES256 : en-tête kid, émetteur, signature vérifiable avec la clé publique', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwt = apnsJwt(privateKey, 'ABC123DEFG', 'TEAM123456', 1800000000);
  const [h, c, sig] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'ES256', kid: 'ABC123DEFG' });
  assert.deepEqual(JSON.parse(Buffer.from(c, 'base64url')), { iss: 'TEAM123456', iat: 1800000000 });
  assert.equal(Buffer.from(sig, 'base64url').length, 64);
  assert.ok(crypto.verify('sha256', Buffer.from(`${h}.${c}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
});

test('VoIP : seulement pour un appel qui sonne, avec nom, vidéo et jeton de refus', () => {
  const appel = { title: 'Marie vous appelle', body: 'Appel vidéo', canal: 'appel', appel_id: 'a1', nom: 'Marie', video: true, target_id: 'c1' };
  const r = apnsRequete({ platform: 'ios-voip', refus: 'ff', uid: 'u1' }, appel, 100);
  assert.equal(r.type, 'voip');
  assert.equal(r.suffixe, '.voip');
  assert.equal(r.expiration, 160);
  assert.deepEqual(r.payload, { appel_id: 'a1', nom: 'Marie', video: true, conversation_id: 'c1', refus: 'ff', uid: 'u1' });
  assert.equal(apnsRequete({ platform: 'ios-voip' }, { title: 'x', body: 'y' }, 100), null);
  assert.equal(apnsRequete({ platform: 'ios-voip' }, { canal: 'appel_fin', appel_id: 'a1' }, 100), null);
});

test('iPhone classique : alerte (message, appel) et fin de sonnerie silencieuse', () => {
  const m = apnsRequete({ platform: 'ios' }, { title: 'T', body: 'B', target_type: 'message', target_id: 'c1', route: '/messages?c=c1' }, 100);
  assert.equal(m.type, 'alert');
  assert.equal(m.expiration, 0);
  assert.deepEqual(m.payload.aps, { alert: { title: 'T', body: 'B' }, sound: 'default', 'thread-id': 'c1' });
  assert.equal(m.payload.route, '/messages?c=c1');
  const f = apnsRequete({ platform: 'ios' }, { canal: 'appel_fin', appel_id: 'a1' }, 100);
  assert.equal(f.type, 'background');
  assert.equal(f.priorite, 5);
  assert.deepEqual(f.payload, { aps: { 'content-available': 1 }, canal: 'appel_fin', appel_id: 'a1' });
});

test('réponses APNs : accepté, jeton périmé, authentification, erreurs passagères', () => {
  assert.equal(apnsClasser(200).ok, true);
  assert.equal(apnsClasser(410, 'Unregistered').invalid, true);
  assert.equal(apnsClasser(400, 'BadDeviceToken').invalid, true);
  assert.equal(apnsClasser(403, 'ExpiredProviderToken').authErreur, true);
  assert.equal(apnsClasser(503, '').transient, true);
  assert.equal(apnsClasser(400, 'PayloadTooLarge').transient, false);
});
