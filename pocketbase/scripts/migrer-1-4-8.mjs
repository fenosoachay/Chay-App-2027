#!/usr/bin/env node
// Migration 1.4.8 (idempotente) : « C'est pour » (Utilisateur / Membre / VIP) sur les PLAYLISTS et sous-playlists ;
// 2e passage : champ « description » sur Playlist, MusicTrack, Sermon, Video, VideoEnfant (s'il manque).
//
// (collection Playlist : champ audience + même règle de lecture que les autres contenus). Une playlist réservée
// n'est renvoyée qu'aux comptes qui peuvent la voir ; les admins voient tout. Playlists existantes : « Utilisateur ».
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-8.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-8.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

export const REGLE_AUDIENCE = '(audience = "" || audience = "tous" || @request.auth.role = "admin" || @request.auth.niveau = "vip" || (audience = "membre" && @request.auth.niveau = "membre"))';
export const CHAMP_AUDIENCE = { name: 'audience', type: 'select', values: ['tous', 'membre', 'vip'], maxSelect: 1, required: false, hidden: false, system: false };

/** Règle de lecture avec « C'est pour » (null = superusers seulement : inchangée ; déjà faite : inchangée). */
export function regleAvecAudience(regle) {
  if (regle === null || regle === undefined) return regle;
  if (String(regle).includes('audience')) return regle;
  return regle ? `(${regle}) && ${REGLE_AUDIENCE}` : REGLE_AUDIENCE;
}

/** Mise à jour de Playlist à envoyer, ou null si déjà à jour. */
export function majPlaylist(col) {
  const fields = Array.isArray(col.fields) ? col.fields : [];
  const aChamp = fields.some((f) => f.name === 'audience');
  const listRule = regleAvecAudience(col.listRule);
  const viewRule = regleAvecAudience(col.viewRule);
  if (aChamp && listRule === col.listRule && viewRule === col.viewRule) return null;
  return { fields: aChamp ? fields : [...fields, CHAMP_AUDIENCE], listRule, viewRule };
}

// Description (1.4.8, 2e passage) : champ texte « description » sur les playlists et les contenus des playlists, pour
// que la description saisie dans l'admin soit gardée et affichée (la musique n'en avait pas).
export const COLLECTIONS_DESCRIPTION = ['Playlist', 'MusicTrack', 'Sermon', 'Video', 'VideoEnfant'];
export const CHAMP_DESCRIPTION = { name: 'description', type: 'text', required: false, hidden: false, system: false, presentable: false, min: 0, max: 5000, pattern: '' };

/** Champs à envoyer pour ajouter « description », ou null s'il existe déjà. */
export function majDescription(col) {
  const fields = Array.isArray(col.fields) ? col.fields : [];
  return fields.some((f) => f.name === 'description') ? null : { fields: [...fields, CHAMP_DESCRIPTION] };
}

async function migrerDescriptions(url, headers, appliquer, log) {
  const faits = [];
  for (const nom of COLLECTIONS_DESCRIPTION) {
    const r = await fetch(`${url}/api/collections/${nom}`, { headers });
    if (r.status === 404) { log(`  . ${nom} : collection absente, ignorée`); continue; }
    if (!r.ok) throw new Error(`lecture de ${nom} impossible (HTTP ${r.status})`);
    const maj = majDescription(await r.json());
    if (!maj) { log(`  = ${nom} : description déjà en place`); continue; }
    log(`  - ${nom} : champ description ajouté`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections/${nom}`, { method: 'PATCH', headers, body: JSON.stringify(maj) });
      if (!p.ok) throw new Error(`${nom} : mise à jour refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(`${nom}.description`);
  }
  return faits;
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = await migrerPlaylist(url, headers, { appliquer, log });
  return [...faits, ...(await migrerDescriptions(url, headers, appliquer, log))];
}

async function migrerPlaylist(url, headers, { appliquer = false, log = () => {} } = {}) {
  const r = await fetch(`${url}/api/collections/Playlist`, { headers });
  if (!r.ok) throw new Error(`lecture de Playlist impossible (HTTP ${r.status})`);
  const maj = majPlaylist(await r.json());
  if (!maj) { log('  = Playlist : « C\'est pour » déjà en place'); return []; }
  log('  - Playlist : champ audience + lecture selon « C\'est pour » (Utilisateur / Membre / VIP)');
  if (appliquer) {
    const p = await fetch(`${url}/api/collections/Playlist`, { method: 'PATCH', headers, body: JSON.stringify(maj) });
    if (!p.ok) throw new Error(`Playlist : mise à jour refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  return ['Playlist'];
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
  else console.log(appliquer ? 'MIGRATION_1_4_8_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });
}
