/// <reference path="../pb_data/types.d.ts" />
// 1.4.33 (décembre 2026) — Conversion des vidéos du multimédia (Video, VideoEnfant) envoyées depuis l'admin.
// Une vidéo qui ne se lit pas sur tous les téléphones (1440p, 4K, HEVC, VP9, AV1, HDR, H.264 de niveau trop
// haut… : règles de conversionVideo.js › analyse) est convertie en MP4 H.264 8 bits 1080p.
//  - tâche toutes les 2 minutes ; vidéos ajoutées ou modifiées ces 3 derniers jours ; une conversion à la fois ;
//  - la conversion tourne EN ARRIÈRE-PLAN (script sh, priorité basse) : un film de 2 h prend plus d'une heure, et
//    PocketBase reste libre ; la tâche vient voir où elle en est ;
//  - réussite : video_url remplacée (Video ou VideoEnfant, et PlaylistTrack de même adresse) ; l'original reste ;
//  - échec : rien ne change (vidéo d'origine) ; « inutile » : déjà lisible partout.
// État : <pb_data>/.conversions-multimedia/etat.json (une ligne par vidéo ; une vidéo déjà vue n'est plus examinée,
// sauf si son adresse change). Journal : [conversionMultimedia] …  Prérequis : ffmpeg, curl.

cronAdd('conversion_multimedia', '*/2 * * * *', () => {
  const cv = require(`${__hooks}/lib/conversionVideo.js`);
  const cm = require(`${__hooks}/lib/conversionMultimedia.js`);
  const lib = require(`${__hooks}/lib/televersement.js`);
  const sigv4 = require(`${__hooks}/lib/sigv4.js`);
  const log = $app.logger();
  const racine = `${$app.dataDir()}/.conversions-multimedia`;
  const fichierEtat = `${racine}/etat.json`;
  const lire = (f) => { try { return toString($os.readFile(f)).trim(); } catch (_) { return ''; } };
  try { $os.mkdirAll(racine, 0o700); } catch (_) { /* existe */ }
  let etat = {};
  try { etat = JSON.parse(lire(fichierEtat) || '{}') || {}; } catch (_) { etat = {}; }
  const sauver = () => $os.writeFile(fichierEtat, JSON.stringify(etat), 0o600);
  const enVie = (pid) => { if (!/^\d+$/.test(pid)) return false; try { $os.stat(`/proc/${pid}`); return true; } catch (_) { return false; } };
  const dossierDe = (e) => `${racine}/${e.col}-${e.id}`;

  try { $os.cmd('ffmpeg', '-hide_banner', '-version').output(); } catch (_) { return; } // ffmpeg absent
  const cfg = lib.r2Config();
  if (!cfg) return;

  const lancer = (k, info) => {
    const dossier = dossierDe(info);
    try { $os.mkdirAll(dossier, 0o700); } catch (_) { /* existe */ }
    const objet = `${cfg.prefix}/multimedia-convertis/${info.col.toLowerCase()}/${info.id}-${$security.randomString(8)}.mp4`;
    const urlEnvoi = sigv4.presign({
      method: 'PUT', protocol: cfg.protocol, host: cfg.host, path: `/${cfg.bucket}/${objet}`, expires: 12 * 3600,
      headers: cfg.acl ? { 'x-amz-acl': cfg.acl } : {},
      accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: 's3',
    });
    const texte = cm.script({ dossier, argsFfmpeg: cv.argsFfmpeg(info.url, `${dossier}/sortie.mp4`, info.hdr, 1920, 22, cv.DEBIT_LECTURE), urlEnvoi, acl: cfg.acl });
    $os.writeFile(`${dossier}/convertir.sh`, texte, 0o700);
    // Lancé détaché (le sh intermédiaire rend la main tout de suite : pas de processus zombie).
    $os.cmd('sh', '-c', `setsid sh ${cm.sh(`${dossier}/convertir.sh`)} > /dev/null 2>&1 < /dev/null &`).run();
    etat[k] = Object.assign({}, info, { etat: 'en_cours', debut: Date.now(), essais: (info.essais || 0) + 1, nouvelle: lib.objectUrl(cfg, objet) });
    sauver();
    log.info('[conversionMultimedia] lancee', 'video', k, 'raison', info.raison || '');
  };

  // 1. Conversion en cours : où en est-elle ?
  const k0 = Object.keys(etat).find((k) => etat[k] && etat[k].etat === 'en_cours');
  if (k0) {
    const e = etat[k0];
    const dossier = dossierDe(e);
    const suite = cm.suiteEnCours({ fin: lire(`${dossier}/fin`), enVie: enVie(lire(`${dossier}/pid`)), debutMs: e.debut, maintenantMs: Date.now(), essais: e.essais });
    if (suite === 'attendre') return;
    if (suite === 'relancer') { lancer(k0, e); return; }
    if (suite === 'terminer_ok') {
      try {
        const r = $app.findRecordById(e.col, e.id);
        if (r.getString('video_url') === e.url) {
          r.set('video_url', e.nouvelle);
          $app.save(r);
          let liens = 0;
          try {
            for (const t of $app.findRecordsByFilter('PlaylistTrack', 'video_url = {:u}', '', 50, 0, { u: e.url })) {
              t.set('video_url', e.nouvelle);
              $app.save(t);
              liens += 1;
            }
          } catch (_) { /* aucun lien */ }
          log.info('[conversionMultimedia] convertie', 'video', k0, 'liens', liens);
        } else {
          log.info('[conversionMultimedia] adresse changee entre-temps, conversion ignoree', 'video', k0);
        }
        etat[k0] = Object.assign({}, e, { etat: 'ok', originale: e.url, url: e.nouvelle, fin: Date.now() });
      } catch (err) {
        etat[k0] = Object.assign({}, e, { etat: 'echec', fin: Date.now() }); // vidéo supprimée entre-temps
      }
    } else {
      log.error('[conversionMultimedia] echec', 'video', k0, 'journal', lire(`${dossier}/journal`).slice(-300));
      etat[k0] = Object.assign({}, e, { etat: 'echec', fin: Date.now() });
    }
    sauver();
    try { $os.removeAll(dossier); } catch (_) { /* absent */ }
    return;
  }

  // 2. Nouvelles vidéos à examiner (3 au plus par passage).
  const depuis = new Date(Date.now() - cm.JOURS_MAX * 24 * 3600 * 1000).toISOString().replace('T', ' ');
  let examinees = 0;
  for (const col of ['Video', 'VideoEnfant']) {
    let liste = [];
    try { liste = $app.findRecordsByFilter(col, 'updated >= {:d}', '-updated', 20, 0, { d: depuis }); } catch (_) { liste = []; }
    for (const r of liste) {
      const url = r.getString('video_url');
      const k = `${col}:${r.id}`;
      if (!cm.aExaminer(url, etat[k])) continue;
      if (examinees >= 3) return;
      examinees += 1;
      let a;
      try {
        // 1.4.36 : aussi les vidéos trop lourdes pour le téléphone (au-delà de 4 Mb/s).
        a = cv.analyse(JSON.parse(toString($os.cmd('timeout', '120', 'ffprobe', ...cv.argsProbe(url)).output())), { debitMax: 4000000 });
      } catch (_) {
        etat[k] = { url, etat: 'illisible', col, id: r.id }; // examen impossible : on n'insiste pas
        sauver();
        continue;
      }
      if (!a.convertir) { etat[k] = { url, etat: 'inutile', col, id: r.id }; sauver(); continue; }
      lancer(k, { url, col, id: r.id, hdr: a.hdr, raison: a.raison });
      return;
    }
  }
});
