// 1.4.33 : conversion des vidéos du multimédia (pb_hooks/lib/conversionMultimedia.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chargerLib } from './charger-cjs.mjs';

const cm = chargerLib('conversionMultimedia.js');
const cv = chargerLib('conversionVideo.js');

test('adresses : vidéo http(s) examinée une fois, puis seulement si son adresse change', () => {
  assert.equal(cm.aExaminer('https://x/v.mp4', null), true);
  assert.equal(cm.aExaminer('https://x/v.mp4', { url: 'https://x/v.mp4', etat: 'inutile' }), false);
  assert.equal(cm.aExaminer('https://x/w.mp4', { url: 'https://x/v.mp4', etat: 'ok' }), true);
  assert.equal(cm.aExaminer('https://www.youtube.com/watch?v=a', null), false);
  assert.equal(cm.aExaminer('', null), false);
});

test("1440p H.264 niveau 5.0 (« Lecture impossible ») : convertie ; 1080p niveau 4.0 : rien à refaire", () => {
  const p = (w, h, level) => ({ streams: [{ codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: w, height: h, level }] });
  assert.equal(cv.analyse(p(2560, 1440, 50)).convertir, true);
  assert.equal(cv.analyse(p(1920, 1080, 51)).raison, 'niveau');
  assert.equal(cv.analyse(p(1920, 1080, 40)).convertir, false);
});

test('ffmpeg pour les films : 1920 px, qualité 22 ; messages inchangés (1280, 24)', () => {
  const films = cv.argsFfmpeg('in', 'out', false, 1920, 22).join(' ');
  assert.match(films, /min\(1920,iw\)/);
  assert.match(films, /-crf 22/);
  const messages = cv.argsFfmpeg('in', 'out', false).join(' ');
  assert.match(messages, /min\(1280,iw\)/);
  assert.match(messages, /-crf 24/);
});

test('suite d’une conversion en cours', () => {
  const base = { debutMs: 0, maintenantMs: 60_000, essais: 1 };
  assert.equal(cm.suiteEnCours({ ...base, fin: 'ok', enVie: false }), 'terminer_ok');
  assert.equal(cm.suiteEnCours({ ...base, fin: 'echec', enVie: false }), 'terminer_echec');
  assert.equal(cm.suiteEnCours({ ...base, fin: '', enVie: true }), 'attendre');
  assert.equal(cm.suiteEnCours({ ...base, fin: '', enVie: false }), 'relancer'); // serveur redémarré
  assert.equal(cm.suiteEnCours({ ...base, fin: '', enVie: false, essais: 2 }), 'terminer_echec');
  assert.equal(cm.suiteEnCours({ ...base, fin: '', enVie: true, maintenantMs: 9 * 3600 * 1000 }), 'terminer_echec');
});

test('script sh : se lance, protège les adresses (& ? \'), écrit pid et fin', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'conv-'));
  const bin = mkdtempSync(join(tmpdir(), 'bin-'));
  // Faux ffmpeg / curl : notent leurs arguments ; ffmpeg crée la sortie.
  writeFileSync(join(bin, 'ffmpeg'), '#!/bin/sh\nfor a in "$@"; do echo "$a"; done > ffmpeg.args\neval "last=\\${$#}"\n: > "$last"\n', { mode: 0o755 });
  writeFileSync(join(bin, 'curl'), '#!/bin/sh\nfor a in "$@"; do echo "$a"; done > curl.args\n', { mode: 0o755 });
  const url = "https://h/b/k.mp4?X-Amz-Signature=ab&X-Amz-Date=1'2";
  const texte = cm.script({ dossier, argsFfmpeg: cv.argsFfmpeg("https://src/it's.mp4", join(dossier, 'sortie.mp4'), false, 1920, 22), urlEnvoi: url, acl: 'public-read' });
  writeFileSync(join(dossier, 'convertir.sh'), texte);
  execFileSync('sh', [join(dossier, 'convertir.sh')], { env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
  assert.equal(readFileSync(join(dossier, 'fin'), 'utf8').trim(), 'ok');
  assert.match(readFileSync(join(dossier, 'pid'), 'utf8'), /^\d+/);
  const curl = readFileSync(join(dossier, 'curl.args'), 'utf8').split('\n');
  assert.ok(curl.includes(url), 'adresse présignée passée intacte');
  assert.ok(curl.includes('x-amz-acl: public-read'));
  assert.ok(readFileSync(join(dossier, 'ffmpeg.args'), 'utf8').split('\n').includes("https://src/it's.mp4"));
  assert.equal(existsSync(join(dossier, 'sortie.mp4')), false, 'sortie supprimée après envoi');
});

test('1.4.36 : vidéo trop lourde (multimédia) convertie, avec débit plafonné ; messages inchangés', () => {
  const cv = chargerLib('conversionVideo.js');
  const lourde = { streams: [{ codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 1920, height: 1080, level: 40, profile: 'High' }], format: { bit_rate: '28400000' } };
  assert.equal(cv.analyse(lourde).convertir, false); // messages : pas de limite de débit
  const a = cv.analyse(lourde, { debitMax: 4000000 });
  assert.equal(a.convertir, true);
  assert.equal(a.raison, 'trop_lourde');
  assert.equal(cv.analyse({ ...lourde, format: { bit_rate: '2500000' } }, { debitMax: 4000000 }).convertir, false);
  const args = cv.argsFfmpeg('in', 'out', false, 1920, 22, cv.DEBIT_LECTURE);
  assert.deepEqual(args.slice(args.indexOf('-maxrate'), args.indexOf('-maxrate') + 4), ['-maxrate', '3500000', '-bufsize', '7000000']);
  assert.equal(cv.argsFfmpeg('in', 'out', false).includes('-maxrate'), false);
  assert.ok(cv.argsProbe('x').includes('-show_format'));
});
