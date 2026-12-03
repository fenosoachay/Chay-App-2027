// 1.4.10 : s'envoyer un message à soi-même (conversation directe à un seul participant).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const c = chargerLib('conversations.js');
class HttpError extends Error { constructor(s, m) { super(m); this.status = s; } }
const fn = { HttpError };

test('directe : 1 (soi-même) ou 2 participants ; groupe : au moins 2', () => {
  assert.deepEqual(c.validateParticipants(fn, ['a'], 'direct'), ['a']);
  assert.deepEqual(c.validateParticipants(fn, ['a', 'a'], 'direct'), ['a']);
  assert.deepEqual(c.validateParticipants(fn, ['a', 'b'], 'direct'), ['a', 'b']);
  assert.throws(() => c.validateParticipants(fn, ['a', 'b', 'c'], 'direct'));
  assert.throws(() => c.validateParticipants(fn, [], 'direct'));
  assert.throws(() => c.validateParticipants(fn, ['a'], 'group'));
});

test('findSoi : seulement la conversation à un participant, le mien', () => {
  const rows = [{ participant_ids: ['a', 'b'] }, { participant_ids: ['b'] }, { participant_ids: ['a'], id: 'moi' }];
  const app = { findRecordsByFilter: () => rows };
  assert.equal(c.findSoi(app, 'a').id, 'moi');
  assert.equal(c.findSoi({ findRecordsByFilter: () => rows.slice(0, 2) }, 'a'), null);
});

