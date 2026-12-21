#!/usr/bin/env node
// 1.4.17 : après chaque « cap copy / cap sync » (crochet capacitor:copy:after de package.json), retire de l'app
// Android ou iPhone les fichiers lus seulement avec Internet ; le site (dist/) les garde : l'app les charge depuis
// membres.chay.fr. 1.4.31 : toutes les Bibles restent DANS l'app (Darby, Martin, Ostervald, Perret-Gentil se
// chargeaient trop lentement par Internet) ; seules les données Strong restent en ligne.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EN_LIGNE = ['data/strong'];

export function dossierApp(racine, plateforme) {
  if (plateforme === 'android') return path.join(racine, 'android', 'app', 'src', 'main', 'assets', 'public');
  if (plateforme === 'ios') return path.join(racine, 'ios', 'App', 'App', 'public');
  return null;
}

export function alleger(dossier) {
  const retires = [];
  for (const rel of EN_LIGNE) {
    const p = path.join(dossier, ...rel.split('/'));
    if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); retires.push(rel); }
  }
  return retires;
}

const ici = fileURLToPath(import.meta.url).toLowerCase();
if (process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === ici) {
  const plateforme = process.env.CAPACITOR_PLATFORM_NAME || process.argv[2] || '';
  const dossier = dossierApp(process.env.CAPACITOR_ROOT_DIR || process.cwd(), plateforme);
  if (!dossier) { console.log(`alleger-app : plateforme « ${plateforme} » ignorée`); process.exit(0); }
  const r = alleger(dossier);
  console.log(`alleger-app (${plateforme}) : ${r.length ? `retiré ${r.join(', ')}` : 'rien à retirer'}`);
}
