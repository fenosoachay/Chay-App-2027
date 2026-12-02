// Décembre 2026 (1.4.6) : conversion des vidéos des messages (pb_hooks/lib/conversionVideo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const cv = chargerLib('conversionVideo.js');
const probe = (v, a = { codec_type: 'audio', codec_name: 'aac' }) => ({ streams: [{ codec_type: 'video', ...v }, ...(a ? [a] : [])] });

test("vidéo HDR d'iPhone (HEVC 10 bits HLG) : convertie, avec passage HDR -> SDR", () => {
  const r = cv.analyse(probe({ codec_name: 'hevc', pix_fmt: 'yuv420p10le', color_transfer: 'arib-std-b67', width: 1080, height: 1920 }));
  assert.equal(r.convertir, true);
  assert.equal(r.hdr, true);
  assert.match(r.raison, /codec_hevc/);
  assert.match(r.raison, /hdr/);
});

test('vidéo Android ordinaire (H.264 8 bits, AAC) : rien à refaire', () => {
  const r = cv.analyse(probe({ codec_name: 'h264', pix_fmt: 'yuv420p', color_transfer: 'bt709', width: 720, height: 1280, profile: 'High' }));
  assert.deepEqual(r, { convertir: false, hdr: false, raison: 'deja_lisible' });
  assert.equal(cv.analyse(probe({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 720, height: 1280 }, null)).convertir, false);
});

test('4K, son Opus ou H.264 10 bits : convertis ; fichier sans vidéo : ignoré', () => {
  assert.equal(cv.analyse(probe({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 3840, height: 2160 })).raison, 'trop_grande');
  assert.match(cv.analyse(probe({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 720, height: 1280 }, { codec_type: 'audio', codec_name: 'opus' })).raison, /son_opus/);
  assert.match(cv.analyse(probe({ codec_name: 'h264', pix_fmt: 'yuv420p10le', profile: 'High 10', width: 720, height: 1280 })).raison, /profil/);
  assert.equal(cv.analyse({ streams: [{ codec_type: 'audio', codec_name: 'aac' }] }).convertir, false);
});

test('arguments ffmpeg : H.264 8 bits, 1280 px, son AAC, lecture rapide ; tonemap seulement en HDR', () => {
  const sdr = cv.argsFfmpeg('https://x/v.mov', '/tmp/s.mp4', false);
  const hdr = cv.argsFfmpeg('https://x/v.mov', '/tmp/s.mp4', true);
  for (const a of [sdr, hdr]) {
    assert.equal(a[a.indexOf('-c:v') + 1], 'libx264');
    assert.equal(a[a.indexOf('-c:a') + 1], 'aac');
    assert.ok(a.includes('+faststart'));
    assert.equal(a[a.length - 1], '/tmp/s.mp4');
    assert.match(a[a.indexOf('-vf') + 1], /min\(1280,iw\)/);
  }
  assert.match(hdr[hdr.indexOf('-vf') + 1], /tonemap/);
  assert.doesNotMatch(sdr[sdr.indexOf('-vf') + 1], /tonemap/);
});

test("pièce jointe : à traiter une seule fois ; après conversion, l'original est gardé", () => {
  const pj = { url: 'https://r2/v.mov', nom: 'IMG_0001.MOV', mime: 'video/quicktime', genre: 'video', duree: 58 };
  assert.equal(cv.aTraiter(pj), true);
  assert.equal(cv.aTraiter({ ...pj, genre: 'image' }), false);
  assert.equal(cv.aTraiter(cv.marquee(pj, 'en_cours')), false);
  const apres = cv.apresConversion(pj, 'https://r2/c.mp4');
  assert.deepEqual(apres, { ...pj, url: 'https://r2/c.mp4', url_originale: 'https://r2/v.mov', nom: 'IMG_0001.mp4', mime: 'video/mp4', conversion: 'ok' });
  assert.equal(cv.aTraiter(apres), false);
});
