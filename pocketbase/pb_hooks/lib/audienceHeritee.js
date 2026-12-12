// « C'est pour » hérité des playlists (1.4.8) : règles pures, testées par node --test (tests/audience-heritee.test.mjs),
// utilisées par audience_heritee.pb.js. Une playlist réservée (Membre / VIP) réserve aussi :
//  - ses sous-playlists (jamais plus ouvertes que leur playlist) ;
//  - ses titres (PlaylistTrack) ;
//  - les nouveautés (Content : accueil › Préc. / Nouv. et notifications) de ses titres.
// La valeur retenue est toujours la plus réservée : Utilisateur (tous) < Membre < VIP.

const RANG = { tous: 0, membre: 1, vip: 2 };
const rang = (v) => RANG[String(v || '')] || 0;
const plusReservee = (...liste) => liste.reduce((a, b) => (rang(b) > rang(a) ? b : a), 'tous');
const PROFONDEUR_MAX = 6;

/** Audience la plus réservée de la playlist `id` et de ses playlists parentes. `lire(id)` -> { audience, parent_id } | null. */
function audienceChaine(id, lire) {
  let a = 'tous';
  let cur = id;
  const vus = {};
  for (let k = 0; cur && k < PROFONDEUR_MAX && !vus[cur]; k++) {
    vus[cur] = true;
    const p = lire(cur);
    if (!p) break;
    a = plusReservee(a, p.audience);
    cur = p.parent_id || '';
  }
  return a;
}

// Ressource d'un titre de playlist selon la section de la playlist.
const RESSOURCE_PAR_CATEGORIE = { music: 'MusicTrack', sermons: 'Sermon', films: 'Video' };
// Collections qui ont « C'est pour » (migration 1.3.21) : la nouveauté hérite de leur audience.
const AVEC_AUDIENCE = ['MusicTrack', 'Sermon', 'Video', 'YouTubeVideo', 'GalleryImage', 'Article', 'PlaylistTrack', 'Content', 'CoupDeCoeur', 'Livre']; // 1.4.17 : Livre

// ── Utilisé par les hooks (audience_heritee.pb.js). PocketBase exécute chaque handler à part : il ne voit PAS les
//    fonctions déclarées en haut du fichier .pb.js (bug 1.4.8 : « Failed to create record. » à chaque playlist).
//    Toute la logique est donc ici ; `app` = $app.

function aChamp(record, nom) { return Boolean(record.collection().fields.getByName(nom)); }
function lecteurPlaylists(app) {
  return (id) => {
    try { const r = app.findRecordById('Playlist', id); return { audience: r.getString('audience'), parent_id: r.getString('parent_id') }; } catch (_) { return null; }
  };
}

/** Création / modification d'une playlist : une sous-playlist est au moins aussi réservée que sa playlist. */
function heriterPlaylist(app, r) {
  if (!aChamp(r, 'audience') || !r.getString('parent_id')) return;
  r.set('audience', plusReservee(r.getString('audience'), audienceChaine(r.getString('parent_id'), lecteurPlaylists(app))));
}

/** Création / modification d'un titre de playlist (PlaylistTrack) ou d'une nouveauté (Content). */
function heriterContenu(app, r) {
  if (!aChamp(r, 'audience')) return;
  let aud = r.getString('audience');
  const pl = r.getString('playlist_id');
  if (pl) aud = plusReservee(aud, audienceChaine(pl, lecteurPlaylists(app)));
  // Nouveauté : aussi réservée que le contenu lui-même.
  if (r.collection().name === 'Content') {
    const type = r.getString('resource_type');
    const id = r.getString('resource_id');
    if (id && AVEC_AUDIENCE.indexOf(type) >= 0) {
      try { aud = plusReservee(aud, app.findRecordById(type, id).getString('audience')); } catch (_) { /* supprimé */ }
    }
  }
  r.set('audience', aud || 'tous');
}

/** Après le changement du « C'est pour » d'une playlist : ses sous-playlists, titres et nouveautés suivent. */
function propagerPlaylist(app, p) {
  if (!aChamp(p, 'audience')) return;
  if (p.getString('audience') === p.original().getString('audience')) return;
  const chaine = audienceChaine(p.id, lecteurPlaylists(app));
  // Sous-playlists : leur onRecordUpdate les remonte au niveau de la parente (et leurs titres suivent à leur tour).
  for (const s of app.findRecordsByFilter('Playlist', 'parent_id = {:id}', '', 200, 0, { id: p.id })) {
    if (rang(s.getString('audience')) < rang(chaine)) { s.set('audience', chaine); app.save(s); }
  }
  const ressource = RESSOURCE_PAR_CATEGORIE[p.getString('category')] || '';
  for (const t of app.findRecordsByFilter('PlaylistTrack', 'playlist_id = {:id}', '', 2000, 0, { id: p.id })) {
    let propre = 'tous';
    if (ressource && t.getString('track_id')) {
      try { propre = app.findRecordById(ressource, t.getString('track_id')).getString('audience') || 'tous'; } catch (_) { propre = t.getString('audience'); }
    }
    const voulu = plusReservee(propre, chaine);
    if (t.getString('audience') !== voulu) { t.set('audience', voulu); app.saveNoValidate(t); }
  }
  for (const c of app.findRecordsByFilter('Content', 'playlist_id = {:id}', '', 2000, 0, { id: p.id })) {
    let propre = 'tous';
    const type = c.getString('resource_type');
    const id = c.getString('resource_id');
    if (id && AVEC_AUDIENCE.indexOf(type) >= 0) {
      try { propre = app.findRecordById(type, id).getString('audience') || 'tous'; } catch (_) { /* supprimé */ }
    }
    const voulu = plusReservee(propre, chaine);
    if (c.getString('audience') !== voulu) { c.set('audience', voulu); app.saveNoValidate(c); }
  }
}

module.exports = { rang, plusReservee, audienceChaine, RESSOURCE_PAR_CATEGORIE, AVEC_AUDIENCE, heriterPlaylist, heriterContenu, propagerPlaylist };
