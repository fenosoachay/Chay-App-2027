#!/usr/bin/env node
// 1.4.18 (une seule fois, idempotent) : vocabulaire de l'Alliance dans les données de l'app (public/data).
//   - Bibles (data/bibles/*.json) : clé de structure renommée (src/lib/alliance.js), noms des deux parties
//     dans la langue de la Bible ; le texte des versets n'est jamais touché (vérifié livre par livre).
//   - Darby Strong (titre entre Malachie et Matthieu), dictionnaire Westphal (fr), lexique Strong (en) : expressions.
// Le format du fichier (une ligne ou indenté) est gardé : simples remplacements de texte, puis vérification.
// Usage : node scripts/renommer-alliance.mjs   -> ALLIANCE_OK (n fichiers modifiés)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { versAlliance, CLE_AVANT, CLE_APRES } from '../src/lib/alliance.js';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
const LANGUE = { fr: 'fr', en: 'en', es: 'es', mg: 'mg' };

function bible(fichier) {
  const avant = fs.readFileSync(fichier, 'utf8');
  const d0 = JSON.parse(avant);
  if (d0[CLE_APRES] && !d0[CLE_AVANT]) return false; // déjà fait
  if (!d0[CLE_AVANT]?.OT || !d0[CLE_AVANT]?.NT) throw new Error(`${path.basename(fichier)} : structure inattendue`);
  const cle = `"${CLE_AVANT}":`;
  const pos = avant.indexOf(cle);
  let apres = `${avant.slice(0, pos)}"${CLE_APRES}":${avant.slice(pos + cle.length)}`;
  const langue = LANGUE[d0.language] || 'fr';
  for (const part of ['OT', 'NT']) {
    const nom = d0[CLE_AVANT][part].name;
    const nouveau = versAlliance(nom, langue);
    if (nom !== nouveau) apres = apres.replace(`"name":${avant.includes('"name": ') ? ' ' : ''}${JSON.stringify(nom)}`, `"name":${avant.includes('"name": ') ? ' ' : ''}${JSON.stringify(nouveau)}`);
  }
  const d1 = JSON.parse(apres);
  for (const part of ['OT', 'NT']) {
    if (JSON.stringify(d1[CLE_APRES][part].books) !== JSON.stringify(d0[CLE_AVANT][part].books)) throw new Error(`${path.basename(fichier)} : versets modifiés, arrêt`);
  }
  if (d1[CLE_AVANT]) throw new Error(`${path.basename(fichier)} : ancienne clé encore présente`);
  fs.writeFileSync(fichier, apres);
  return true;
}

function expressions(fichier, langue) {
  if (!fs.existsSync(fichier)) return false;
  const avant = fs.readFileSync(fichier, 'utf8');
  const apres = versAlliance(avant, langue);
  if (apres === avant) return false;
  JSON.parse(apres); // toujours du JSON valide
  fs.writeFileSync(fichier, apres);
  return true;
}

let n = 0;
const dossierBibles = path.join(DATA, 'bibles');
for (const f of fs.readdirSync(dossierBibles).filter((x) => x.endsWith('.json'))) {
  if (bible(path.join(dossierBibles, f))) { n++; console.log(`  - ${f}`); }
}
for (const [f, langue] of [['strong/darby_strong.json', 'fr'], ['dictionaries/westphal_clean.json', 'fr'], ['strong/lexique.json', 'en']]) {
  if (expressions(path.join(DATA, f), langue)) { n++; console.log(`  - ${f}`); }
}
console.log(`ALLIANCE_OK (${n} fichier${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''})`);
