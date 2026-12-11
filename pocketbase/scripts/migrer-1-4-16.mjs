#!/usr/bin/env node
// Migration 1.4.16 (idempotente) :
//   BibleReglage (collection)  réglages de la Bible choisis par les admins. Une fiche par clé :
//                              cle « versions » -> valeur JSON { "<id version>": { lecture, comparateur } },
//                              chaque niveau valant « tous » (Utilisateur), « membre », « vip » ou « masquee ».
//                              Lecture pour tous les comptes connectés, écriture admins.
//   ConseilLecture (collection) textes de Bible › Conseils de lecture (plusieurs textes, dans l'ordre choisi) ;
//                              le premier texte, saisi avant cette collection (PageTexte cle « conseils »), y est recopié.
//   Karaoke.animation          animation du texte choisie par les admins (fondu, glisse, zoom, flou, remplissage).
//   Content.type, UserNotification.content_type : choix « wallpaper » ajouté s'il manque (listes de choix) :
//                              sans lui, la notification d'un fond d'écran était refusée (« Notification non envoyée »).
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-16.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-16.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const texte = (name, max) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const nombre = (name) => ({ name, type: 'number', required: false, hidden: false, system: false });
const date = (name) => ({ name, type: 'date', required: false, hidden: false, system: false, min: '', max: '' });
const autodate = (name, onCreate, onUpdate) => ({ name, type: 'autodate', onCreate, onUpdate, hidden: false, system: false });
const ADMINS = '@request.auth.role = "admin"';
const CONNECTES = '@request.auth.id != ""';

export function collectionBibleReglage() {
  return {
    name: 'BibleReglage', type: 'base',
    listRule: CONNECTES, viewRule: CONNECTES, createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
    fields: [
      { ...texte('cle', 50), required: true, pattern: '^[a-z_-]+$' }, texte('valeur', 20000),
      texte('created_by_id', 64), date('base44_created_date'), date('base44_updated_date'), texte('base44_created_by', 255),
      autodate('created', true, false), autodate('updated', true, true),
    ],
    indexes: ['CREATE UNIQUE INDEX idx_biblereglage_cle ON BibleReglage (cle)'],
  };
}

export function collectionConseilLecture() {
  return {
    name: 'ConseilLecture', type: 'base',
    listRule: CONNECTES, viewRule: CONNECTES, createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
    fields: [
      { ...texte('title', 200), required: true },
      { name: 'body', type: 'editor', required: true, hidden: false, system: false, maxSize: 0, convertURLs: false },
      nombre('order'),
      texte('created_by_id', 64), date('base44_created_date'), date('base44_updated_date'), texte('base44_created_by', 255),
      autodate('created', true, false), autodate('updated', true, true),
    ],
  };
}

export const CHAMPS = { Karaoke: [texte('animation', 30)] };

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  for (const [nom, champs] of Object.entries(CHAMPS)) {
    const r = await fetch(`${url}/api/collections/${nom}`, { headers });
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
  const c = collectionBibleReglage();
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
  // Choix manquants dans les listes (seulement si le champ est une liste de choix).
  for (const [nomCol, nomChamp, valeurs] of [['Content', 'type', ['wallpaper']], ['UserNotification', 'content_type', ['wallpaper']]]) {
    const rs = await fetch(`${url}/api/collections/${nomCol}`, { headers });
    if (!rs.ok) { log(`  ? ${nomCol} : lecture impossible (HTTP ${rs.status})`); continue; }
    const col = await rs.json();
    const champ = (col.fields || []).find((f) => f.name === nomChamp);
    if (!champ) { log(`  ? ${nomCol}.${nomChamp} : champ absent`); continue; }
    if (champ.type !== 'select') { log(`  = ${nomCol}.${nomChamp} : texte libre (${champ.type}), rien à faire`); continue; }
    const manque = valeurs.filter((v) => !(champ.values || []).includes(v));
    if (!manque.length) { log(`  = ${nomCol}.${nomChamp} : déjà à jour`); continue; }
    log(`  - ${nomCol}.${nomChamp} : nouveaux choix ${manque.join(', ')}`);
    if (appliquer) {
      const fields = col.fields.map((f) => (f.name === nomChamp ? { ...f, values: [...f.values, ...manque] } : f));
      const p = await fetch(`${url}/api/collections/${nomCol}`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
      if (!p.ok) throw new Error(`${nomCol} : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(`${nomCol}.${nomChamp}`);
  }

  // Textes des Conseils de lecture : collection, puis copie du texte déjà saisi (une seule fois).
  const cl = collectionConseilLecture();
  const rc = await fetch(`${url}/api/collections/${cl.name}`, { headers });
  let creee = false;
  if (rc.ok) log(`  = ${cl.name} existe déjà`);
  else if (rc.status !== 404) throw new Error(`lecture de ${cl.name} impossible (HTTP ${rc.status})`);
  else {
    log(`  - ${cl.name} : nouvelle collection`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections`, { method: 'POST', headers, body: JSON.stringify(cl) });
      if (!p.ok) throw new Error(`${cl.name} : création refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(cl.name);
    creee = true;
  }
  if (creee) {
    const filtre = encodeURIComponent('cle="conseils"');
    const ra = await fetch(`${url}/api/collections/PageTexte/records?perPage=1&filter=${filtre}`, { headers });
    const ancien = ra.ok ? ((await ra.json()).items || [])[0] : null;
    if (ancien) {
      log(`  - ${cl.name} : recopie du texte « ${ancien.title} »`);
      if (appliquer) {
        const p = await fetch(`${url}/api/collections/${cl.name}/records`, {
          method: 'POST', headers, body: JSON.stringify({ title: ancien.title, body: ancien.body, order: 0 }),
        });
        if (!p.ok) throw new Error(`recopie du texte refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
      }
      faits.push(`${cl.name} : texte recopié`);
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
  else console.log(appliquer ? 'MIGRATION_1_4_16_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });
}
