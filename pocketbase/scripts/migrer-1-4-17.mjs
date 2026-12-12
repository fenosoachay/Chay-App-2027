#!/usr/bin/env node
// Migration 1.4.17 (idempotente) :
//   users.derniere_activite (date, cachée) : suppression automatique des comptes inactifs (30 jours sans ouvrir
//                              l'app ; suppression directe, puis e-mail).
//   CourrielGroupe (collection) e-mails envoyés à tous par lots (annonce de la règle d'inactivité) ; réservée au serveur.
//   Livre (collection)         Multimédia › Article › Livres : livres recommandés par les admins.
//   FichierAdmin.fichier       types acceptés élargis aux livres (EPUB, Word, LibreOffice, texte), si le champ les limite.
//   Livre.audience + règles   « C'est pour » (Tout le monde / Membre / VIP), comme les autres contenus.
//   Listes fermées            « livres » à côté de « articles », « Livre » à côté de « Article » (playlists des livres,
//                              liens de playlist, nouveautés, notifications).
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-17.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-17.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const texte = (name, max) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const nombre = (name) => ({ name, type: 'number', required: false, hidden: false, system: false });
const date = (name, hidden = false) => ({ name, type: 'date', required: false, hidden, system: false, min: '', max: '' });
const json = (name) => ({ name, type: 'json', required: false, hidden: false, system: false, maxSize: 2000000 });
const autodate = (name, onCreate, onUpdate) => ({ name, type: 'autodate', onCreate, onUpdate, hidden: false, system: false });
const ADMINS = '@request.auth.role = "admin"';
const CONNECTES = '@request.auth.id != ""';
const choix = (name, values) => ({ name, type: 'select', values, maxSelect: 1, required: false, presentable: false, hidden: false, system: false });
export const REGLE_AUDIENCE = '(audience = "" || audience = "tous" || @request.auth.role = "admin" || @request.auth.niveau = "vip" || (audience = "membre" && @request.auth.niveau = "membre"))';
export const LECTURE_LIVRES = `${CONNECTES} && ${REGLE_AUDIENCE}`;
const base44 = () => [texte('created_by_id', 64), date('base44_created_date'), date('base44_updated_date'), texte('base44_created_by', 255),
  autodate('created', true, false), autodate('updated', true, true)];

export const CHAMPS = { users: [date('derniere_activite', true)], Livre: [choix('audience', ['tous', 'membre', 'vip'])] };

export function collectionCourrielGroupe() {
  return {
    name: 'CourrielGroupe', type: 'base',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [texte('nom', 80), texte('sujet', 300), texte('html', 60000), texte('texte', 30000), json('restants'),
      nombre('envoyes'), texte('statut', 20), ...base44()],
  };
}

export function collectionLivre() {
  return {
    name: 'Livre', type: 'base',
    listRule: LECTURE_LIVRES, viewRule: LECTURE_LIVRES, createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
    fields: [
      choix('audience', ['tous', 'membre', 'vip']), { ...texte('title', 200), required: true }, texte('auteur', 200), texte('image_url', 1000),
      { name: 'pourquoi', type: 'editor', required: false, hidden: false, system: false, maxSize: 0, convertURLs: false },
      texte('fichier_url', 1000), texte('fichier_nom', 300), nombre('order'), ...base44(),
    ],
  };
}

async function creerSiAbsente(url, headers, c, appliquer, log, faits) {
  const r = await fetch(`${url}/api/collections/${c.name}`, { headers });
  if (r.ok) { log(`  = ${c.name} existe déjà`); return; }
  if (r.status !== 404) throw new Error(`lecture de ${c.name} impossible (HTTP ${r.status})`);
  log(`  - ${c.name} : nouvelle collection`);
  if (appliquer) {
    const p = await fetch(`${url}/api/collections`, { method: 'POST', headers, body: JSON.stringify(c) });
    if (!p.ok) throw new Error(`${c.name} : création refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  faits.push(c.name);
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  await creerSiAbsente(url, headers, collectionCourrielGroupe(), appliquer, log, faits);
  await creerSiAbsente(url, headers, collectionLivre(), appliquer, log, faits);
  for (const [nom, champs] of Object.entries(CHAMPS)) {
    const r = await fetch(`${url}/api/collections/${nom}`, { headers });
    if (r.status === 404 && !appliquer) { log(`  = ${nom} : sera créée avec ses champs`); continue; }
    if (!r.ok) throw new Error(`lecture de ${nom} impossible (HTTP ${r.status})`);
    const col = await r.json();
    const noms = new Set((col.fields || []).map((f) => f.name));
    const manquants = champs.filter((f) => !noms.has(f.name));
    if (!manquants.length) { log(`  = ${nom} : champs déjà présents`); continue; }
    log(`  - ${nom} : nouveaux champs ${manquants.map((f) => f.name).join(', ')}`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections/${nom}`, { method: 'PATCH', headers, body: JSON.stringify({ fields: [...col.fields, ...manquants] }) });
      if (!p.ok) throw new Error(`${nom} : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(...manquants.map((f) => `${nom}.${f.name}`));
  }
  await reglesLivre(url, headers, appliquer, log, faits);
  await completerSelects(url, headers, appliquer, log, faits);
  await elargirTypes(url, headers, appliquer, log, faits);
  return faits;
}

/** Livre : lecture selon « C'est pour » (règles créées avant l'ajout du champ). */
async function reglesLivre(url, headers, appliquer, log, faits) {
  const r = await fetch(`${url}/api/collections/Livre`, { headers });
  if (!r.ok) return; // simulation : collection pas encore créée
  const col = await r.json();
  if (col.listRule === LECTURE_LIVRES && col.viewRule === LECTURE_LIVRES) { log('  = Livre : règles déjà à jour'); return; }
  log('  - Livre : lecture selon « C\'est pour » (Tout le monde / Membre / VIP)');
  if (appliquer) {
    const p = await fetch(`${url}/api/collections/Livre`, { method: 'PATCH', headers, body: JSON.stringify({ listRule: LECTURE_LIVRES, viewRule: LECTURE_LIVRES }) });
    if (!p.ok) throw new Error(`Livre : règles refusées (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  faits.push('Livre (règles)');
}

export const VALEURS_EN_PLUS = [['articles', 'livres'], ['Article', 'Livre']];
export const COLLECTIONS_A_COMPLETER = ['Playlist', 'PlaylistTrack', 'PlaylistItem', 'Content', 'UserNotification', 'AppNotification'];

/** Champs select modifiés (ou null) : ajoute les valeurs manquantes à côté de leur « modèle ». */
export function selectsCompletes(fields) {
  let change = false;
  const nouveaux = (fields || []).map((f) => {
    if (f.type !== 'select' || !Array.isArray(f.values)) return f;
    const ajout = VALEURS_EN_PLUS.filter(([modele, v]) => f.values.includes(modele) && !f.values.includes(v)).map(([, v]) => v);
    if (!ajout.length) return f;
    change = true;
    return { ...f, values: [...f.values, ...ajout] };
  });
  return change ? nouveaux : null;
}

async function completerSelects(url, headers, appliquer, log, faits) {
  for (const nom of COLLECTIONS_A_COMPLETER) {
    const r = await fetch(`${url}/api/collections/${nom}`, { headers });
    if (r.status === 404) { log(`  = ${nom} absente`); continue; }
    if (!r.ok) throw new Error(`lecture de ${nom} impossible (HTTP ${r.status})`);
    const col = await r.json();
    const fields = selectsCompletes(col.fields);
    if (!fields) { log(`  = ${nom} : listes déjà complètes`); continue; }
    log(`  - ${nom} : « livres » / « Livre » ajoutés aux listes fermées`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections/${nom}`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
      if (!p.ok) throw new Error(`${nom} : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(`${nom} (listes)`);
  }
}

export const TYPES_LIVRES = ['application/epub+zip', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.oasis.opendocument.text', 'text/plain', 'text/markdown'];

async function elargirTypes(url, headers, appliquer, log, faits) {
  const r = await fetch(`${url}/api/collections/FichierAdmin`, { headers });
  if (r.status === 404) { log('  = FichierAdmin absente'); return; }
  if (!r.ok) throw new Error(`lecture de FichierAdmin impossible (HTTP ${r.status})`);
  const col = await r.json();
  const champ = (col.fields || []).find((f) => f.type === 'file');
  const avant = Array.isArray(champ?.mimeTypes) ? champ.mimeTypes : [];
  if (!champ || !avant.length) { log('  = FichierAdmin : tous les types sont déjà acceptés'); return; }
  const manquants = TYPES_LIVRES.filter((t) => !avant.includes(t));
  if (!manquants.length) { log('  = FichierAdmin : types des livres déjà acceptés'); return; }
  log(`  - FichierAdmin : types des livres (${manquants.length})`);
  if (appliquer) {
    const fields = col.fields.map((f) => (f === champ ? { ...f, mimeTypes: [...avant, ...manquants] } : f));
    const p = await fetch(`${url}/api/collections/FichierAdmin`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
    if (!p.ok) throw new Error(`FichierAdmin : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  faits.push('FichierAdmin (types des livres)');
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
  else console.log(appliquer ? 'MIGRATION_1_4_17_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });
}
