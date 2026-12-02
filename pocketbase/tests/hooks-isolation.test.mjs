// PocketBase exécute chaque handler de hook à part : une fonction déclarée en haut d'un fichier .pb.js n'existe pas
// dans les handlers (bug 1.4.8 « Failed to create record. »). Elle peut seulement être passée telle quelle à
// onRecord…(f, …) / routerAdd / cronAdd. Ce test refuse tout autre appel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const DOSSIER = new URL('../pb_hooks/', import.meta.url).pathname;

test('hooks : aucun handler n\'appelle une fonction déclarée en haut du fichier', () => {
  const fautes = [];
  for (const f of fs.readdirSync(DOSSIER).filter((x) => x.endsWith('.pb.js'))) {
    const src = fs.readFileSync(path.join(DOSSIER, f), 'utf8');
    for (const [, nom] of src.matchAll(/^function\s+(\w+)\s*\(/gm)) {
      const reste = src
        .replace(new RegExp(`^function\\s+${nom}\\s*\\(`, 'gm'), '')
        .replace(new RegExp(`\\b(on\\w+|routerAdd|cronAdd)\\(\\s*${nom}\\s*[,)]`, 'g'), '');
      if (new RegExp(`\\b${nom}\\b`).test(reste)) fautes.push(`${f} : ${nom}`);
    }
  }
  assert.deepEqual(fautes, []);
});
