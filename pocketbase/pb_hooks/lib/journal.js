// 1.4.26 — Journal du profil : règles pures (testées) ; routes dans journal.pb.js, collection JournalPublication
// (migrer-1-4-26.mjs), lisible seulement par le serveur. Pas de réactions, pas de commentaires, pas de partage.
//
// Confidentialité d'une publication (choisie par l'auteur) :
//   moi    : l'auteur seulement (jamais de notification)
//   tous   : tous les utilisateurs de l'app
//   membre : les membres et les VIP (choix proposé aux membres, aux VIP et aux admins)
//   vip    : les VIP (choix proposé aux VIP et aux admins)
// Les admins voient tout sauf « moi » (modération).

const VISIBILITES = ['moi', 'tous', 'membre', 'vip'];
const TEXTE_MAX = 5000;
const PHOTOS_MAX = 10;

const compteDe = (u) => ({
  role: u && typeof u.getString === 'function' ? u.getString('role') : (u && u.role) || '',
  niveau: u && typeof u.getString === 'function' ? u.getString('niveau') : (u && u.niveau) || '',
});

/** Choix de confidentialité proposés à l'auteur. */
function choixPermis(auteur) {
  const c = compteDe(auteur);
  const admin = c.role === 'admin';
  const l = ['moi', 'tous'];
  if (admin || c.niveau === 'membre' || c.niveau === 'vip') l.push('membre');
  if (admin || c.niveau === 'vip') l.push('vip');
  return l;
}

/** Confidentialités que `lecteur` peut voir dans le journal d'un autre membre. */
function visiblesPour(lecteur) {
  const c = compteDe(lecteur);
  const admin = c.role === 'admin';
  const l = ['tous'];
  if (admin || c.niveau === 'membre' || c.niveau === 'vip') l.push('membre');
  if (admin || c.niveau === 'vip') l.push('vip');
  return l;
}

/** Filtre PocketBase des confidentialités visibles (valeurs fixes, jamais tirées de la requête). */
function filtreVisibilites(liste) {
  const ok = (liste || []).filter((v) => VISIBILITES.indexOf(v) !== -1);
  return ok.length ? `(${ok.map((v) => `visibilite = '${v}'`).join(' || ')})` : "(visibilite = '__aucune__')";
}

/** Ce lecteur peut-il voir cette publication ? */
function peutLire(pub, lecteurId, lecteur) {
  if (!pub) return false;
  if (pub.auteur_id === lecteurId) return true;
  return visiblesPour(lecteur).indexOf(pub.visibilite) !== -1;
}

/** Texte nettoyé (espaces de fin, longueur bornée). */
const nettoyerTexte = (t) => String(typeof t === 'string' ? t : '').replace(/\r\n/g, '\n').trim().slice(0, TEXTE_MAX);

/** Genre d'un média d'après son type MIME, ou '' s'il n'est pas accepté. */
function genreMedia(mime) {
  const m = String(mime || '').toLowerCase();
  if (m.indexOf('image/') === 0) return 'image';
  if (m.indexOf('video/') === 0) return 'video';
  return '';
}

/** Vérifie la liste des médias [{ genre }] : jusqu'à 10 photos, ou une seule vidéo. Message d'erreur ou ''. */
function erreurMedias(medias) {
  const l = Array.isArray(medias) ? medias : [];
  const videos = l.filter((x) => x.genre === 'video').length;
  if (videos > 1 || (videos === 1 && l.length > 1)) return 'Une seule vidéo par publication (sans photo avec).';
  if (l.length > PHOTOS_MAX) return `${PHOTOS_MAX} photos au plus par publication.`;
  return '';
}

/** Publication telle que renvoyée à l'app. */
function versApp(p) {
  const cree = String(p.created || '');
  const maj = String(p.updated || '');
  return {
    id: p.id, auteur_id: p.auteur_id, texte: p.texte || '', medias: Array.isArray(p.medias) ? p.medias : [],
    visibilite: p.visibilite, created: cree, modifie: Boolean(p.modifie_le),
  };
}

/** Notification « X a publié dans son journal » (cloche). */
function notification(pubId, auteurId, nom, texte) {
  const extrait = String(texte || '').replace(/\s+/g, ' ').trim();
  return {
    notification_id: `journal_${pubId}`,
    title: `${nom || 'Un membre'} a publié dans son journal`,
    message: extrait.length > 160 ? `${extrait.slice(0, 159)}…` : extrait,
    route: `/profile/${auteurId}?publication=${pubId}`,
  };
}

module.exports = {
  VISIBILITES, TEXTE_MAX, PHOTOS_MAX, choixPermis, visiblesPour, filtreVisibilites, peutLire, nettoyerTexte,
  genreMedia, erreurMedias, versApp, notification,
};
