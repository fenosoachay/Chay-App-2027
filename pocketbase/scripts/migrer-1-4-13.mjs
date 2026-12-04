#!/usr/bin/env node
// Migration 1.4.13 (idempotente) : section « En service » (StaffMember) et documents de l'assistant.
//   user_id        compte associé à la fiche (choisi par un admin) ;
//   disponibilite  choix de la personne : « disponible » (profil visible, on peut lui écrire), « indisponible »,
//                  ou vide tant qu'elle n'a pas répondu au message de Chay (profil caché).
// Le hook pb_hooks/en_service.pb.js envoie le message et ne donne user_id qu'aux lecteurs autorisés.
//   AssistantDocument  documents d'entraînement de l'assistant (texte extrait par l'appli) : admins seulement ;
//                      pb_hooks/assistant_documents.pb.js n'en renvoie aux membres que les phrases utiles.
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-13.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-13.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const texte = (name, max) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const choix = (name, values) => ({ name, type: 'select', values, maxSelect: 1, required: false, hidden: false, system: false });
const nombre = (name) => ({ name, type: 'number', required: false, hidden: false, system: false });
const bool = (name) => ({ name, type: 'bool', required: false, hidden: false, system: false });
const date = (name) => ({ name, type: 'date', required: false, hidden: false, system: false, min: '', max: '' });
const autodate = (name, onCreate, onUpdate) => ({ name, type: 'autodate', onCreate, onUpdate, hidden: false, system: false });
const ADMINS = '@request.auth.role = "admin"';

export function collectionAssistantDocument() {
  return {
    name: 'AssistantDocument', type: 'base',
    listRule: ADMINS, viewRule: ADMINS, createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
    fields: [
      { ...texte('titre', 200), required: true }, texte('nom_fichier', 300), texte('format', 10),
      { ...texte('texte', 2000000), required: true }, nombre('mots'), bool('actif'),
      nombre('order'), texte('created_by_id', 64), date('base44_created_date'), date('base44_updated_date'), texte('base44_created_by', 255),
      autodate('created', true, false), autodate('updated', true, true),
    ],
  };
}

export const NOUVEAUX_CHAMPS = [texte('user_id', 30), choix('disponibilite', ['disponible', 'indisponible'])];

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = await migrerDocuments(url, headers, { appliquer, log });
  return [...faits, ...await migrerStaff(url, headers, { appliquer, log })];
}

async function migrerDocuments(url, headers, { appliquer, log }) {
  const def = collectionAssistantDocument();
  const r = await fetch(`${url}/api/collections/${def.name}`, { headers });
  if (r.ok) { log(`  = ${def.name} existe déjà`); return []; }
  if (r.status !== 404) throw new Error(`lecture de ${def.name} impossible (HTTP ${r.status})`);
  log(`  - ${def.name} : nouvelle collection`);
  if (appliquer) {
    const p = await fetch(`${url}/api/collections`, { method: 'POST', headers, body: JSON.stringify(def) });
    if (!p.ok) throw new Error(`${def.name} : création refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  return [def.name];
}

async function migrerStaff(url, headers, { appliquer, log }) {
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
