// Effacement des notifications de plus de 20 jours (pb_hooks/lib/notifNettoyage.js). Aucun réseau.
// Lancement : node --test pocketbase/tests/notif-nettoyage.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const { limite, nettoyer, JOURS } = chargerLib('notifNettoyage.js');
const MAINTENANT = Date.parse('2026-12-10T02:10:00.000Z');

test('limite : 20 jours avant, au format PocketBase', () => {
  assert.equal(JOURS, 20);
  assert.equal(limite(MAINTENANT), '2026-11-20 02:10:00.000Z');
});

test('nettoyer : efface seulement les plus anciennes, par lots', () => {
  const lignes = [];
  for (let i = 0; i < 1203; i++) lignes.push({ id: `v${i}`, created: '2026-11-01 08:00:00.000Z' });
  lignes.push({ id: 'recente', created: '2026-12-01 08:00:00.000Z' });
  lignes.push({ id: 'limite', created: '2026-11-20 02:10:00.000Z' });
  const app = {
    findRecordsByFilter(col, filtre, tri, max, debut, p) {
      assert.equal(col, 'UserNotification');
      return lignes.filter((l) => l.created < p.d).slice(0, max);
    },
    delete(r) { lignes.splice(lignes.indexOf(r), 1); },
  };
  assert.equal(nettoyer(app, MAINTENANT), 1203);
  assert.deepEqual(lignes.map((l) => l.id), ['recente', 'limite']);
});
