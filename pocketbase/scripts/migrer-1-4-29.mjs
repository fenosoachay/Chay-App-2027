#!/usr/bin/env node
// Migration 1.4.29 (idempotente) — durcissement : collections qui étaient lisibles SANS connexion.
//
// Dans PocketBase, listRule/viewRule = '' (chaîne vide) veut dire PUBLIC (n'importe qui, sans compte) ;
// null veut dire « serveur / superuser seulement ». Quatre collections étaient en '' (ou publiées sans compte) :
//   - AssistantReglage : réglages de l'assistant biblique (config interne) ;
//   - Karaoke          : paroles karaoké (contenu membres) ;
//   - ImageDefilante   : images du lecteur audio (contenu membres) ;
//   - AssistantNote    : fiches de l'assistant (les publiées étaient lisibles sans compte).
// L'app ne lit ces collections qu'une fois connecté (toutes les pages de contenu sont derrière ProtectedRoute),
// et l'assistant public passe par les routes serveur /api/fn/assistant* (findRecordsByFilter, qui ignore ces
// règles). Les resserrer n'enlève donc rien aux membres ni à l'assistant public ; ça empêche seulement la lecture
// anonyme directe de l'API (ex. GET https://api.chay.fr/api/collections/AssistantReglage/records sans compte).
//
// Réversible : relancer l'ancienne valeur rétablit l'état précédent.
//
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-29.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-29.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const CONNECTE = '@request.auth.id != ""';
const NOTE_AVANT = 'statut = "publie" || @request.auth.role = "admin"';
const NOTE_APRES = '@request.auth.id != "" && (statut = "publie" || @request.auth.role = "admin")';

// Chaque entrée : collection -> { avant (valeur publique attendue), apres (valeur resserrée) } pour list et view.
// La migration n'agit QUE si la règle vaut encore `avant` (idempotente, et ne touche pas une règle déjà changée).
const CIBLES = [
  { nom: 'AssistantReglage', avant: '', apres: CONNECTE },
  { nom: 'Karaoke', avant: '', apres: CONNECTE },
  { nom: 'ImageDefilante', avant: '', apres: CONNECTE },
  { nom: 'AssistantNote', avant: NOTE_AVANT, apres: NOTE_APRES },
];

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  for (const cible of CIBLES) {
    const r = await fetch(`${url}/api/collections/${cible.nom}`, { headers });
    if (r.status === 404) { log(`  ? ${cible.nom} : collection absente, ignorée`); continue; }
    if (!r.ok) throw new Error(`lecture de ${cible.nom} impossible (HTTP ${r.status})`);
    const col = await r.json();
    const maj = {};
    for (const regle of ['listRule', 'viewRule']) {
      const actuel = col[regle] === null ? null : String(col[regle]);
      if (actuel === cible.avant) maj[regle] = cible.apres;
      else if (actuel === cible.apres) log(`  = ${cible.nom}.${regle} : déjà resserré`);
      else log(`  ? ${cible.nom}.${regle} : valeur inattendue (${actuel === null ? 'null' : `'${actuel}'`}), laissée telle quelle`);
    }
    if (!Object.keys(maj).length) continue;
    log(`  - ${cible.nom} : ${Object.keys(maj).join(', ')} -> « connexion requise »`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections/${cible.nom}`, { method: 'PATCH', headers, body: JSON.stringify(maj) });
      if (!p.ok) throw new Error(`${cible.nom} : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(`${cible.nom} (${Object.keys(maj).join(', ')})`);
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
  else console.log(appliquer ? 'MIGRATION_1_4_29_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(`ERREUR : ${err.message}`); process.exit(1); });
}
