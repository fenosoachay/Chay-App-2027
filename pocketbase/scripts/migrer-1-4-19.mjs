#!/usr/bin/env node
// Migration 1.4.19 (idempotente ; appliquée avec la 1.4.18) :
//   Appel (collection)  appels audio / vidéo de Messages (LiveKit). Lecture : les participants de la conversation
//                       (temps réel : un appel qui sonne apparaît chez eux). Écriture : routes serveur seulement
//                       (pb_hooks/appels.pb.js).
//   AnnonceFete         Administration › Annonce fête : période, texte qui défile, décorations (jusqu'à 5),
//                       synchronisée avec le site chay.fr. Lecture publique des fêtes actives (selon « Pour qui »),
//                       écriture : admins.
//   Appel.statut        + annule (raccroché avant la réponse), occupe (déjà dans un autre appel).
//   Message.appel       carte d'appel façon Messenger (type, statut, durée) avec « Rappeler ».
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-19.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-19.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const texte = (name, max) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const date = (name) => ({ name, type: 'date', required: false, hidden: false, system: false, min: '', max: '' });
const choix = (name, values) => ({ name, type: 'select', values, maxSelect: 1, required: false, presentable: false, hidden: false, system: false });
const json = (name) => ({ name, type: 'json', maxSize: 20000, required: false, presentable: false, hidden: false, system: false });
const autodate = (name, onCreate, onUpdate) => ({ name, type: 'autodate', onCreate, onUpdate, hidden: false, system: false });
export const REGLE_AUDIENCE = '(audience = "" || audience = "tous" || @request.auth.role = "admin" || @request.auth.niveau = "vip" || (audience = "membre" && @request.auth.niveau = "membre"))';
export const LECTURE_FETES = `@request.auth.role = "admin" || (actif = true && ${REGLE_AUDIENCE})`;
const ADMINS = '@request.auth.role = "admin"';
const nombre = (name) => ({ name, type: 'number', required: false, hidden: false, system: false });
export const STATUTS_APPEL = ['sonne', 'en_cours', 'termine', 'manque', 'annule', 'refuse', 'occupe'];
export const LECTURE_APPELS = '@request.auth.id != "" && participant_ids ~ @request.auth.id';

export function collectionAppel() {
  return {
    name: 'Appel', type: 'base',
    listRule: LECTURE_APPELS, viewRule: LECTURE_APPELS, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      texte('conversation_id', 64), texte('initiateur_id', 64),
      choix('type', ['audio', 'video']), choix('statut', STATUTS_APPEL),
      json('participant_ids'), json('presents'),
      { name: 'groupe', type: 'bool', required: false, hidden: false, system: false },
      date('debut'), date('fin'), autodate('created', true, false), autodate('updated', true, true),
    ],
    indexes: ['CREATE INDEX idx_appel_conversation ON Appel (conversation_id, statut)'],
  };
}

export function collectionAnnonceFete() {
  return {
    name: 'AnnonceFete', type: 'base',
    listRule: LECTURE_FETES, viewRule: LECTURE_FETES, createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
    fields: [
      { ...texte('titre', 100), required: true }, { ...date('debut'), required: true }, { ...date('fin'), required: true },
      { name: 'actif', type: 'bool', required: false, hidden: false, system: false },
      texte('texte', 2000), choix('vitesse', ['lente', 'normale', 'rapide']), choix('style_texte', ['or', 'blanc', 'marque']),
      json('positions_texte'), json('decorations'), choix('intensite', ['legere', 'moyenne', 'forte']),
      choix('vitesse_deco', ['lente', 'normale', 'rapide']), choix('zone', ['fond', 'devant']), json('lieux_deco'),
      choix('audience', ['tous', 'membre', 'vip']), nombre('order'),
      autodate('created', true, false), autodate('updated', true, true),
    ],
    indexes: ['CREATE INDEX idx_annoncefete_periode ON AnnonceFete (actif, debut, fin)'],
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

/** Champs ajoutés ou complétés après coup (idempotent). */
async function champsAppels(url, headers, appliquer, log, faits) {
  const lire = async (nom) => {
    const r = await fetch(`${url}/api/collections/${nom}`, { headers });
    if (!r.ok) throw new Error(`lecture de ${nom} impossible (HTTP ${r.status})`);
    return r.json();
  };
  const ecrire = async (nom, fields) => {
    const r = await fetch(`${url}/api/collections/${nom}`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
    if (!r.ok) throw new Error(`${nom} : modification refusée (HTTP ${r.status}) ${(await r.text()).slice(0, 300)}`);
  };
  const appel = await lire('Appel');
  const statut = appel.fields.find((f) => f.name === 'statut');
  if (statut && STATUTS_APPEL.some((v) => !(statut.values || []).includes(v))) {
    log('  - Appel.statut : + annule, occupe');
    if (appliquer) await ecrire('Appel', appel.fields.map((f) => (f.name === 'statut' ? { ...f, values: STATUTS_APPEL } : f)));
    faits.push('Appel.statut');
  } else log('  = Appel.statut déjà à jour');
  const message = await lire('Message');
  if (!message.fields.some((f) => f.name === 'appel')) {
    log('  - Message.appel : nouveau champ (carte d\'appel)');
    if (appliquer) await ecrire('Message', [...message.fields, json('appel')]);
    faits.push('Message.appel');
  } else log('  = Message.appel existe déjà');
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  await creerSiAbsente(url, headers, collectionAppel(), appliquer, log, faits);
  await creerSiAbsente(url, headers, collectionAnnonceFete(), appliquer, log, faits);
  if (appliquer || !faits.includes('Appel')) await champsAppels(url, headers, appliquer, log, faits);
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
  else console.log(appliquer ? 'MIGRATION_1_4_19_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(`ERREUR : ${err.message}`); process.exit(1); });
}
