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
const AVEC_AUDIENCE = ['MusicTrack', 'Sermon', 'Video', 'YouTubeVideo', 'GalleryImage', 'Article', 'PlaylistTrack', 'Content', 'CoupDeCoeur'];

module.exports = { rang, plusReservee, audienceChaine, RESSOURCE_PAR_CATEGORIE, AVEC_AUDIENCE };
