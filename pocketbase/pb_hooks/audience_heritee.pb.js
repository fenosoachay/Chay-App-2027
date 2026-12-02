/// <reference path="../pb_data/types.d.ts" />
// « C'est pour » hérité des playlists (1.4.8) — règles et logique : lib/audienceHeritee.js. Hooks « modèle » :
// toutes les écritures (appli, admin, scripts). Sans le champ Playlist.audience (migration 1.4.8 pas encore faite),
// rien ne change.
//  - Playlist : une sous-playlist est au moins aussi réservée que sa playlist ;
//  - PlaylistTrack et Content (nouveautés, notifications) : au moins aussi réservés que leur playlist ;
//  - changement du « C'est pour » d'une playlist : ses sous-playlists, ses titres et leurs nouveautés suivent
//    (un titre redevient aussi ouvert que la musique elle-même quand la playlist s'ouvre).
// IMPORTANT : PocketBase exécute chaque handler à part ; il ne voit ni les fonctions ni les variables déclarées
// dans ce fichier. Tout passe par require() à l'intérieur du handler (sinon : « Failed to create record. »).

onRecordCreate((e) => { require(`${__hooks}/lib/audienceHeritee.js`).heriterPlaylist($app, e.record); e.next(); }, 'Playlist');
onRecordUpdate((e) => { require(`${__hooks}/lib/audienceHeritee.js`).heriterPlaylist($app, e.record); e.next(); }, 'Playlist');

onRecordCreate((e) => { require(`${__hooks}/lib/audienceHeritee.js`).heriterContenu($app, e.record); e.next(); }, 'PlaylistTrack', 'Content');
onRecordUpdate((e) => { require(`${__hooks}/lib/audienceHeritee.js`).heriterContenu($app, e.record); e.next(); }, 'PlaylistTrack', 'Content');

onRecordAfterUpdateSuccess((e) => {
  e.next();
  try {
    require(`${__hooks}/lib/audienceHeritee.js`).propagerPlaylist($app, e.record);
  } catch (err) {
    $app.logger().warn('[audienceHeritee] mise a jour des titres', 'playlist', e.record.id, 'erreur', String(err).slice(0, 200));
  }
}, 'Playlist');
