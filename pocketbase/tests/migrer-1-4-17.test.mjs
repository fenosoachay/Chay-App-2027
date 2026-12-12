import test from 'node:test';
import assert from 'node:assert/strict';
import { migrer, collectionLivre, collectionCourrielGroupe } from '../scripts/migrer-1-4-17.mjs';

test('1.4.17 : champs d’inactivité, CourrielGroupe et Livre, une seule fois', async () => {
  const cols = { users: { name: 'users', fields: [{ name: 'email' }] }, FichierAdmin: { name: 'FichierAdmin', fields: [{ name: 'fichier', type: 'file', mimeTypes: ['image/png', 'application/pdf'] }] } };
  const vieux = globalThis.fetch;
  globalThis.fetch = async (u, o = {}) => {
    const nom = String(u).split('/').pop();
    if (o.method === 'POST') { const c = JSON.parse(o.body); cols[c.name] = c; return { ok: true, json: async () => ({}) }; }
    if (o.method === 'PATCH') { cols[nom] = { ...cols[nom], ...JSON.parse(o.body) }; return { ok: true, json: async () => ({}) }; }
    if (!cols[nom]) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, json: async () => cols[nom] };
  };
  try {
    const attendu = ['users.derniere_activite', 'CourrielGroupe', 'Livre', 'FichierAdmin (types des livres)'];
    assert.deepEqual(await migrer('http://x', {}, { appliquer: false }), attendu);
    assert.equal(cols.users.fields.length, 1, 'simulation : rien écrit');
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), attendu);
    assert.ok(cols.users.fields.find((f) => f.name === 'derniere_activite').hidden, 'date cachée aux autres membres');
    assert.ok(cols.FichierAdmin.fields[0].mimeTypes.includes('application/epub+zip'), 'EPUB accepté');
    assert.ok(cols.FichierAdmin.fields[0].mimeTypes.includes('application/pdf'), 'anciens types gardés');
    assert.deepEqual(await migrer('http://x', {}, { appliquer: true }), []);
    assert.equal(collectionCourrielGroupe().listRule, null, 'réservée au serveur');
    assert.equal(collectionLivre().createRule, '@request.auth.role = "admin"');
  } finally { globalThis.fetch = vieux; }
});
