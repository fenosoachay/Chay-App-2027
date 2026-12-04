#!/usr/bin/env node
// Migration 1.4.13 (idempotente) : section « En service » (StaffMember).
//   user_id        compte associé à la fiche (choisi par un admin) ;
//   disponibilite  choix de la personne : « disponible » (profil visible, on peut lui écrire), « indisponible »,
//                  ou vide tant qu'elle n'a pas répondu au message de Chay (profil caché).
// Le hook pb_hooks/en_service.pb.js envoie le message et ne donne user_id qu'aux lecteurs autorisés.
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-13.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-13.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const texte = (name, max) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const choix = (name, values) => ({ name, type: 'select', values, maxSelect: 1, required: false, hidden: false, system: false });

export const NOUVEAUX_CHAMPS = [texte('user_id', 30), choix('disponibilite', ['disponible', 'indisponible'])];

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const r = await fetch(`${url}/api/collections/StaffMember`, { headers });
  if (!r.ok) throw new Error(`lecture de StaffMember impossible (HTTP ${r.status})`);
  const col = await r.json();
  const noms = new Set((col.fields || []).map((f) => f.name));
  const manquants = NOUVEAUX_CHAMPS.filter((f) => !noms.has(f.name));
  if (!manquants.length) { log('  = StaffMember : champs déjà présents'); return []; }
  log(`  - StaffMember : nouveaux champs ${manquants.map((f) => f.name).join(', ')}`);
  if (appliquer) {
    const p = await fetch(`${url}/api/collections/StaffMember`, { method: 'PATCH', headers, body: JSON.stringify({ fields: [...col.fields, ...manquants] }) });
    if (!p.ok) throw new Error(`StaffMember : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  return manquants.map((f) => `StaffMember.${f.name}`);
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
  else console.log(appliquer ? 'MIGRATION_1_4_13_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });
}
