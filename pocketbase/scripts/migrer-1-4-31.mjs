#!/usr/bin/env node
// Migration 1.4.31 — playlists de la Galerie « avec ou sans réactions » :
//  - Playlist.sans_reactions (oui/non) : coché à la création d'une playlist de la Galerie quand ses photos se
//    regardent seulement (ni réactions ni commentaires). Par défaut : non (réactions et commentaires possibles),
//    donc rien ne change pour les playlists existantes.
// Idempotente, réversible (supprimer le champ dans l'admin PocketBase). Usage (tunnel SSH ouvert, MFA du
// superuser désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-31.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-31.mjs --appliquer  -> applique

import { pathToFileURL } from 'node:url';

export const CHAMP = { name: 'sans_reactions', type: 'bool', required: false, hidden: false, system: false, presentable: false };

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const changements = [];
  const r = await fetch(`${url}/api/collections/Playlist`, { headers });
  if (!r.ok) throw new Error(`lecture de la collection Playlist refusée (HTTP ${r.status})`);
  const col = await r.json();
  if ((col.fields || []).some((f) => f.name === CHAMP.name)) {
    log('  = Playlist : champ sans_reactions déjà présent');
    return changements;
  }
  changements.push('Playlist.sans_reactions');
  log('  - Playlist : ajout de sans_reactions (Galerie : photos à regarder seulement)');
  if (appliquer) {
    const p = await fetch(`${url}/api/collections/Playlist`, { method: 'PATCH', headers, body: JSON.stringify({ fields: [...col.fields, CHAMP] }) });
    if (!p.ok) throw new Error(`Playlist : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  return changements;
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
  else console.log(appliquer ? 'MIGRATION_1_4_31_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(`ERREUR : ${err.message}`); process.exit(1); });
}
