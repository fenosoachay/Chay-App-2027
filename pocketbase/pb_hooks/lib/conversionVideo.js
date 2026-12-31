// Conversion des vidéos des messages (décembre 2026) : règles pures (testées par node --test), utilisées par
// conversion_video.pb.js. Comme Messenger : une vidéo envoyée est convertie sur le serveur en MP4 H.264
// 8 bits (SDR, 1280 px au plus) pour se lire sur tous les téléphones. Cas visé : vidéo HDR d'iPhone
// (HEVC 10 bits HLG) qu'un téléphone Android ne sait pas décoder (« NO_EXCEEDS_CAPABILITIES »).

const TRANSFERTS_HDR = ['arib-std-b67', 'smpte2084']; // HLG, PQ (HDR10 / Dolby Vision)
const PIX_OK = ['yuv420p', 'yuvj420p'];
const AUDIO_OK = ['aac', 'mp3'];
const COTE_MAX = 1920; // au-delà : convertie (réduite à 1280)
const JOURS_MAX = 7; // seules les vidéos des 7 derniers jours sont converties

/** Premier flux vidéo / audio d'un résultat ffprobe (-show_streams -of json). */
const flux = (probe, type) => ((probe && probe.streams) || []).find((s) => s && s.codec_type === type) || null;

/**
 * Faut-il convertir ? { convertir, hdr, raison }.
 * Déjà lisible partout : H.264 8 bits 4:2:0, SDR, 1920 px au plus, son AAC/MP3 (ou sans son).
 */
// 1.4.36 : `debitMax` (bits/s, multimédia) : une vidéo plus lourde (ex. 28 Mb/s) est convertie aussi, pour qu'elle
// démarre vite en 4G (débit limité à DEBIT_LECTURE).
const DEBIT_LECTURE = 3500000;
function analyse(probe, { debitMax = 0 } = {}) {
  const v = flux(probe, 'video');
  if (!v) return { convertir: false, hdr: false, raison: 'pas_de_video' };
  const hdr = TRANSFERTS_HDR.indexOf(String(v.color_transfer || '')) >= 0;
  const a = flux(probe, 'audio');
  const w = Number(v.width) || 0;
  const h = Number(v.height) || 0;
  const raisons = [];
  if (v.codec_name !== 'h264') raisons.push(`codec_${v.codec_name || 'inconnu'}`);
  if (PIX_OK.indexOf(String(v.pix_fmt || '')) < 0) raisons.push(`pixels_${v.pix_fmt || 'inconnu'}`);
  if (hdr) raisons.push('hdr');
  if (Math.max(w, h) > COTE_MAX) raisons.push('trop_grande');
  if (/high 10|4:2:2|4:4:4/i.test(String(v.profile || ''))) raisons.push('profil');
  // 1.4.33 : H.264 de niveau > 4.2 (ex. 1440p niveau 5.0) : refusé par le décodeur de beaucoup de téléphones.
  if (v.codec_name === 'h264' && Number(v.level) > 42) raisons.push('niveau');
  if (a && AUDIO_OK.indexOf(String(a.codec_name || '')) < 0) raisons.push(`son_${a.codec_name || 'inconnu'}`);
  const debit = Number((probe && probe.format && probe.format.bit_rate) || v.bit_rate || 0);
  if (debitMax > 0 && debit > debitMax) raisons.push('trop_lourde');
  return { convertir: raisons.length > 0, hdr, raison: raisons.join(',') || 'deja_lisible' };
}

/**
 * Arguments ffmpeg : MP4 H.264 8 bits, `cote` px au plus sur le grand côté (1280 pour les messages ; 1920 pour
 * les films du multimédia, 1.4.33), son AAC stéréo, lecture rapide.
 */
function argsFfmpeg(entree, sortie, hdr, cote = 1280, crf = 24, debitMaxLecture = 0) {
  const echelle = `scale='if(gte(iw,ih),min(${cote},iw),-2)':'if(gte(iw,ih),-2,min(${cote},ih))'`;
  // HDR -> SDR : linéarisation, couleurs BT.709, tonemap (sinon couleurs délavées ou trop sombres).
  const vf = hdr
    ? `zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,${echelle}`
    : `${echelle},format=yuv420p`;
  return [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-i', entree,
    '-map', '0:v:0', '-map', '0:a:0?',
    '-vf', vf,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-profile:v', 'high', '-level:v', '4.1',
    // 1.4.36 : plafond de débit (multimédia) : lecture fluide en 4G.
    ...(debitMaxLecture > 0 ? ['-maxrate', String(debitMaxLecture), '-bufsize', String(debitMaxLecture * 2)] : []),
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2',
    '-movflags', '+faststart', '-max_muxing_queue_size', '1024',
    sortie,
  ];
}

/** Arguments ffprobe (JSON des flux). */
const argsProbe = (entree) => ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', entree]; // 1.4.36 : + débit

/** Nom affiché après conversion : même nom, extension .mp4. */
function nomMp4(nom) {
  const base = String(nom || 'video').replace(/\.[a-z0-9]{1,5}$/i, '') || 'video';
  return `${base}.mp4`.slice(0, 200);
}

/** Pièce jointe à convertir ? (vidéo avec adresse, jamais traitée). */
const aTraiter = (pj) => Boolean(pj && pj.genre === 'video' && pj.url && !pj.conversion);

/** Pièce jointe après conversion réussie (l'adresse d'origine est gardée). */
function apresConversion(pj, url) {
  return Object.assign({}, pj, {
    url,
    url_originale: pj.url,
    nom: nomMp4(pj.nom),
    mime: 'video/mp4',
    conversion: 'ok',
  });
}

/** Pièce jointe marquée (en_cours, inutile, echec) sans changer la vidéo. */
const marquee = (pj, etat) => Object.assign({}, pj, { conversion: etat });

module.exports = { TRANSFERTS_HDR, COTE_MAX, JOURS_MAX, DEBIT_LECTURE, analyse, argsFfmpeg, argsProbe, nomMp4, aTraiter, apresConversion, marquee };
