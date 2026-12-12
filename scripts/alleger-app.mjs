#!/usr/bin/env node
// 1.4.17 : après chaque « cap copy / cap sync » (crochet capacitor:copy:after de package.json), retire de l'app
// Android ou iPhone les Bibles qui se lisent seulement avec Internet (Darby, Martin, Ostervald, Perret-Gentil) et
// les données Strong. Hors ligne, l'app garde Louis Segond et malgache (plus l'anglais et l'espagnol de
// l'assistant biblique). Le site (dist/) les garde : l'app les charge depuis membres.chay.fr.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const EN_LIGNE = ['data/bibles/darby1885_fr.json', 'data/bibles/martin1744_fr.json', 'data/bibles/ostervald_fr.json',
  'data/bibles/perret_gentil_fr.json', 'data/strong'];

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
