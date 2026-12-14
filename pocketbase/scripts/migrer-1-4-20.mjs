#!/usr/bin/env node
// Migration 1.4.20 (idempotente) :
//   users.approbation   « en_attente » | « valide » : chaque inscription est validée par un admin avant de devenir un
//                       vrai compte (pb_hooks/inscriptions.pb.js). Comptes existants : champ vide = valides (rien à
//                       réécrire).
//   users.alerte_inactivite  date de l'e-mail d'alerte « suppression dans 7 jours » (pb_hooks/lib/inactivite.js).
//   SuppressionsInactivite   nombre de suppressions pour inactivité par adresse (empreinte SHA-256, jamais l'adresse) :
//                       à la 3e, l'adresse ne peut plus s'inscrire. Aucun accès par l'API (serveur seulement).
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-20.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-20.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

export const VALEURS_APPROBATION = ['en_attente', 'valide'];
export const champApprobation = () => ({
  name: 'approbation', type: 'select', values: VALEURS_APPROBATION, maxSelect: 1,
  required: false, presentable: false, hidden: false, system: false,
});

export const champAlerte = () => ({ name: 'alerte_inactivite', type: 'date', required: false, hidden: false, system: false, min: '', max: '' });

/** Champs de users après migration, ou null si déjà à jour (erreur si approbation existe avec d'autres valeurs). */
export function champsUsers(fields) {
  let out = [...(fields || [])];
  let change = false;
  const existant = out.find((f) => f.name === 'approbation');
  if (!existant) { out = [...out, champApprobation()]; change = true; }
  else if (!VALEURS_APPROBATION.every((v) => (existant.values || []).includes(v))) {
    throw new Error('users.approbation existe déjà avec d\'autres valeurs : rien n\'est changé (voir à la main).');
  }
  if (!out.some((f) => f.name === 'alerte_inactivite')) { out = [...out, champAlerte()]; change = true; }
  return change ? out : null;
}

export function collectionSuppressions() {
  return {
    name: 'SuppressionsInactivite', type: 'base',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: 'cle', type: 'text', required: true, presentable: false, hidden: false, system: false, min: 1, max: 128, pattern: '' },
      { name: 'nombre', type: 'number', required: false, hidden: false, system: false, onlyInt: true, min: 0 },
      { name: 'derniere', type: 'date', required: false, hidden: false, system: false, min: '', max: '' },
      { name: 'created', type: 'autodate', onCreate: true, onUpdate: false, hidden: false, system: false },
      { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true, hidden: false, system: false },
    ],
    indexes: ['CREATE UNIQUE INDEX idx_suppressions_inactivite_cle ON SuppressionsInactivite (cle)'],
  };
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  const r = await fetch(`${url}/api/collections/users`, { headers });
  if (!r.ok) throw new Error(`lecture de users impossible (HTTP ${r.status})`);
  const users = await r.json();
  const fields = champsUsers(users.fields);
  if (!fields) log('  = users.approbation et users.alerte_inactivite existent déjà');
  else {
    log('  - users : approbation (en_attente / valide) et alerte_inactivite');
    faits.push('users (champs)');
    if (appliquer) {
      const w = await fetch(`${url}/api/collections/users`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
      if (!w.ok) throw new Error(`users : modification refusée (HTTP ${w.status}) ${(await w.text()).slice(0, 300)}`);
    }
  }
  const c = await fetch(`${url}/api/collections/SuppressionsInactivite`, { headers });
  if (c.ok) log('  = SuppressionsInactivite existe déjà');
  else if (c.status === 404) {
    log('  - SuppressionsInactivite : nouvelle collection (adresses supprimées pour inactivité)');
    faits.push('SuppressionsInactivite');
    if (appliquer) {
      const w = await fetch(`${url}/api/collections`, { method: 'POST', headers, body: JSON.stringify(collectionSuppressions()) });
      if (!w.ok) throw new Error(`SuppressionsInactivite : création refusée (HTTP ${w.status}) ${(await w.text()).slice(0, 300)}`);
    }
  } else throw new Error(`lecture de SuppressionsInactivite impossible (HTTP ${c.status})`);
  return faits;
}

async function main() {
  const URL_PB = (process.env.PB_URL || '').replace(/\/+$/, '');
  const { PB_EMAIL: email, PB_PASSWORD: password } = process.env;
  const appliquer = process.argv.includes('--appliquer');
  if (!URL_PB || !email || !password) throw new Error('PB_URL, PB_EMAIL et PB_PASSWORD (superuser) sont requis.');
  const auth = await fetch(`${URL_PB}/api/collections/_superusers/auth-with-password`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identity: email, password }),
  });
  if (!auth.ok) {
    const corps = await auth.json().catch(() => ({}));
    if (corps && corps.mfaId) throw new Error('la MFA du superuser est activée : désactivez-la le temps de la migration, puis réactivez-la.');
    throw new Error(`connexion superuser refusée (HTTP ${auth.status}) : e-mail ou mot de passe du SUPERUSER incorrect.`);
  }
  const h = { Authorization: (await auth.json()).token, 'Content-Type': 'application/json' };
  console.log(`Serveur : ${URL_PB}`);
  const changements = await migrer(URL_PB, h, { appliquer, log: console.log });
  if (!changements.length) console.log('Déjà à jour : rien à faire.');
  else console.log(appliquer ? 'MIGRATION_1_4_20_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(`ERREUR : ${err.message}`); process.exit(1); });
}
