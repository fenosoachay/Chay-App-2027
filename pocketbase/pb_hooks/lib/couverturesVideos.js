// 1.4.36 : vidéos du multimédia sans photo de couverture (Video, VideoEnfant) : le serveur prend une image de la
// vidéo (vers la 4e seconde, sinon la toute première) et l'enregistre comme couverture, sur la vidéo ET sur ses
// liens de playlist (les vignettes du Multimédia lisent ceux-ci). Une vidéo à la fois ; 3 essais au plus.
// Règles pures (testées : tests/couvertures-videos.test.mjs), utilisées par couvertures_videos.pb.js.

const ESSAIS_MAX = 3;
const sh = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

/** Faut-il (re)tenter cette vidéo ? Adresse http(s), pas encore réussie, moins de 3 échecs. */
function aTraiter(url, etat) {
  if (!/^https?:\/\//i.test(String(url || ''))) return false;
  if (!etat) return true;
  if (etat.url !== url) return true; // la vidéo a changé
  return etat.etat !== 'ok' && (etat.essais || 0) < ESSAIS_MAX;
}

/** Script : image à 4 s (sinon à 0 s, vidéo très courte), 720 px de large au plus, JPEG ; puis envoi au stockage. */
function script({ dossier, url, urlEnvoi, acl }) {
  const img = `${dossier}/couverture.jpg`;
  const ff = (debut) => `timeout 90 ffmpeg -hide_banner -loglevel error -y -ss ${debut} -i ${sh(url)} -frames:v 1 -vf ${sh("scale='min(720,iw)':-2")} -q:v 4 ${sh(img)}`;
  const entetes = ['-H', 'Content-Type: image/jpeg'].concat(acl ? ['-H', `x-amz-acl: ${acl}`] : []);
  return [
    '#!/bin/sh',
    `cd ${sh(dossier)} || exit 1`,
    `rm -f ${sh(img)}`,
    `( ${ff(4)} || true ) > journal 2>&1`,
    `[ -s ${sh(img)} ] || ${ff(0)} >> journal 2>&1`,
    `[ -s ${sh(img)} ] || { echo sans_image; exit 1; }`,
    `curl -sS --fail --max-time 120 -X PUT -T ${sh(img)} ${entetes.map(sh).join(' ')} ${sh(urlEnvoi)} >> journal 2>&1 || { echo envoi; exit 1; }`,
    'echo ok',
    '',
  ].join('\n');
}

module.exports = { ESSAIS_MAX, aTraiter, script, sh };
