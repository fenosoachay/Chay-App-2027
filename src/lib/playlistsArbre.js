// Playlists dans toutes les sections : Section > Playlist > Sous-playlist > contenus (un seul niveau).
// Playlist.parent_id vide = playlist de section ; sinon = sous-playlist de cette playlist.
// Un contenu est « rangé » quand un PlaylistTrack le relie (track_id) à une SOUS-playlist de sa section.

/** Entité admin -> catégorie de playlist (Playlist.category). */
export const CATEGORIE_PLAYLIST = {
  MusicTrack: "music",
  Sermon: "sermons",
  Video: "films",
  VideoEnfant: "enfants", // 1.3.26 : vidéos de Chay Enfants
  YouTubeVideo: "youtube",
  Article: "articles",
  GalleryImage: "gallery",
  Livre: "livres", // 1.4.17 : étagères de la bibliothèque (Article › Livres)
  Verset: "versets", // 1.4.35 : Multimédia › Verset : playlists de versets (facultatives)
};

/** Sections où tout contenu doit être rangé dans une sous-playlist (formulaire admin + alerte). */
export const SECTIONS_RANGEES = [
  { entite: "MusicTrack", categorie: "music", label: "Musique" },
  { entite: "Sermon", categorie: "sermons", label: "Prédication" },
  { entite: "YouTubeVideo", categorie: "youtube", label: "YouTube" },
  { entite: "Article", categorie: "articles", label: "Articles" },
  { entite: "GalleryImage", categorie: "gallery", label: "Galerie" },
  { entite: "Video", categorie: "films", label: "Vidéos" }, // 1.4.35 : sous-playlists aussi en Vidéos
];

export const exigeSousPlaylist = (entite) => SECTIONS_RANGEES.some((s) => s.entite === entite);

export const MESSAGE_SOUS_PLAYLIST =
  "Choisissez la sous-playlist où ranger ce contenu (Playlist › Sous-playlist). " +
  "S'il n'y en a pas encore, créez d'abord une playlist puis une sous-playlist avec les boutons au-dessus de la liste.";

const parOrdre = (a, b) =>
  (a.order ?? 99999) - (b.order ?? 99999) ||
  new Date(a.created_date || 0).getTime() - new Date(b.created_date || 0).getTime();

const categorieDe = (p) => p?.category || "music";
export const estSousPlaylist = (p) => Boolean(p && p.parent_id);

/**
 * Arbre d'une section : playlists de premier niveau (triées par `order`), chacune avec `sous` (triées).
 * Une sous-playlist dont le parent est absent ou d'une autre section est ignorée.
 */
// 1.4.35 : jusqu'à 3 niveaux (Playlist › Sous-playlist › Sous-sous-playlist) : chaque nœud a `sous`.
export const NIVEAUX_PLAYLIST = 3;
export function arbrePlaylists(playlists, categorie) {
  const liste = (Array.isArray(playlists) ? playlists : []).filter((p) => p && categorieDe(p) === categorie);
  const enfants = (id, niveau) => (niveau > NIVEAUX_PLAYLIST ? [] : liste
    .filter((s) => s.parent_id === id)
    .sort(parOrdre)
    .map((s) => ({ ...s, sous: enfants(s.id, niveau + 1) })));
  return liste.filter((p) => !p.parent_id).sort(parOrdre).map((p) => ({ ...p, sous: enfants(p.id, 2) }));
}

/** Tous les nœuds de l'arbre (tous niveaux), avec leur niveau (1, 2, 3). */
export function noeudsPlaylists(arbre) {
  const res = [];
  const visiter = (l, niveau) => (l || []).forEach((p) => { res.push({ ...p, niveau }); visiter(p.sous, niveau + 1); });
  visiter(arbre, 1);
  return res;
}

/** Nœud (avec `sous`) d'une playlist, à n'importe quel niveau ; null s'il n'est pas dans l'arbre. */
export function noeudPlaylist(arbre, id) {
  if (!id) return null;
  for (const p of arbre || []) {
    if (p.id === id) return p;
    const n = noeudPlaylist(p.sous, id);
    if (n) return n;
  }
  return null;
}

/** Chemin de la racine jusqu'à cette playlist : [Playlist, Sous-playlist, …] ; [] si inconnue. */
export function cheminPlaylist(arbre, id) {
  for (const p of arbre || []) {
    if (p.id === id) return [p];
    const c = cheminPlaylist(p.sous, id);
    if (c.length) return [p, ...c];
  }
  return [];
}

/** Arbre où les enfants de `parentId` (n'importe quel niveau) sont remplacés par `sous` (nouvel ordre). */
export function remplacerSous(arbre, parentId, sous) {
  return (arbre || []).map((p) => (p.id === parentId ? { ...p, sous } : { ...p, sous: remplacerSous(p.sous, parentId, sous) }));
}

/** Options du champ obligatoire « Sous-playlist » : « Playlist › Sous-playlist ». */
export function optionsSousPlaylists(arbre) {
  return (arbre || []).flatMap((p) => (p.sous || []).map((s) => ({ value: s.id, label: `${p.name} › ${s.name}` })));
}

/** Identifiants des sous-playlists valides d'une section. */
export const idsSousPlaylists = (arbre) => new Set(noeudsPlaylists(arbre).filter((p) => p.niveau > 1).map((s) => s.id));

/**
 * Rang d'un lien de playlist. Les contenus ajoutés reçoivent order = Date.now() (≈ 1,7·10¹²) ; tant que l'admin ne
 * les a pas rangés à la main, ils passent EN TÊTE, le plus récent d'abord (1.3.25). Les rangs choisis à la main
 * (0, 1, 2…) suivent. Sans rang : à la fin.
 */
export function rangOrdre(order) {
  if (order === null || order === undefined || order === "") return Number.MAX_SAFE_INTEGER;
  const n = Number(order);
  if (!Number.isFinite(n)) return Number.MAX_SAFE_INTEGER;
  return n >= 1e11 ? -n : n;
}

/** Liens (PlaylistTrack) d'une playlist : nouveaux contenus en tête, puis l'ordre choisi par l'admin. */
export function liensDe(playlistId, playlistTracks) {
  return (Array.isArray(playlistTracks) ? playlistTracks : [])
    .filter((t) => t && t.playlist_id === playlistId)
    .sort((a, b) => rangOrdre(a.order) - rangOrdre(b.order));
}

/** Playlist ou sous-playlist actuelle d'un contenu (pour pré-remplir le formulaire en modification), sinon "". */
export function playlistDe(contenuId, playlistTracks, arbre) {
  const valides = idsSousPlaylists(arbre);
  // Cherche d'abord un lien vers une sous-playlist
  let lien = (playlistTracks || []).find((t) => t.track_id === contenuId && valides.has(t.playlist_id));
  if (lien) return lien.playlist_id;
  // Sinon, cherche un lien vers une playlist de premier niveau (sans parent_id)
  const toutesPlaylists = new Set(noeudsPlaylists(arbre).map((p) => p.id));
  lien = (playlistTracks || []).find((t) => t.track_id === contenuId && toutesPlaylists.has(t.playlist_id) && !valides.has(t.playlist_id));
  return lien ? lien.playlist_id : "";
}

/** Alias pour compatibilité : retourne la sous-playlist seulement (pour l'admin existant). */
export function sousPlaylistDe(contenuId, playlistTracks, arbre) {
  const valides = idsSousPlaylists(arbre);
  const lien = (playlistTracks || []).find((t) => t.track_id === contenuId && valides.has(t.playlist_id));
  return lien ? lien.playlist_id : "";
}

/** Contenus d'une section qui ne sont dans AUCUNE playlist (racine ou sous) de cette section (à ranger). */
export function contenusNonRanges(contenus, playlistTracks, arbre) {
  const valides = idsSousPlaylists(arbre);
  // Toutes les playlists valides : racines ET sous-playlists
  const toutesLesPlaylists = new Set(noeudsPlaylists(arbre).map((p) => p.id));
  // Contenus liés à une playlist de la section
  const ranges = new Set((playlistTracks || []).filter((t) => toutesLesPlaylists.has(t.playlist_id)).map((t) => t.track_id));
  return (Array.isArray(contenus) ? contenus : []).filter((c) => c && !ranges.has(c.id));
}

/** Contenus d'une sous-playlist, dans l'ordre des liens ; les contenus introuvables sont ignorés. */
export function contenusDe(playlistId, playlistTracks, contenus) {
  const parId = new Map((contenus || []).map((c) => [c.id, c]));
  return liensDe(playlistId, playlistTracks).map((t) => parId.get(t.track_id)).filter(Boolean);
}

/** Options pour le sélecteur unique : playlists de 1er niveau ET sous-playlists hiérarchisées.
 *  Format : { value: "id", label: "Playlist A" } ou { value: "id", label: "Playlist A › Sous-playlist 1" }
 *  Le champ playlist_id reste obligatoire pour la playlist, facultatif pour la sous-playlist. */
export function optionsPlaylistEtSousPlaylists(arbre) {
  const res = [];
  const visiter = (l, avant) => (l || []).forEach((p) => {
    const label = avant ? `${avant} › ${p.name}` : p.name;
    res.push({ value: p.id, label });
    visiter(p.sous, label);
  });
  visiter(arbre, "");
  return res;
}
