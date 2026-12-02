/// <reference path="../pb_data/types.d.ts" />
// « C'est pour » hérité des playlists (1.4.8) — règles : lib/audienceHeritee.js. Hooks « modèle » : toutes les
// écritures (appli, admin, scripts). Sans le champ Playlist.audience (migration 1.4.8 pas encore faite), rien ne change.
//  - Playlist : une sous-playlist est au moins aussi réservée que sa playlist ;
//  - PlaylistTrack et Content (nouveautés, notifications) : au moins aussi réservés que leur playlist ;
//  - changement du « C'est pour » d'une playlist : ses sous-playlists, ses titres et leurs nouveautés suivent
//    (un titre redevient aussi ouvert que la musique elle-même quand la playlist s'ouvre).

function audienceLib() { return require(`${__hooks}/lib/audienceHeritee.js`); }
function lirePlaylist(id) {
  try { const r = $app.findRecordById('Playlist', id); return { audience: r.getString('audience'), parent_id: r.getString('parent_id') }; } catch (_) { return null; }
}
function aChamp(record, nom) { return Boolean(record.collection().fields.getByName(nom)); }

onRecordCreate((e) => { heriterPlaylist(e.record); e.next(); }, 'Playlist');
onRecordUpdate((e) => { heriterPlaylist(e.record); e.next(); }, 'Playlist');
function heriterPlaylist(r) {
  if (!aChamp(r, 'audience') || !r.getString('parent_id')) return;
  const a = audienceLib();
  const chaine = a.audienceChaine(r.getString('parent_id'), lirePlaylist);
  r.set('audience', a.plusReservee(r.getString('audience'), chaine));
}

onRecordCreate((e) => { heriterContenu(e.record); e.next(); }, 'PlaylistTrack', 'Content');
onRecordUpdate((e) => { heriterContenu(e.record); e.next(); }, 'PlaylistTrack', 'Content');
function heriterContenu(r) {
  if (!aChamp(r, 'audience')) return;
  const a = audienceLib();
  let aud = r.getString('audience');
  const pl = r.getString('playlist_id');
  if (pl) aud = a.plusReservee(aud, a.audienceChaine(pl, lirePlaylist));
  // Nouveauté : aussi réservée que le contenu lui-même.
  if (r.collection().name === 'Content') {
    const type = r.getString('resource_type');
    const id = r.getString('resource_id');
    if (id && a.AVEC_AUDIENCE.indexOf(type) >= 0) {
      try { aud = a.plusReservee(aud, $app.findRecordById(type, id).getString('audience')); } catch (_) { /* supprimé */ }
    }
  }
  r.set('audience', aud || 'tous');
}

onRecordAfterUpdateSuccess((e) => {
  e.next();
  const p = e.record;
  if (!aChamp(p, 'audience')) return;
  if (p.getString('audience') === p.original().getString('audience')) return;
  const a = audienceLib();
  const chaine = a.audienceChaine(p.id, lirePlaylist);
  try {
    // Sous-playlists : leur onRecordUpdate les remonte au niveau de la parente (et leurs titres suivent à leur tour).
    for (const s of $app.findRecordsByFilter('Playlist', 'parent_id = {:id}', '', 200, 0, { id: p.id })) {
      if (a.rang(s.getString('audience')) < a.rang(chaine)) { s.set('audience', chaine); $app.save(s); }
    }
    const ressource = a.RESSOURCE_PAR_CATEGORIE[p.getString('category')] || '';
    for (const t of $app.findRecordsByFilter('PlaylistTrack', 'playlist_id = {:id}', '', 2000, 0, { id: p.id })) {
      let propre = 'tous';
      if (ressource && t.getString('track_id')) {
        try { propre = $app.findRecordById(ressource, t.getString('track_id')).getString('audience') || 'tous'; } catch (_) { propre = t.getString('audience'); }
      }
      const voulu = a.plusReservee(propre, chaine);
      if (t.getString('audience') !== voulu) { t.set('audience', voulu); $app.saveNoValidate(t); }
    }
    for (const c of $app.findRecordsByFilter('Content', 'playlist_id = {:id}', '', 2000, 0, { id: p.id })) {
      let propre = 'tous';
      const type = c.getString('resource_type');
      const id = c.getString('resource_id');
      if (id && a.AVEC_AUDIENCE.indexOf(type) >= 0) {
        try { propre = $app.findRecordById(type, id).getString('audience') || 'tous'; } catch (_) { /* supprimé */ }
      }
      const voulu = a.plusReservee(propre, chaine);
      if (c.getString('audience') !== voulu) { c.set('audience', voulu); $app.saveNoValidate(c); }
    }
  } catch (err) {
    $app.logger().warn('[audienceHeritee] mise a jour des titres', 'playlist', p.id, 'erreur', String(err).slice(0, 200));
  }
}, 'Playlist');
