import test from 'node:test';
import assert from 'node:assert/strict';
import { migrer, collectionBibleReglage, collectionConseilLecture } from '../scripts/migrer-1-4-16.mjs';

function fauxServeur({ ancien = null, cols = {} } = {}) {
  const fiches = [];
  if (!cols.Karaoke) cols.Karaoke = { name: 'Karaoke', fields: [{ name: 'lignes' }] };
  return {
    cols, fiches,
    fetch: async (u, o = {}) => {
      const s = String(u);
      if (s.includes('/PageTexte/records')) return { ok: true, json: async () => ({ items: ancien ? [ancien] : [] }) };
      if (s.endsWith('/ConseilLecture/records') && o.method === 'POST') { fiches.push(JSON.parse(o.body)); return { ok: true, json: async () => ({}) }; }
      const nom = s.split('/').pop();
      if (o.method === 'POST') { const c = JSON.parse(o.body); cols[c.name] = c; return { ok: true, json: async () => ({}) }; }
      if (o.method === 'PATCH') { cols[nom] = { ...cols[nom], ...JSON.parse(o.body) }; return { ok: true, json: async () => ({}) }; }
      if (!cols[nom]) return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, json: async () => cols[nom] };
    },
  };
}

test('1.4.16 : crée BibleReglage et ConseilLecture une seule fois, recopie le 1er texte', async () => {
  const s = fauxServeur({ ancien: { title: 'Lire chaque jour', body: '<p>x</p>' } });
  const vieux = globalThis.fetch;
  globalThis.fetch = s.fetch;
  try {
    assert.deepEqual(await migrer('http://x', {}, { appliquer: false }), ['Karaoke.animation', 'BibleReglage', 'ConseilLecture', 'ConseilLecture : texte recopié']);
    assert.deepEqual(Object.keys(s.cols), ['Karaoke'], 'simulation : rien écrit');
    assert.equal(s.cols.Karaoke.fields.length, 1);
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), ['Karaoke.animation', 'BibleReglage', 'ConseilLecture', 'ConseilLecture : texte recopié']);
    assert.deepEqual(s.fiches, [{ title: 'Lire chaque jour', body: '<p>x</p>', order: 0 }]);
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), []);
    assert.equal(s.fiches.length, 1, 'pas de seconde copie');
  } finally { globalThis.fetch = vieux; }
});

test('1.4.16 : déjà migré (BibleReglage présent) : seule ConseilLecture est ajoutée', async () => {
  const s = fauxServeur({ cols: { BibleReglage: collectionBibleReglage() } });
  const vieux = globalThis.fetch;
  globalThis.fetch = s.fetch;
  try {
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), ['Karaoke.animation', 'ConseilLecture']);
    const c = collectionConseilLecture();
    assert.equal(c.createRule, '@request.auth.role = "admin"');
    assert.ok(c.fields.some((f) => f.name === 'order'));
  } finally { globalThis.fetch = vieux; }
});
