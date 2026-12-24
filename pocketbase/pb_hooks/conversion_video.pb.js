/// <reference path="../pb_data/types.d.ts" />
// Conversion des vidéos des messages (décembre 2026, 1.4.6) : comme Messenger, chaque vidéo envoyée dans une
// conversation est convertie sur le serveur en MP4 H.264 8 bits (1280 px au plus) pour se lire sur TOUS les
// téléphones (ex. vidéo HDR d'iPhone, HEVC 10 bits, illisible sur beaucoup d'Android).
//  - tâche conversion_video chaque minute, une vidéo à la fois (verrou), vidéos des 7 derniers jours ;
//  - vidéo déjà lisible partout (H.264 8 bits SDR) : marquée « inutile », rien n'est refait ;
//  - sinon ffmpeg (HDR -> SDR si besoin), envoi du MP4 dans R2 (URL présignée + curl), puis le message est mis à
//    jour : piece_jointe.url = MP4 converti, url_originale = fichier d'origine (gardé). L'appli reçoit la mise à
//    jour en temps réel et relit la vidéo ;
//  - échec : « echec » (la bulle propose alors « Ouvrir avec une autre application » et « Télécharger »).
// Prérequis serveur : ffmpeg et curl (sudo apt-get install -y ffmpeg). Sans ffmpeg, la tâche ne fait rien.
// Journal : [conversionVideo] …

cronAdd('conversion_video', '* * * * *', () => {
  const cv = require(`${__hooks}/lib/conversionVideo.js`);
  const lib = require(`${__hooks}/lib/televersement.js`);
  const sigv4 = require(`${__hooks}/lib/sigv4.js`);
  const log = $app.logger();
  const sortieTexte = (cmd) => toString(cmd.output());
  const executer = (nom, args) => sortieTexte($os.cmd(nom, ...args));
  const lirePj = (r) => { try { return JSON.parse(r.getString('piece_jointe') || 'null'); } catch (_) { return null; } };
  const enregistrer = (r, pj) => { r.set('piece_jointe', pj); $app.save(r); };
  const pbDate = (ms) => new Date(Date.now() - ms).toISOString().replace('T', ' ');

  // Vidéo restée « en_cours » plus d'une heure (serveur redémarré pendant la conversion) : échec.
  try {
    const bloquees = $app.findRecordsByFilter('Message', "piece_jointe ~ '\"conversion\":\"en_cours\"' && updated < {:t}", 'updated', 20, 0, { t: pbDate(3600 * 1000) });
    for (const r of bloquees) { const pj = lirePj(r); if (pj) enregistrer(r, cv.marquee(pj, 'echec')); }
  } catch (_) { /* aucune */ }

  let candidates = [];
  try {
    candidates = $app.findRecordsByFilter('Message', "piece_jointe ~ '\"genre\":\"video\"' && piece_jointe !~ '\"conversion\"' && created >= {:d}", 'created', 5, 0, { d: pbDate(cv.JOURS_MAX * 24 * 3600 * 1000) });
  } catch (_) { return; }
  const r = candidates.find((m) => cv.aTraiter(lirePj(m)));
  if (!r) return;

  try { executer('ffmpeg', ['-hide_banner', '-version']); } catch (_) { return; } // ffmpeg absent : rien à faire
  const cfg = lib.r2Config();
  if (!cfg) { log.warn('[conversionVideo] R2 non configuré'); return; }

  const dossier = `${$app.dataDir()}/.conversions`;
  const verrou = `${dossier}/verrou`;
  try { $os.mkdirAll(dossier, 0o755); } catch (_) { /* existe */ }
  try {
    const st = $os.stat(verrou);
    if (Date.now() - st.modTime().unixMilli() < 40 * 60 * 1000) return; // une conversion tourne déjà
    $os.removeAll(verrou); // verrou abandonné
  } catch (_) { /* pas de verrou */ }
  try { $os.mkdir(verrou, 0o755); } catch (_) { return; } // pris par une autre tâche à l'instant

  const sortie = `${dossier}/${r.id}.mp4`;
  let pj = lirePj(r);
  try {
    enregistrer(r, cv.marquee(pj, 'en_cours'));
    const probe = JSON.parse(executer('timeout', ['120', 'ffprobe', ...cv.argsProbe(pj.url)]));
    const a = cv.analyse(probe);
    if (!a.convertir) {
      enregistrer(r, cv.marquee(pj, 'inutile'));
      log.info('[conversionVideo] deja lisible', 'message', r.id, 'raison', a.raison);
      return;
    }
    try {
      executer('timeout', ['1800', 'ffmpeg', ...cv.argsFfmpeg(pj.url, sortie, a.hdr)]);
    } catch (err) {
      if (!a.hdr) throw err;
      // Filtre HDR indisponible : conversion simple (couleurs un peu ternes, mais lisible partout).
      log.warn('[conversionVideo] tonemap impossible, conversion simple', 'message', r.id);
      executer('timeout', ['1800', 'ffmpeg', ...cv.argsFfmpeg(pj.url, sortie, false)]);
    }
    const cle = `${cfg.prefix}/messages-convertis/${r.id}-${$security.randomString(10)}.mp4`;
    const urlEnvoi = sigv4.presign({
      method: 'PUT', protocol: cfg.protocol, host: cfg.host, path: `/${cfg.bucket}/${cle}`, expires: 1800,
      headers: cfg.acl ? { 'x-amz-acl': cfg.acl } : {}, // OVHcloud : vidéo convertie lisible publiquement (R2_ACL)
      accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: 's3',
    });
    executer('curl', ['-sS', '--fail', '--max-time', '1800', '-X', 'PUT', '-T', sortie, '-H', 'Content-Type: video/mp4',
      ...(cfg.acl ? ['-H', `x-amz-acl: ${cfg.acl}`] : []), urlEnvoi]);
    const frais = $app.findRecordById('Message', r.id); // le message a pu changer (réaction, lu…)
    enregistrer(frais, cv.apresConversion(lirePj(frais) || pj, lib.objectUrl(cfg, cle)));
    log.info('[conversionVideo] convertie', 'message', r.id, 'raison', a.raison);
  } catch (err) {
    log.error('[conversionVideo] echec', 'message', r.id, 'erreur', String(err).slice(0, 300));
    try { const frais = $app.findRecordById('Message', r.id); enregistrer(frais, cv.marquee(lirePj(frais) || pj, 'echec')); } catch (_) { /* supprimé */ }
  } finally {
    try { $os.remove(sortie); } catch (_) { /* absent */ }
    try { $os.removeAll(verrou); } catch (_) { /* absent */ }
  }
});
