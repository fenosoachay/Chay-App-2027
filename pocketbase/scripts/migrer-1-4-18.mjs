#!/usr/bin/env node
// Migration 1.4.18 (idempotente) :
//   CompteSupprime (collection)  compteur des comptes supprimés (date, raison) ; réservée au serveur.
//   Chant (collection)           Accueil › Réunion › « Au programme » : chants d'une réunion, dans l'ordre, liés aux
//                                Paroles (mêmes règles de lecture que Paroles ; écriture : admins).
//   Announcement.programme       réunion « avec programme » (oui/non) ; Chant.reunion_id : la réunion du chant.
//   Announcement.audience        « C'est pour » (Utilisateur / Membre / VIP) : règles de lecture mises à jour.
//   Vocabulaire de l'Alliance    catégories de quiz renommées, et textes des contenus écrits par les admins
//                                (collections dont la création est réservée aux admins), hors Écritures
//                                (collections Bible, versets) : expressions converties par src/lib/alliance.js.
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-18.mjs              -> simulation (liste ce qui changerait)
//   node pocketbase/scripts/migrer-1-4-18.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';
import { versAlliance, contientAncienMot } from '../../src/lib/alliance.js';

const texte = (name, max) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const nombre = (name) => ({ name, type: 'number', required: false, hidden: false, system: false });
const date = (name) => ({ name, type: 'date', required: false, hidden: false, system: false, min: '', max: '' });
const autodate = (name, onCreate, onUpdate) => ({ name, type: 'autodate', onCreate, onUpdate, hidden: false, system: false });
const ADMINS = '@request.auth.role = "admin"';
const base44 = () => [texte('created_by_id', 64), date('base44_created_date'), date('base44_updated_date'), texte('base44_created_by', 255),
  autodate('created', true, false), autodate('updated', true, true)];

export function collectionCompteSupprime() {
  return {
    name: 'CompteSupprime', type: 'base',
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [texte('raison', 20), date('date'), autodate('created', true, false), autodate('updated', true, true)],
  };
}

export function collectionChant(regles) {
  return {
    name: 'Chant', type: 'base',
    listRule: regles.listRule, viewRule: regles.viewRule, createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
    fields: [{ ...texte('parole_id', 64), required: true }, texte('reunion_id', 64), nombre('order'), ...base44()],
  };
}

// Catégories de quiz : anciennes valeurs -> nouvelles (valeurs enregistrées, pas seulement les libellés).
export const VALEURS = [['ancien_testament', 'ancienne_alliance'], ['nouveau_testament', 'nouvelle_alliance']];
// Écritures et données techniques : jamais modifiées.
export const EXCLUES = /bible|verse|verset|strong|concordance|^_|courriel|activite|position|compte/i;

/** Nouvelle valeur d'un champ texte (catégorie exacte, ou expressions converties), ou null si rien ne change. */
export function convertir(valeur) {
  if (typeof valeur !== 'string' || !valeur) return null;
  for (const [a, b] of VALEURS) if (valeur === a) return b;
  if (!contientAncienMot(valeur)) return null;
  const v = versAlliance(valeur);
  return v === valeur ? null : v;
}

async function lire(url, headers, chemin) {
  const r = await fetch(`${url}${chemin}`, { headers });
  if (!r.ok) throw new Error(`lecture ${chemin} impossible (HTTP ${r.status})`);
  return r.json();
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

export const CHAMPS = {
  Announcement: [
    { name: 'programme', type: 'bool', required: false, hidden: false, system: false },
    { name: 'audience', type: 'select', values: ['tous', 'membre', 'vip'], maxSelect: 1, required: false, presentable: false, hidden: false, system: false },
  ],
  Chant: [texte('reunion_id', 64)],
};

async function ajouterChamps(url, headers, appliquer, log, faits) {
  for (const [nom, champs] of Object.entries(CHAMPS)) {
    const r = await fetch(`${url}/api/collections/${nom}`, { headers });
    if (r.status === 404 && !appliquer) { log(`  = ${nom} : sera créée avec ses champs`); continue; }
    if (!r.ok) throw new Error(`lecture de ${nom} impossible (HTTP ${r.status})`);
    const col = await r.json();
    const manquants = champs.filter((c) => !(col.fields || []).some((f) => f.name === c.name));
    if (!manquants.length) { log(`  = ${nom} : champs déjà présents`); continue; }
    log(`  - ${nom} : nouveaux champs ${manquants.map((c) => c.name).join(', ')}`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections/${nom}`, { method: 'PATCH', headers, body: JSON.stringify({ fields: [...col.fields, ...manquants] }) });
      if (!p.ok) throw new Error(`${nom} : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    for (const c of manquants) faits.push(`${nom}.${c.name}`);
  }
}

// Lecture des annonces : comptes connectés, archivées réservées aux admins (avant), et maintenant « C'est pour ».
export const REGLE_AUDIENCE = '(audience = "" || audience = "tous" || @request.auth.role = "admin" || @request.auth.niveau = "vip" || (audience = "membre" && @request.auth.niveau = "membre"))';
export const LECTURE_ANNONCES = `@request.auth.id != "" && (archived = false || @request.auth.role = "admin") && ${REGLE_AUDIENCE}`;

async function reglesAnnonces(url, headers, appliquer, log, faits) {
  const r = await fetch(`${url}/api/collections/Announcement`, { headers });
  if (!r.ok) return;
  const col = await r.json();
  if (col.listRule === LECTURE_ANNONCES && col.viewRule === LECTURE_ANNONCES) { log('  = Announcement : règles déjà à jour'); return; }
  log('  - Announcement : lecture selon « C\'est pour » (Utilisateur / Membre / VIP)');
  if (appliquer) {
    const p = await fetch(`${url}/api/collections/Announcement`, { method: 'PATCH', headers, body: JSON.stringify({ listRule: LECTURE_ANNONCES, viewRule: LECTURE_ANNONCES }) });
    if (!p.ok) throw new Error(`Announcement : règles refusées (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  faits.push('Announcement (règles)');
}

async function alliance(url, headers, appliquer, log, faits) {
  const cols = (await lire(url, headers, '/api/collections?perPage=500')).items || [];
  for (const col of cols) {
    if (col.system || col.type !== 'base' || EXCLUES.test(col.name)) continue;
    const quiz = /^Quiz/.test(col.name);
    if (!quiz && !String(col.createRule || '').includes('role = "admin"')) continue; // contenus écrits par les admins
    const champs = (col.fields || []).filter((f) => ['text', 'editor', 'select'].includes(f.type)).map((f) => f.name);
    // Listes fermées : nouvelles valeurs ajoutées à côté des anciennes.
    const selects = (col.fields || []).filter((f) => f.type === 'select' && VALEURS.some(([a]) => (f.values || []).includes(a)));
    if (selects.length) {
      log(`  - ${col.name} : catégories « Alliance » ajoutées aux listes`);
      if (appliquer) {
        const fields = col.fields.map((f) => (selects.includes(f) ? { ...f, values: [...new Set([...f.values, ...VALEURS.filter(([a]) => f.values.includes(a)).map(([, b]) => b)])] } : f));
        const p = await fetch(`${url}/api/collections/${col.id}`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
        if (!p.ok) throw new Error(`${col.name} : listes refusées (HTTP ${p.status})`);
      }
      faits.push(`${col.name} (listes)`);
    }
    let n = 0;
    let exemple = '';
    for (let page = 1; ; page++) {
      const res = await lire(url, headers, `/api/collections/${encodeURIComponent(col.name)}/records?perPage=500&page=${page}&skipTotal=1`);
      for (const rec of res.items || []) {
        const modif = {};
        for (const c of champs) {
          const v = convertir(rec[c]);
          if (v !== null) modif[c] = v;
        }
        if (!Object.keys(modif).length) continue;
        n++;
        if (!exemple) exemple = String(Object.values(modif)[0]).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 90);
        if (appliquer) {
          const p = await fetch(`${url}/api/collections/${encodeURIComponent(col.name)}/records/${rec.id}`, { method: 'PATCH', headers, body: JSON.stringify(modif) });
          if (!p.ok) throw new Error(`${col.name} ${rec.id} : modification refusée (HTTP ${p.status})`);
        }
      }
      if ((res.items || []).length < 500) break;
    }
    if (n) {
      log(`  - ${col.name} : ${n} fiche${n > 1 ? 's' : ''} (ex. « ${exemple} »)`);
      faits.push(`${col.name} (${n})`);
    }
  }
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  await creerSiAbsente(url, headers, collectionCompteSupprime(), appliquer, log, faits);
  const paroles = await lire(url, headers, '/api/collections/Paroles');
  await creerSiAbsente(url, headers, collectionChant(paroles), appliquer, log, faits);
  await ajouterChamps(url, headers, appliquer, log, faits);
  await reglesAnnonces(url, headers, appliquer, log, faits);
  await alliance(url, headers, appliquer, log, faits);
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
  else console.log(appliquer ? 'MIGRATION_1_4_18_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });
}
