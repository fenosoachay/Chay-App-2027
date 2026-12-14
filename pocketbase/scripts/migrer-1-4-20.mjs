#!/usr/bin/env node
// Migration 1.4.20 (idempotente) :
//   users.approbation   « en_attente » | « valide » : chaque inscription est validée par un admin avant de devenir un
//                       vrai compte (pb_hooks/inscriptions.pb.js). Comptes existants : champ vide = valides (rien à
//                       réécrire).
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-20.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-20.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

export const VALEURS_APPROBATION = ['en_attente', 'valide'];
export const champApprobation = () => ({
  name: 'approbation', type: 'select', values: VALEURS_APPROBATION, maxSelect: 1,
  required: false, presentable: false, hidden: false, system: false,
});

/** Champs de users après migration, ou null si déjà à jour (erreur si le champ existe avec d'autres valeurs). */
export function champsUsers(fields) {
  const existant = (fields || []).find((f) => f.name === 'approbation');
  if (!existant) return [...fields, champApprobation()];
  if (VALEURS_APPROBATION.every((v) => (existant.values || []).includes(v))) return null;
  throw new Error('users.approbation existe déjà avec d\'autres valeurs : rien n\'est changé (voir à la main).');
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  const r = await fetch(`${url}/api/collections/users`, { headers });
  if (!r.ok) throw new Error(`lecture de users impossible (HTTP ${r.status})`);
  const users = await r.json();
  const fields = champsUsers(users.fields);
  if (!fields) log('  = users.approbation existe déjà');
  else {
    log('  - users.approbation : nouveau champ (en_attente / valide)');
    faits.push('users.approbation');
    if (appliquer) {
      const w = await fetch(`${url}/api/collections/users`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
      if (!w.ok) throw new Error(`users : modification refusée (HTTP ${w.status}) ${(await w.text()).slice(0, 300)}`);
    }
  }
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
