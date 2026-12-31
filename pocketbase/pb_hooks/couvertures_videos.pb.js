/// <reference path="../pb_data/types.d.ts" />
// 1.4.36 — Vidéos du multimédia sans couverture : une image de la vidéo devient sa couverture (lib/couverturesVideos.js).
// Toutes les 3 minutes, une vidéo à la fois (la plus récente d'abord) ; ffmpeg ne lit que le début du fichier.
// État : <pb_data>/.couvertures-videos/etat.json. Journal : [couverturesVideos] …  Prérequis : ffmpeg, curl.
cronAdd('couvertures_videos', '*/3 * * * *', () => {
  const cvv = require(`${__hooks}/lib/couverturesVideos.js`);
  const lib = require(`${__hooks}/lib/televersement.js`);
  const sigv4 = require(`${__hooks}/lib/sigv4.js`);
  const log = $app.logger();
  const racine = `${$app.dataDir()}/.couvertures-videos`;
  const fichierEtat = `${racine}/etat.json`;
  const lire = (f) => { try { return toString($os.readFile(f)).trim(); } catch (_) { return ''; } };
  try { $os.mkdirAll(racine, 0o700); } catch (_) { /* existe */ }
  let etat = {};
  try { etat = JSON.parse(lire(fichierEtat) || '{}') || {}; } catch (_) { etat = {}; }
  const sauver = () => $os.writeFile(fichierEtat, JSON.stringify(etat), 0o600);
  try { $os.cmd('ffmpeg', '-hide_banner', '-version').output(); } catch (_) { return; }
  const cfg = lib.r2Config();
  if (!cfg) return;

  for (const col of ['Video', 'VideoEnfant']) {
    let liste = [];
    // La plus récente d'abord (tri par date si la collection en a une, sinon sans tri).
    try { liste = $app.findRecordsByFilter(col, "cover_url = '' && video_url != ''", '-created', 30, 0); } catch (_) {
      try { liste = $app.findRecordsByFilter(col, "cover_url = '' && video_url != ''", '', 30, 0); } catch (__) { liste = []; }
    }
    const r = liste.find((x) => cvv.aTraiter(x.getString('video_url'), etat[`${col}:${x.id}`]));
    if (!r) continue;
    const k = `${col}:${r.id}`;
    const url = r.getString('video_url');
    const dossier = `${racine}/${col}-${r.id}`;
    try { $os.mkdirAll(dossier, 0o700); } catch (_) { /* existe */ }
    const objet = `${cfg.prefix}/couvertures-videos/${col.toLowerCase()}/${r.id}-${$security.randomString(8)}.jpg`;
    const urlEnvoi = sigv4.presign({
      method: 'PUT', protocol: cfg.protocol, host: cfg.host, path: `/${cfg.bucket}/${objet}`, expires: 3600,
      headers: cfg.acl ? { 'x-amz-acl': cfg.acl } : {},
      accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: 's3',
    });
    $os.writeFile(`${dossier}/couverture.sh`, cvv.script({ dossier, url, urlEnvoi, acl: cfg.acl }), 0o700);
    let sortie = '';
    try { sortie = toString($os.cmd('nice', '-n', '19', 'sh', `${dossier}/couverture.sh`).output()).trim(); } catch (_) { sortie = 'echec'; }
    const essais = ((etat[k] && etat[k].url === url ? etat[k].essais : 0) || 0) + 1;
    if (sortie.split('\n').pop() === 'ok') {
      const couverture = lib.objectUrl(cfg, objet);
      try {
        const frais = $app.findRecordById(col, r.id);
        if (!frais.getString('cover_url') && frais.getString('video_url') === url) {
          frais.set('cover_url', couverture);
          $app.save(frais);
          let liens = 0;
          try {
            for (const t of $app.findRecordsByFilter('PlaylistTrack', "track_id = {:id} && cover_url = ''", '', 50, 0, { id: r.id })) {
              t.set('cover_url', couverture);
              $app.save(t);
              liens += 1;
            }
          } catch (_) { /* aucun lien */ }
          log.info('[couverturesVideos] couverture creee', 'video', k, 'liens', liens);
        }
        etat[k] = { url, etat: 'ok', essais, fin: Date.now() };
      } catch (_) {
        etat[k] = { url, etat: 'ok', essais, fin: Date.now() }; // supprimée entre-temps
      }
    } else {
      log.warn('[couverturesVideos] echec', 'video', k, 'raison', sortie.slice(-60), 'journal', lire(`${dossier}/journal`).slice(-200));
      etat[k] = { url, etat: 'echec', essais, fin: Date.now() };
    }
    sauver();
    try { $os.removeAll(dossier); } catch (_) { /* absent */ }
    return; // une vidéo par passage
  }
});
