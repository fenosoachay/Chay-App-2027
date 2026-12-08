#!/usr/bin/env node
// Migration 1.4.15 (idempotente) : nouveaux champs, ajoutés seulement s'ils manquent.
//   GalleryImage.description  texte affiché en haut de la photo (Galerie) ;
//   Paroles.accords           paroles avec accords « [Do]Ta grâce me [Sol]suffit » (notes pour les musiciens) ;
//   Paroles.tonalite / tempo / capo / partition_url  repères des musiciens et partition jointe (PDF ou image) ;
//   Paroles.synchro           temps (secondes, JSON) de chaque ligne pour le karaoké.
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-15.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-15.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const texte = (name, max) => ({ name, type: 'text', required: false, presentable: false, hidden: false, system: false, min: 0, max, pattern: '' });
const nombre = (name) => ({ name, type: 'number', required: false, hidden: false, system: false });

export const CHAMPS = {
  GalleryImage: [texte('description', 1000)],
  Paroles: [texte('accords', 50000), texte('tonalite', 20), nombre('tempo'), nombre('capo'), texte('partition_url', 1000), texte('synchro', 20000)],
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
