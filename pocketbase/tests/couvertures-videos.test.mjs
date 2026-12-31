// 1.4.36 : couvertures des vidéos sans photo (pb_hooks/lib/couverturesVideos.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chargerLib } from './charger-cjs.mjs';

const c = chargerLib('couverturesVideos.js');

test('à traiter : http(s), pas encore réussie, 3 essais au plus ; vidéo changée = on recommence', () => {
  assert.equal(c.aTraiter('https://x/v.mp4', null), true);
  assert.equal(c.aTraiter('youtube:abc', null), false);
  assert.equal(c.aTraiter('https://x/v.mp4', { url: 'https://x/v.mp4', etat: 'ok' }), false);
  assert.equal(c.aTraiter('https://x/v.mp4', { url: 'https://x/v.mp4', etat: 'echec', essais: 2 }), true);
  assert.equal(c.aTraiter('https://x/v.mp4', { url: 'https://x/v.mp4', etat: 'echec', essais: 3 }), false);
  assert.equal(c.aTraiter('https://x/w.mp4', { url: 'https://x/v.mp4', etat: 'ok' }), true);
});

test('script : guillemets protégés (adresse avec apostrophe), image puis envoi', () => {
  const s = c.script({ dossier: '/tmp/d', url: "https://x/l'ami.mp4", urlEnvoi: 'https://s3/put?a=1&b=2', acl: 'public-read' });
  assert.match(s, /-ss 4 -i 'https:\/\/x\/l'\\''ami\.mp4'/);
  assert.match(s, /-ss 0 -i/);
  assert.match(s, /'x-amz-acl: public-read'/);
  assert.match(s, /'https:\/\/s3\/put\?a=1&b=2'/);
});

test('script réel : image prise dans une vidéo de 2 s (repli à 0 s) — si ffmpeg est installé', { skip: !(() => { try { execFileSync('ffmpeg', ['-version']); return true; } catch { return false; } })() }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'couv-'));
  const v = path.join(d, 'v.mp4');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=25', '-t', '2', '-pix_fmt', 'yuv420p', v]);
  const txt = c.script({ dossier: d, url: `file://${v}`, urlEnvoi: 'http://127.0.0.1:9/x', acl: '' }).replace("-i 'file://", "-i '");
  fs.writeFileSync(path.join(d, 's.sh'), txt);
  let out = '';
  try { out = execFileSync('sh', [path.join(d, 's.sh')]).toString(); } catch (e) { out = String(e.stdout || ''); }
  assert.ok(fs.statSync(path.join(d, 'couverture.jpg')).size > 1000, 'image créée');
  assert.match(out, /envoi/); // pas de stockage ici : l'envoi échoue, mais l'image existe
  fs.rmSync(d, { recursive: true, force: true });
});
