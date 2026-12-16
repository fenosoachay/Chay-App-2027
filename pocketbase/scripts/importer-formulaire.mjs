#!/usr/bin/env node
// 1.4.22 — Import des messages du formulaire du site reçus depuis le 14/12/2026 à 00h00 (heure de Paris) dans les
// conversations e-mail de l'app (route /api/chay/courriel/importer-formulaire, superuser). Relançable sans doublon.
// Usage (tunnel SSH ouvert, SUPERUSER, MFA désactivée le temps de l'import) :
//   node pocketbase/scripts/importer-formulaire.mjs              -> simulation (comptage)
//   node pocketbase/scripts/importer-formulaire.mjs --appliquer  -> import
const URL_PB = (process.env.PB_URL || '').replace(/\/+$/, '');
const { PB_EMAIL: email, PB_PASSWORD: password } = process.env;
const appliquer = process.argv.includes('--appliquer');
if (!URL_PB || !email || !password) { console.error('PB_URL, PB_EMAIL et PB_PASSWORD (superuser) sont requis.'); process.exit(1); }
const auth = await fetch(`${URL_PB}/api/collections/_superusers/auth-with-password`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identity: email, password }),
});
const a = await auth.json().catch(() => ({}));
if (!auth.ok || !a.token) { console.error(a.mfaId ? 'MFA activée : désactivez-la le temps de l’import.' : `Connexion refusée (HTTP ${auth.status}).`); process.exit(1); }
const r = await fetch(`${URL_PB}/api/chay/courriel/importer-formulaire`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: a.token },
  body: JSON.stringify({ appliquer, depuis: new Date('2026-12-14T00:00:00+01:00').toISOString().replace('T', ' ') }),
});
const b = await r.json().catch(() => ({}));
if (!r.ok) { console.error(`Import refusé (HTTP ${r.status}) : ${b.message || ''}`); process.exit(1); }
console.log(`Messages du formulaire reçus depuis le 14/12 : ${b.total} ; ${appliquer ? 'importés' : 'à importer'} : ${b.importes} ; déjà présents : ${b.deja}${b.refuses ? ` ; refusés : ${b.refuses}` : ''}`);
console.log(appliquer ? 'IMPORT_FORMULAIRE_FAIT' : 'Simulation : relancer avec --appliquer pour importer.');
