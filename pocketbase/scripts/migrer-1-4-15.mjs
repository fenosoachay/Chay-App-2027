#!/usr/bin/env node
// Migration 1.4.15 (idempotente) : nouveaux champs, ajoutés seulement s'ils manquent.
//   GalleryImage.description  texte affiché en haut de la photo (Galerie) ;
//   Paroles.accords           paroles avec accords « [Do]Ta grâce me [Sol]suffit » (notes pour les musiciens) ;
//   Paroles.tonalite / tempo / capo / partition_url  repères des musiciens et partition jointe (PDF ou image) ;
//   Karaoke (collection)      karaoké d'un chant (musique_id) : lignes [{ t, texte }] en JSON et fond en dégradé ;
//                             musique_id « defaut » = fond par défaut. Lecture pour tous, écriture admins.
//   SiteBloc.icone            choix « playstore » et « appstore » ajoutés (boutons et liens du site chay.fr).
//   SiteCapture.rangee        choix « heros » ajouté (téléphones du haut de la page Application, 3 au plus).
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-15.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-15.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const texte = (name, max) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const nombre = (name) => ({ name, type: 'number', required: false, hidden: false, system: false });
const date = (name) => ({ name, type: 'date', required: false, hidden: false, system: false, min: '', max: '' });
const autodate = (name, onCreate, onUpdate) => ({ name, type: 'autodate', onCreate, onUpdate, hidden: false, system: false });
const ADMINS = '@request.auth.role = "admin"';

export function collectionKaraoke() {
  return {
    name: 'Karaoke', type: 'base',
    listRule: '', viewRule: '', createRule: ADMINS, updateRule: ADMINS, deleteRule: ADMINS,
    fields: [
      { ...texte('musique_id', 64), required: true }, texte('titre', 300), texte('lignes', 100000), texte('fond', 200),
      nombre('order'), texte('created_by_id', 64), date('base44_created_date'), date('base44_updated_date'), texte('base44_created_by', 255),
      autodate('created', true, false), autodate('updated', true, true),
    ],
    indexes: ['CREATE UNIQUE INDEX idx_karaoke_musique ON Karaoke (musique_id)'],
  };
}

export const CHAMPS = {
  GalleryImage: [texte('description', 1000)],
  Paroles: [texte('accords', 50000), texte('tonalite', 20), nombre('tempo'), nombre('capo'), texte('partition_url', 1000)],
};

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
  const k = collectionKaraoke();
  const rk = await fetch(`${url}/api/collections/${k.name}`, { headers });
  if (rk.ok) log(`  = ${k.name} existe déjà`);
  else if (rk.status !== 404) throw new Error(`lecture de ${k.name} impossible (HTTP ${rk.status})`);
  else {
    log(`  - ${k.name} : nouvelle collection`);
    if (appliquer) {
      const p = await fetch(`${url}/api/collections`, { method: 'POST', headers, body: JSON.stringify(k) });
      if (!p.ok) throw new Error(`${k.name} : création refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(k.name);
  }
  // Nouveaux choix des listes du site : icônes Google Play / App Store, téléphones du haut de la page Application.
  for (const [nomCol, nomChamp, valeurs] of [['SiteBloc', 'icone', ['playstore', 'appstore']], ['SiteCapture', 'rangee', ['heros']]]) {
    const rs = await fetch(`${url}/api/collections/${nomCol}`, { headers });
    if (!rs.ok) continue;
    const col = await rs.json();
    const champ = (col.fields || []).find((f) => f.name === nomChamp);
    const manque = champ && champ.type === 'select' ? valeurs.filter((v) => !(champ.values || []).includes(v)) : [];
    if (!manque.length) { log(`  = ${nomCol}.${nomChamp} : déjà à jour`); continue; }
    log(`  - ${nomCol}.${nomChamp} : nouveaux choix ${manque.join(', ')}`);
    if (appliquer) {
      const fields = col.fields.map((f) => (f.name === nomChamp ? { ...f, values: [...f.values, ...manque] } : f));
      const p = await fetch(`${url}/api/collections/${nomCol}`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
      if (!p.ok) throw new Error(`${nomCol} : modification refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
    }
    faits.push(`${nomCol}.${nomChamp}`);
  }
  // Couleurs libres du surlignage (« #3fa7ff ») : highlight_color doit être un texte, pas une liste de choix.
  const ba = await fetch(`${url}/api/collections/BibleAnnotation`, { headers });
  if (ba.ok) {
    const champ = ((await ba.json()).fields || []).find((f) => f.name === 'highlight_color');
    if (champ && champ.type !== 'text') log(`  ! BibleAnnotation.highlight_color est de type ${champ.type} : les couleurs libres seront refusées.`);
    else if (champ && champ.max && champ.max < 7) log(`  ! BibleAnnotation.highlight_color limité à ${champ.max} caractères : il en faut 7.`);
    else log('  = BibleAnnotation.highlight_color accepte les couleurs libres');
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
  else console.log(appliquer ? 'MIGRATION_1_4_15_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exitCode = 1; });
}
