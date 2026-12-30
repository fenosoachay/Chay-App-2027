// 1.4.35 : « Spécialement pour » : un contenu peut être réservé à une ou plusieurs personnes choisies (champ
// pour_qui, relation vers users). Vide : comme avant (« C'est pour » : Utilisateur / Membre / VIP).
// Rempli : seules ces personnes (et les admins) le voient — règles des collections, donc le serveur refuse aux
// autres, même en cherchant — et seules ces personnes reçoivent sa notification.
// Logique pure (testée : tests/pour-qui.test.mjs) + fonctions des hooks (pour_qui.pb.js, migration_1_4_35.pb.js).

const CHAMP = 'pour_qui';
// Collections de contenus qui ont « C'est pour » (admin), plus les copies : liens de playlist et nouveautés.
const CONTENUS = ['MusicTrack', 'Sermon', 'Video', 'VideoEnfant', 'Article', 'YouTubeVideo', 'GalleryImage', 'Livre', 'Announcement'];
const COPIES = ['PlaylistTrack', 'Content'];
const RESSOURCE_PAR_CATEGORIE = {
  music: 'MusicTrack', sermons: 'Sermon', films: 'Video', enfants: 'VideoEnfant', youtube: 'YouTubeVideo',
  articles: 'Article', gallery: 'GalleryImage', livres: 'Livre',
};

// Règle « C'est pour » posée par les migrations 1.3.21 / 1.4.8 / 1.4.17.
const REGLE_AUDIENCE = '(audience = "" || audience = "tous" || @request.auth.role = "admin" || @request.auth.niveau = "vip" || (audience = "membre" && @request.auth.niveau = "membre"))';
const CLAUSE = '(pour_qui:length = 0 || pour_qui.id ?= @request.auth.id || @request.auth.role = "admin")';

/**
 * Règle de lecture avec « Spécialement pour ». null (superusers seulement) : inchangée ; déjà faite : inchangée.
 * Règle « C'est pour » connue : les personnes choisies voient le contenu quel que soit leur niveau ; sinon la clause
 * est ajoutée en ET (jamais plus ouvert qu'avant).
 */
function regleAvecPourQui(regle) {
  if (regle === null || regle === undefined) return regle;
  const r = String(regle);
  if (r.indexOf(CHAMP) >= 0) return r;
  if (r.indexOf(REGLE_AUDIENCE) >= 0) {
    return r.split(REGLE_AUDIENCE).join(`((${REGLE_AUDIENCE} && pour_qui:length = 0) || pour_qui.id ?= @request.auth.id || @request.auth.role = "admin")`);
  }
  return r ? `(${r}) && ${CLAUSE}` : CLAUSE;
}

/** Destinataires d'une notification : les personnes choisies, sinon `parDefaut` (filtre « C'est pour »). */
function destinataires(users, pourQui, parDefaut) {
  const liste = (Array.isArray(pourQui) ? pourQui : []).filter(Boolean);
  if (!liste.length) return users.filter(parDefaut);
  return users.filter((u) => liste.indexOf(u.id) >= 0);
}

const memes = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());

// ── Fonctions des hooks (PocketBase n'y voit pas les variables du .pb.js : tout est ici ; `app` = $app) ──────────

function aChamp(record, nom) { return Boolean(record.collection().fields.getByName(nom)); }
function liste(record) { try { return record.getStringSlice(CHAMP) || []; } catch (_) { return []; } }

/** Ressource d'une copie : Content -> resource_type/resource_id ; PlaylistTrack -> section de sa playlist + track_id. */
function ressourceDe(app, r) {
  try {
    if (r.collection().name === 'Content') {
      const type = r.getString('resource_type');
      const id = r.getString('resource_id');
      return id && CONTENUS.indexOf(type) >= 0 ? app.findRecordById(type, id) : null;
    }
    const pl = app.findRecordById('Playlist', r.getString('playlist_id'));
    const type = RESSOURCE_PAR_CATEGORIE[pl.getString('category') || 'music'];
    return type && r.getString('track_id') ? app.findRecordById(type, r.getString('track_id')) : null;
  } catch (_) {
    return null;
  }
}

/** Création / modification d'une copie : « Spécialement pour » repris du contenu (le client ne peut pas l'ouvrir). */
function heriter(app, r) {
  if (!aChamp(r, CHAMP)) return;
  const res = ressourceDe(app, r);
  if (!res || !aChamp(res, CHAMP)) return;
  const voulu = liste(res);
  if (!memes(voulu, liste(r))) r.set(CHAMP, voulu);
}

/** Après un changement de « Spécialement pour » d'un contenu : ses liens de playlist et nouveautés suivent. */
function propager(app, res) {
  if (!aChamp(res, CHAMP)) return;
  const voulu = liste(res);
  let avant = [];
  try { avant = res.original().getStringSlice(CHAMP) || []; } catch (_) { avant = []; }
  if (memes(voulu, avant)) return;
  const copies = [];
  try { copies.push(...app.findRecordsByFilter('PlaylistTrack', 'track_id = {:id}', '', 500, 0, { id: res.id })); } catch (_) { /* absente */ }
  try { copies.push(...app.findRecordsByFilter('Content', 'resource_id = {:id}', '', 500, 0, { id: res.id })); } catch (_) { /* absente */ }
  for (const c of copies) {
    if (!aChamp(c, CHAMP) || memes(voulu, liste(c))) continue;
    c.set(CHAMP, voulu);
    app.saveNoValidate(c);
  }
}

module.exports = { CHAMP, CONTENUS, COPIES, REGLE_AUDIENCE, CLAUSE, regleAvecPourQui, destinataires, heriter, propager };
