#!/usr/bin/env node
// Migration 1.4.22 (idempotente) — messagerie et appels (lots 1 à 5) :
//   Appel.invites       [{ id, par, at }] : membres invités pendant un appel de groupe (lot 2)
//   Appel.masque_pour   [ids] : « supprimer de mon historique » des appels (lot 2)
//   Message.evenement   journal des groupes (créé, ajouté, retiré, quitté, renommé…), écrit par le serveur (lot 3)
//   Message.transfere   message transféré depuis une autre conversation (lot 4)
//   Conversation.masques   { uid: date } : « supprimer pour moi » (lot 3)
//   Conversation.supprime  { par, at } : groupe supprimé pour tous (lot 3)
//   users.bloques       (caché) personnes bloquées dans la messagerie (lot 5)
//   users.signature_courriel (caché) : signature personnelle des réponses e-mail
//   Conversation.courriel / Message.courriel : chay@chay.fr reliée à l'app (e-mails reçus et réponses envoyées)
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de la migration) :
//   node pocketbase/scripts/migrer-1-4-22.mjs              -> simulation
//   node pocketbase/scripts/migrer-1-4-22.mjs --appliquer  -> applique
import { pathToFileURL } from 'node:url';

const json = (name) => ({ name, type: 'json', required: false, hidden: false, system: false, maxSize: 0 });

/** Champs à ajouter par collection (les collections et champs existants ne sont jamais modifiés). */
export const AJOUTS = {
  Appel: [json('invites'), json('masque_pour')],
  Message: [json('evenement'), { name: 'transfere', type: 'bool', required: false, hidden: false, system: false }, json('courriel')],
  Conversation: [json('masques'), json('supprime'), json('courriel')],
  users: [{ name: 'bloques', type: 'json', required: false, hidden: true, system: false, maxSize: 0 },
    { name: 'signature_courriel', type: 'text', required: false, hidden: true, system: false, min: 0, max: 500, pattern: '' }],
};

/** Champs complétés, ou null si rien ne manque. */
export function completer(fields, ajouts) {
  const manque = ajouts.filter((a) => !(fields || []).some((f) => f.name === a.name));
  return manque.length ? [...fields, ...manque] : null;
}

export async function migrer(url, headers, { appliquer = false, log = () => {} } = {}) {
  const faits = [];
  for (const [nom, ajouts] of Object.entries(AJOUTS)) {
    const r = await fetch(`${url}/api/collections/${nom}`, { headers });
    if (!r.ok) throw new Error(`lecture de ${nom} impossible (HTTP ${r.status})`);
    const col = await r.json();
    const fields = completer(col.fields, ajouts);
    if (!fields) { log(`  = ${nom} : déjà à jour`); continue; }
    const noms = ajouts.filter((a) => !col.fields.some((f) => f.name === a.name)).map((a) => a.name);
    log(`  - ${nom} : + ${noms.join(', ')}`);
    faits.push(...noms.map((n) => `${nom}.${n}`));
    if (appliquer) {
      const w = await fetch(`${url}/api/collections/${nom}`, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
      if (!w.ok) throw new Error(`${nom} : modification refusée (HTTP ${w.status}) ${(await w.text()).slice(0, 300)}`);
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
  else console.log(appliquer ? 'MIGRATION_1_4_22_APPLIQUEE' : 'Simulation : relancer avec --appliquer pour écrire.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => { console.error(`ERREUR : ${err.message}`); process.exit(1); });
}
