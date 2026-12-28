// 1.4.33 — Conversion des vidéos du multimédia (Video, VideoEnfant) : règles pures (testées par node --test),
// utilisées par conversion_multimedia.pb.js. Une vidéo envoyée depuis l'admin qui ne se lit pas sur tous les
// téléphones (1440p, 4K, HEVC, VP9, AV1, HDR, H.264 de niveau trop haut…) est convertie en MP4 H.264 8 bits 1080p,
// en arrière-plan (un film de 2 h prend plus d'une heure), puis son adresse est remplacée (Video + PlaylistTrack).
// Les règles « faut-il convertir ? » sont celles des messages (conversionVideo.js › analyse).

const JOURS_MAX = 3; // vidéos ajoutées ou modifiées ces 3 derniers jours
const DUREE_MAX_H = 8; // conversion plus longue : abandonnée (échec)
const ESSAIS_MAX = 2; // relances si le serveur a redémarré pendant la conversion

/** Adresse de vidéo que l'on sait lire (http/https, pas YouTube). */
function adresseVideo(url) {
  const u = String(url || '');
  return /^https?:\/\//i.test(u) && !/youtube\.com|youtu\.be/i.test(u);
}

/** À examiner ? (jamais vue, ou adresse changée depuis le dernier passage). */
function aExaminer(url, etat) {
  if (!adresseVideo(url)) return false;
  return !etat || etat.url !== url;
}

/** Chaîne protégée pour sh (entre apostrophes). */
const sh = (v) => `'${String(v).replace(/'/g, `'\\''`)}'`;

/**
 * Script sh lancé en arrière-plan : conversion (priorité basse), envoi chez OVH (URL présignée), puis « fin »
 * = ok | echec. `pid` = numéro du processus (pour savoir s'il tourne encore après un redémarrage).
 */
function script({ dossier, argsFfmpeg, urlEnvoi, acl }) {
  const sortie = `${dossier}/sortie.mp4`;
  const entetes = ['-H', 'Content-Type: video/mp4'].concat(acl ? ['-H', `x-amz-acl: ${acl}`] : []);
  return [
    '#!/bin/sh',
    `cd ${sh(dossier)} || exit 1`,
    'echo $$ > pid',
    'rm -f fin',
    `if nice -n 19 timeout ${DUREE_MAX_H * 3600} ffmpeg ${argsFfmpeg.map(sh).join(' ')} > journal 2>&1 \\`,
    `  && curl -sS --fail --max-time 7200 -X PUT -T ${sh(sortie)} ${entetes.map(sh).join(' ')} ${sh(urlEnvoi)} >> journal 2>&1; then`,
    '  echo ok > fin',
    'else',
    '  echo echec > fin',
    'fi',
    `rm -f ${sh(sortie)}`,
    '',
  ].join('\n');
}

/** Que faire d'une conversion en cours ? 'attendre' | 'terminer_ok' | 'terminer_echec' | 'relancer'. */
function suiteEnCours({ fin, enVie, debutMs, maintenantMs, essais }) {
  if (fin === 'ok') return 'terminer_ok';
  if (fin === 'echec') return 'terminer_echec';
  if (maintenantMs - debutMs > DUREE_MAX_H * 3600 * 1000) return 'terminer_echec';
  if (enVie) return 'attendre';
  return (essais || 1) < ESSAIS_MAX ? 'relancer' : 'terminer_echec';
}

module.exports = { JOURS_MAX, DUREE_MAX_H, ESSAIS_MAX, adresseVideo, aExaminer, script, suiteEnCours, sh };
