// 1.4.32 : barre de recherche de Musique et Prédication : playlists et titres (titre, artiste ou prédicateur, nom de
// la playlist), sans tenir compte des accents ni des majuscules. Pur : testé par rechercheMedia.test.js.

export const normaliser = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** { playlists, pistes } qui contiennent tous les mots de `q` (au plus `max` de chaque). */
export function chercherMedia(q, playlists = [], pistes = [], max = 40) {
  const mots = normaliser(q).split(" ").filter(Boolean);
  if (!mots.length) return { playlists: [], pistes: [] };
  const ok = (texte) => { const t = normaliser(texte); return mots.every((m) => t.includes(m)); };
  const nomPlaylist = new Map(playlists.map((p) => [p.id, p.name || ""]));
  const pochette = new Map(playlists.map((p) => [p.id, p.cover_url || ""]));
  const pl = playlists.filter((p) => ok(`${p.name || ""} ${p.description || ""}`)).slice(0, max);
  const vus = new Set();
  const ps = [];
  for (const t of pistes) {
    if (!nomPlaylist.has(t.playlist_id)) continue; // titre d'une playlist que ce membre ne voit pas
    const cle = t.track_id || t.id;
    if (vus.has(cle)) continue; // même titre dans deux playlists : une fois
    if (!ok(`${t.title || ""} ${t.artist || ""} ${nomPlaylist.get(t.playlist_id)}`)) continue;
    vus.add(cle);
    // Miniature : celle du titre, sinon celle de sa playlist (comme le classement de Musique).
    ps.push({ ...t, playlist_name: nomPlaylist.get(t.playlist_id), cover_url: t.cover_url || pochette.get(t.playlist_id) || "" });
    if (ps.length >= max) break;
  }
  return { playlists: pl, pistes: ps };
}
