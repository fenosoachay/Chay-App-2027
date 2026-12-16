#!/usr/bin/env node
// Migration 1.4.26 (idempotente) — journal du profil :
//   JournalPublication (collection)  publications du journal : auteur, texte, photos / vidéo, confidentialité
//                                    (moi, tous, membre, vip). Réservée au serveur : l'app passe par les routes
//                                    journal* (pb_hooks/journal.pb.js), qui appliquent la confidentialité.
//   UserNotification.type / content_type : choix « journal » ajouté s'ils sont des listes de choix.
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-26.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-26.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const texte = (name, max, required = false) => ({ name, type: 'text', required, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const autodate = (name, onCreate, onUpdate) => ({ name, type: 'autodate', onCreate, onUpdate, hidden: false, system: false });

export function collectionJournal() {
  return {
    name: 'JournalPublication', type: 'base',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      texte('auteur_id', 64, true),
      texte('texte', 5000),
      { name: 'medias', type: 'json', required: false, hidden: false, system: false, maxSize: 0 },
      { name: 'visibilite', type: 'select', values: ['moi', 'tous', 'membre', 'vip'], maxSelect: 1, required: true, presentable: false, hidden: false, system: false },
      { name: 'modifie_le', type: 'date', required: false, hidden: false, system: false, min: '', max: '' },
      autodate('created', true, false), autodate('updated', true, true),
    ],
    indexes: ['CREATE INDEX idx_journal_auteur ON JournalPublication (auteur_id, created)'],
  };
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  const c = collectionJournal();
  const r = await fetch(`${url}/api/collections/${c.name}`, { headers });
  if (r.ok) log(`  = ${c.name} existe déjà`);
  else if (r.status !== 404) throw new Error(`lecture de ${c.name} impossible (HTTP ${r.status})`);
  else {
    log(`  - ${c.name} : nouvelle collection`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections`, { method: 'POST', headers, body: JSON.stringify(c) });
      if (!p.ok) throw new Error(`${c.name} : création refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(c.name);
  }
  // Choix « journal » dans les listes de choix des notifications (rien si ce sont des champs texte libres).
  const rs = await fetch(`${url}/api/collections/UserNotification`, { headers });
  if (!rs.ok) throw new Error(`lecture de UserNotification impossible (HTTP ${rs.status})`);
  const col = await rs.json();
  let fields = col.fields || [];
  const ajouts = [];
  for (const nom of ['type', 'content_type']) {
    const champ = fields.find((f) => f.name === nom);
    if (!champ) { log(`  ? UserNotification.${nom} : champ absent`); continue; }
    if (champ.type !== 'select') { log(`  = UserNotification.${nom} : texte libre (${champ.type}), rien à faire`); continue; }
    if ((champ.values || []).includes('journal')) { log(`  = UserNotification.${nom} : déjà à jour`); continue; }
    fields = fields.map((f) => (f.name === nom ? { ...f, values: [...f.values, 'journal'] } : f));
    ajouts.push(nom);
  }
  if (ajouts.length) {
    log(`  - UserNotification : choix « journal » ajouté à ${ajouts.join(', ')}`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections/UserNotification`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
      if (!p.ok) throw new Error(`UserNotification : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(...ajouts.map((n) => `UserNotification.${n}`));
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
  else console.log(appliquer ? 'MIGRATION_1_4_26_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(`ERREUR : ${err.message}`); process.exit(1); });
}
