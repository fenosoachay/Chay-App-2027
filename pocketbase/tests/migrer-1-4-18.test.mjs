// Migration 1.4.18 (pocketbase/scripts/migrer-1-4-18.mjs). Lancement : node --test pocketbase/tests/migrer-1-4-18.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { migrer, convertir } from '../scripts/migrer-1-4-18.mjs';

const T = 'Testament';
test('conversion : catégories exactes, expressions, rien sinon', () => {
  assert.equal(convertir('ancien_' + T.toLowerCase()), 'ancienne_alliance');
  assert.equal(convertir(`<p>Les lettres du Nouveau ${T}</p>`), '<p>Les lettres de la Nouvelle Alliance</p>');
  assert.equal(convertir('Rien à changer'), null);
  assert.equal(convertir(42), null);
});

test('collections créées, contenus des admins convertis, Écritures et contenus des membres intacts', async () => {
  const cols = {
    Announcement: { id: 'a', name: 'Announcement', type: 'base', createRule: '@request.auth.role = "admin"', fields: [{ name: 'title', type: 'text' }] },
    Paroles: { id: 'p', name: 'Paroles', type: 'base', listRule: 'R', viewRule: 'R', createRule: '@request.auth.role = "admin"', fields: [{ name: 'body', type: 'editor' }] },
    QuizQuestion: { id: 'q', name: 'QuizQuestion', type: 'base', createRule: '@request.auth.role = "admin"', fields: [{ name: 'category', type: 'select', values: ['ancien_' + T.toLowerCase(), 'jesus'] }, { name: 'question', type: 'text' }] },
    Verset: { id: 'v', name: 'Verset', type: 'base', createRule: '@request.auth.role = "admin"', fields: [{ name: 'body', type: 'text' }] },
    Message: { id: 'm', name: 'Message', type: 'base', createRule: '@request.auth.id != ""', fields: [{ name: 'text', type: 'text' }] },
  };
  const recs = {
    Paroles: [{ id: 'p1', body: 'Chant' }],
    QuizQuestion: [{ id: 'q1', category: 'ancien_' + T.toLowerCase(), question: `Qui a écrit dans le Nouveau ${T} ?` }, { id: 'q2', category: 'jesus', question: 'Qui ?' }],
    Verset: [{ id: 'v1', body: `lecture de l'Ancien ${T}` }],
    Message: [{ id: 'm1', text: `le Nouveau ${T}` }],
  };
  const patchs = [];
  const vieux = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    const chemin = String(u).replace('http://x', '');
    if (o.method === 'POST') { const c = JSON.parse(o.body); cols[c.name] = { ...c, id: c.name }; return { ok: true, json: async () => ({}) }; }
    if (o.method === 'PATCH') { patchs.push([chemin, JSON.parse(o.body)]); return { ok: true, json: async () => ({}) }; }
    if (chemin.startsWith('/api/collections?')) return { ok: true, json: async () => ({ items: Object.values(cols) }) };
    const m = chemin.match(/^\/api\/collections\/([^/?]+)(\/records)?/);
    const nom = decodeURIComponent(m[1]);
    if (m[2]) return { ok: true, json: async () => ({ items: recs[nom] || [] }) };
    if (!cols[nom]) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, json: async () => cols[nom] };
  };
  try {
    const faits = await migrer('http://x', {}, { appliquer: true });
    assert.deepEqual(faits, ['CompteSupprime', 'Chant', 'Announcement.programme', 'Announcement.audience', 'Announcement (règles)', 'QuizQuestion (listes)', 'QuizQuestion (1)']);
    assert.ok(cols.Chant.fields.some((f) => f.name === 'reunion_id'));
    assert.equal(cols.Chant.listRule, 'R');
    const q1 = patchs.find(([c]) => c.endsWith('/records/q1'))[1];
    assert.deepEqual(q1, { category: 'ancienne_alliance', question: 'Qui a écrit dans la Nouvelle Alliance ?' });
    assert.ok(!patchs.some(([c]) => /Verset|Message/.test(c)), 'Écritures et messages intacts');
  } finally { globalThis.fetch = vieux; }
});

test('déjà appliquée (première version) : champs programme et reunion_id ajoutés', async () => {
  const cols = {
    CompteSupprime: { id: 'cs', name: 'CompteSupprime', type: 'base', fields: [] },
    Paroles: { id: 'p', name: 'Paroles', type: 'base', listRule: 'R', viewRule: 'R', fields: [] },
    Chant: { id: 'c', name: 'Chant', type: 'base', createRule: '@request.auth.role = "admin"', fields: [{ name: 'parole_id', type: 'text' }] },
    Announcement: { id: 'a', name: 'Announcement', type: 'base', fields: [{ name: 'title', type: 'text' }] },
  };
  const vieux = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    const chemin = String(u).replace('http://x', '');
    if (o.method === 'PATCH') { const nom = chemin.split('/').pop(); cols[nom] = { ...cols[nom], ...JSON.parse(o.body) }; return { ok: true, json: async () => ({}) }; }
    if (chemin.startsWith('/api/collections?')) return { ok: true, json: async () => ({ items: Object.values(cols) }) };
    const m = chemin.match(/^\/api\/collections\/([^/?]+)(\/records)?/);
    if (m[2]) return { ok: true, json: async () => ({ items: [] }) };
    const nom = decodeURIComponent(m[1]);
    if (!cols[nom]) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, json: async () => cols[nom] };
  };
  try {
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), ['Announcement.programme', 'Announcement.audience', 'Chant.reunion_id', 'Announcement (règles)']);
    assert.match(cols.Announcement.listRule, /archived = false/);
    assert.match(cols.Announcement.viewRule, /audience = "membre" && @request.auth.niveau = "membre"/);
  } finally { globalThis.fetch = vieux; }
});
