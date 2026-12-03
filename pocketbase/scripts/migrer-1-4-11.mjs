#!/usr/bin/env node
// Migration 1.4.11 (idempotente) : assistant biblique (Bible › Assistant biblique), sous le contrôle des admins.
//   AssistantNote     fiches question → réponse écrites par les responsables ; « brouillon » ou « publie » :
//                     tout le monde lit les fiches publiées (l'assistant marche sans compte et hors connexion),
//                     les admins voient aussi les brouillons ; pouces 👍/👎 comptés par le serveur ;
//   AssistantReglage  réglages (mode strict, Bible, dictionnaire, sujets réservés et leur message) : lecture publique ;
//   AssistantQuestion questions posées sans fiche (anonymes), écrites par le serveur, lues par les admins ;
//   AssistantAvis     avis 👍/👎 sur les réponses (anonymes), écrits par le serveur, lus par les admins.
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-11.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-11.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const ADMINS = '@request.auth.role = "admin"';
const texte = (name, max, extra = {}) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '', ...extra });
const nombre = (name) => ({ name, type: 'number', required: false, hidden: false, system: false });
const date = (name) => ({ name, type: 'date', required: false, hidden: false, system: false, min: '', max: '' });
const autodate = (name, onCreate, onUpdate) => ({ name, type: 'autodate', onCreate, onUpdate, hidden: false, system: false });
const choix = (name, values, extra = {}) => ({ name, type: 'select', values, maxSelect: 1, required: false, hidden: false, system: false, ...extra });

const communs = () => [
  nombre('order'),
  texte('created_by_id', 64),
  date('base44_created_date'),
  date('base44_updated_date'),
  texte('base44_created_by', 255),
  autodate('created', true, false),
  autodate('updated', true, true),
];
const bool = (name) => ({ name, type: 'bool', required: false, hidden: false, system: false });
const PUBLIE_OU_ADMIN = 'statut = "publie" || @request.auth.role = "admin"';

export function collectionAssistantNote() {
  return {
    name: 'AssistantNote',
    type: 'base',
    listRule: PUBLIE_OU_ADMIN, viewRule: PUBLIE_OU_ADMIN, createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
    fields: [
      choix('statut', ['brouillon', 'publie'], { required: true }),
      nombre('pouce_haut'),
      nombre('pouce_bas'),
      texte('question', 300, { required: true }),
      texte('variantes', 2000),
      choix('langue', ['fr', 'en', 'es'], { required: true }),
      texte('reponse', 8000, { required: true }),
      texte('versets', 500),
      nombre('order'),
      texte('created_by_id', 64),
      date('base44_created_date'),
      date('base44_updated_date'),
      texte('base44_created_by', 255),
      autodate('created', true, false),
      autodate('updated', true, true),
    ],
    indexes: ['CREATE INDEX idx_assistantnote_order ON AssistantNote (`order`)'],
  };
}

export function autresCollections() {
  return [
    {
      name: 'AssistantReglage', type: 'base',
      listRule: '', viewRule: '', createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
      fields: [bool('strict'), bool('sans_bible'), bool('sans_dictionnaire'), texte('sujets', 3000), texte('message_reserve', 1000), ...communs()],
    },
    {
      name: 'AssistantQuestion', type: 'base',
      listRule: ADMINS, viewRule: ADMINS, createRule: null, updateRule: ADMINS, deleteRule: ADMINS,
      fields: [texte('cle', 300, { required: true }), texte('texte', 300, { required: true }), choix('langue', ['fr', 'en', 'es']),
        nombre('nombre'), date('derniere'), choix('statut', ['nouvelle', 'ignoree', 'repondue']), ...communs()],
      indexes: ['CREATE UNIQUE INDEX idx_assistantquestion_cle ON AssistantQuestion (cle, langue)'],
    },
    {
      name: 'AssistantAvis', type: 'base',
      listRule: ADMINS, viewRule: ADMINS, createRule: null, updateRule: ADMINS, deleteRule: ADMINS,
      fields: [texte('question', 300, { required: true }), choix('langue', ['fr', 'en', 'es']), choix('avis', ['haut', 'bas'], { required: true }),
        texte('fiche', 300), texte('resume', 600), texte('commentaire', 500), bool('traite'), ...communs()],
    },
  ];
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  for (const def of [collectionAssistantNote(), ...autresCollections()]) {
    const r = await fetch(`${url}/api/collections/${def.name}`, { headers });
    if (r.ok) { log(`  = ${def.name} existe déjà`); continue; }
    if (r.status !== 404) throw new Error(`lecture de ${def.name} impossible (HTTP ${r.status})`);
    log(`  - ${def.name} : nouvelle collection`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections`, { method: 'POST', headers, body: JSON.stringify(def) });
      if (!p.ok) throw new Error(`${def.name} : création refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(def.name);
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
  else console.log(appliquer ? 'MIGRATION_1_4_11_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });
}
