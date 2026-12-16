#!/usr/bin/env node
// 1.4.27 — Importe les fiches d'entraînement de l'assistant biblique (fiches-assistant-1-4-27.mjs) en « Brouillon ».
// Idempotent : une fiche dont la question existe déjà n'est pas recréée (ni modifiée). Ensuite : Admin › Verset ›
// Assistant biblique › Fiches : relire, corriger si besoin, passer en « Publié ».
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de l'import) :
//   node pocketbase/scripts/importer-fiches-assistant.mjs              -> simulation
//   node pocketbase/scripts/importer-fiches-assistant.mjs --appliquer  -> importe
import { pathToFileURL } from 'node:url';
import { FICHES } from './fiches-assistant-1-4-27.mjs';

const cle = (q) => String(q || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function importer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const r = await fetch(`${url}/api/collections/AssistantNote/records?perPage=500&fields=id,question`, { headers });
  if (!r.ok) throw new Error(`lecture des fiches impossible (HTTP ${r.status})`);
  const existantes = new Set(((await r.json()).items || []).map((x) => cle(x.question)));
  const faites = [];
  for (const f of FICHES) {
    if (existantes.has(cle(f.question))) { log(`  = déjà présente : ${f.question}`); continue; }
    log(`  + ${f.question}`);
    faites.push(f.question);
    if (!appliquer) continue;
    const corps = { statut: 'brouillon', langue: 'fr', question: f.question, variantes: f.variantes, reponse: f.reponse, versets: f.versets };
    const p = await fetch(`${url}/api/collections/AssistantNote/records`, { method: 'POST', headers, body: JSON.stringify(corps) });
    if (!p.ok) throw new Error(`« ${f.question} » : création refusée (HTTP ${p.status}) ${(await p.text()).slice(0, 300)}`);
  }
  return faites;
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
    if (corps && corps.mfaId) throw new Error('la MFA du superuser est activée : désactivez-la le temps de l’import, puis réactivez-la.');
    throw new Error(`connexion superuser refusée (HTTP ${auth.status}) : e-mail ou mot de passe du SUPERUSER incorrect.`);
  }
  const h = { Authorization: (await auth.json()).token, 'Content-Type': 'application/json' };
  console.log(`Serveur : ${URL_PB} — ${FICHES.length} fiches proposées`);
  const faites = await importer(URL_PB, h, { appliquer, log: console.log });
  if (!faites.length) console.log('Déjà à jour : rien à importer.');
  else console.log(appliquer ? `FICHES_IMPORTEES_${faites.length}_EN_BROUILLON` : 'Simulation : relancer avec --appliquer pour importer.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(`ERREUR : ${err.message}`); process.exit(1); });
}
