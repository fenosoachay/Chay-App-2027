// 1.4.26 — Journal du profil (règles : lib/journal.js ; collection JournalPublication, réservée au serveur).
// ATTENTION : les gestionnaires ne voient pas les fonctions déclarées dans ce fichier : tout passe par require().
//  - journalListe     { user_id, avant? }                      publications que l'appelant peut voir (20 par page)
//  - journalPublier   { texte, medias: [url], visibilite }      publier ; « X a publié dans son journal » à ceux qui
//                                                               peuvent la voir (sauf « moi »)
//  - journalModifier  { id, texte, medias, visibilite }         l'auteur ; aucune nouvelle notification
//  - journalSupprimer { id }                                    l'auteur ou un admin
//  - journalSignaler  { id, raison }                            prévient les admins (cloche + push)
// Photos et vidéos : envoyées avant par l'app vers R2 (comme les pièces jointes des messages) ; seules les adresses
// d'envois terminés par CE membre sont acceptées (nom, type et taille viennent de sa session de téléversement).

routerAdd('POST', '/api/fn/journalListe', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const j = require(`${__hooks}/lib/journal.js`);
  return fn.run(e, 'journalListe', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const auteurId = fn.requireString(body, 'user_id', 'user_id requis', 64);
    const moi = auteurId === caller.id;
    // Blocage dans Messages (dans un sens ou dans l'autre) : le journal n'est pas visible non plus.
    if (!moi) {
      const sec = require(`${__hooks}/lib/messagerieSecurite.js`);
      const auteur = fn.findById('users', auteurId);
      if (auteur && sec.raisonBlocage(sec.lireJson(caller, 'bloques', []), sec.lireJson(auteur, 'bloques', []), caller.id, auteurId)) {
        return { publications: [], suite: false, choix: [] };
      }
    }
    let filtre = 'auteur_id = {:a}';
    if (!moi) filtre += ` && ${j.filtreVisibilites(j.visiblesPour(caller))}`;
    const params = { a: auteurId };
    if (typeof body.avant === 'string' && /^[0-9 :.TZ-]{10,30}$/.test(body.avant)) {
      filtre += ' && created < {:avant}';
      params.avant = body.avant;
    }
    const rows = $app.findRecordsByFilter('JournalPublication', filtre, '-created', 21, 0, params);
    const liste = rows.slice(0, 20).map((r) => j.versApp(fn.plain(r)));
    return { publications: liste, suite: rows.length > 20, choix: moi ? j.choixPermis(caller) : [] };
  });
});

routerAdd('POST', '/api/fn/journalPublier', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const j = require(`${__hooks}/lib/journal.js`);
  const notif = require(`${__hooks}/lib/notifications.js`);
  const tel = require(`${__hooks}/lib/televersement.js`);
  return fn.run(e, 'journalPublier', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const texte = j.nettoyerTexte(body.texte);
    const visibilite = typeof body.visibilite === 'string' ? body.visibilite : '';
    if (j.choixPermis(caller).indexOf(visibilite) === -1) throw new fn.HttpError(400, 'Confidentialité non permise.');
    const urls = Array.isArray(body.medias) ? body.medias.slice(0, j.PHOTOS_MAX + 1) : [];
    const medias = [];
    for (const url of urls) {
      if (typeof url !== 'string' || !url || url.length > 2000) throw new fn.HttpError(400, 'Photo ou vidéo invalide.');
      const s = fn.findOne($app, tel.SESSIONS, 'final_file_url = {:url} && created_by = {:u} && storage = {:t} && status = "done"', '-created',
        { url, u: caller.id, t: tel.STORAGE_MESSAGE });
      if (!s) throw new fn.HttpError(400, 'Photo ou vidéo introuvable : renvoyez-la.');
      const genre = j.genreMedia(s.getString('mime_type'));
      if (!genre) throw new fn.HttpError(400, 'Seules les photos et les vidéos sont acceptées.');
      medias.push({ url, genre, mime: s.getString('mime_type'), nom: s.getString('file_name').slice(0, 200) });
    }
    const erreur = j.erreurMedias(medias);
    if (erreur) throw new fn.HttpError(400, erreur);
    if (!texte && !medias.length) throw new fn.HttpError(400, 'Écrivez un texte ou ajoutez une photo ou une vidéo.');
    if (!notif.hit(`journal:${caller.id}`, 30, 24 * 3600 * 1000)) throw new fn.HttpError(429, 'Trop de publications aujourd’hui : réessayez demain.');

    const pub = fn.newRecord($app, 'JournalPublication', { auteur_id: caller.id, texte, medias, visibilite });
    $app.save(pub);

    // « X a publié dans son journal » : tous ceux qui peuvent la voir (pas l'auteur ; rien pour « moi »).
    let prevenus = 0;
    if (visibilite !== 'moi') {
      try {
        const nom = notif.displayName(caller) || 'Un membre';
        const n = j.notification(pub.id, caller.id, nom, texte || (medias[0] && medias[0].genre === 'video' ? '🎬 Vidéo' : '📷 Photo'));
        const rows = [];
        const pushIds = [];
        const sec = require(`${__hooks}/lib/messagerieSecurite.js`);
        const mesBloques = sec.lireJson(caller, 'bloques', []);
        for (const u of $app.findRecordsByFilter('users', 'disabled != true', '', 0, 0)) {
          if (u.id === caller.id || !j.peutLire({ auteur_id: caller.id, visibilite }, u.id, u)) continue;
          // Personne bloquée (dans un sens ou dans l'autre) : pas prévenue.
          if (sec.raisonBlocage(mesBloques, sec.lireJson(u, 'bloques', []), caller.id, u.id)) continue;
          const s = notif.settingsOf(u);
          if (s.notifications_enabled === false) continue;
          rows.push({ user_id: u.id, notification_id: n.notification_id, type: 'journal', content_type: 'journal', content_id: pub.id,
            actor_id: caller.id, actor_name: nom, title: n.title, message: n.message, is_read: false });
          if (s.notif_push !== false) pushIds.push(u.id);
        }
        prevenus = notif.createNotifications(rows, 'journalPublier');
        if (pushIds.length) {
          require(`${__hooks}/lib/push.js`).sendToUsers(pushIds, { title: n.title, body: n.message || n.title, target_type: 'journal', target_id: caller.id, route: n.route }, 'journalPublier');
        }
      } catch (_) {
        $app.logger().warn('[journal] notifications non envoyées');
      }
    }
    return { publication: j.versApp(fn.plain(pub)), prevenus };
  });
});

routerAdd('POST', '/api/fn/journalModifier', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const j = require(`${__hooks}/lib/journal.js`);
  const tel = require(`${__hooks}/lib/televersement.js`);
  return fn.run(e, 'journalModifier', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'id', 'id requis', 64);
    const pub = fn.findById('JournalPublication', id);
    if (!pub) throw new fn.HttpError(404, 'Publication introuvable');
    const p = fn.plain(pub);
    if (p.auteur_id !== caller.id) throw new fn.HttpError(403, 'Seul l’auteur peut modifier sa publication.');
    const texte = j.nettoyerTexte(body.texte);
    const visibilite = typeof body.visibilite === 'string' ? body.visibilite : p.visibilite;
    if (j.choixPermis(caller).indexOf(visibilite) === -1) throw new fn.HttpError(400, 'Confidentialité non permise.');
    // Médias : ceux déjà présents sont gardés tels quels ; les nouveaux doivent venir d'un envoi de ce membre.
    const avant = Array.isArray(p.medias) ? p.medias : [];
    const urls = Array.isArray(body.medias) ? body.medias.slice(0, j.PHOTOS_MAX + 1) : avant.map((m) => m.url);
    const medias = [];
    for (const url of urls) {
      const deja = avant.find((m) => m.url === url);
      if (deja) { medias.push(deja); continue; }
      if (typeof url !== 'string' || !url || url.length > 2000) throw new fn.HttpError(400, 'Photo ou vidéo invalide.');
      const s = fn.findOne($app, tel.SESSIONS, 'final_file_url = {:url} && created_by = {:u} && storage = {:t} && status = "done"', '-created',
        { url, u: caller.id, t: tel.STORAGE_MESSAGE });
      if (!s) throw new fn.HttpError(400, 'Photo ou vidéo introuvable : renvoyez-la.');
      const genre = j.genreMedia(s.getString('mime_type'));
      if (!genre) throw new fn.HttpError(400, 'Seules les photos et les vidéos sont acceptées.');
      medias.push({ url, genre, mime: s.getString('mime_type'), nom: s.getString('file_name').slice(0, 200) });
    }
    const erreur = j.erreurMedias(medias);
    if (erreur) throw new fn.HttpError(400, erreur);
    if (!texte && !medias.length) throw new fn.HttpError(400, 'Écrivez un texte ou ajoutez une photo ou une vidéo.');
    pub.set('texte', texte);
    pub.set('medias', medias);
    pub.set('visibilite', visibilite);
    pub.set('modifie_le', new Date().toISOString());
    $app.save(pub);
    return { publication: j.versApp(fn.plain(pub)) };
  });
});

routerAdd('POST', '/api/fn/journalSupprimer', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'journalSupprimer', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const id = fn.requireString(fn.readBody(e), 'id', 'id requis', 64);
    const pub = fn.findById('JournalPublication', id);
    if (!pub) return { ok: true };
    const auteur = pub.getString('auteur_id') === caller.id;
    if (!auteur && caller.getString('role') !== 'admin') throw new fn.HttpError(403, 'Seul l’auteur (ou un admin) peut supprimer cette publication.');
    $app.delete(pub);
    // Les notifications « X a publié » disparaissent avec elle.
    try {
      for (const n of $app.findRecordsByFilter('UserNotification', 'notification_id = {:n}', '', 0, 0, { n: `journal_${id}` })) $app.delete(n);
    } catch (_) { $app.logger().warn('[journal] notifications non retirées'); }
    return { ok: true };
  });
});

routerAdd('POST', '/api/fn/journalSignaler', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  const j = require(`${__hooks}/lib/journal.js`);
  const notif = require(`${__hooks}/lib/notifications.js`);
  return fn.run(e, 'journalSignaler', 'Erreur interne', () => {
    const caller = fn.requireUser(e, 'Unauthorized');
    const body = fn.readBody(e);
    const id = fn.requireString(body, 'id', 'id requis', 64);
    const pub = fn.findById('JournalPublication', id);
    if (!pub || !j.peutLire(fn.plain(pub), caller.id, caller)) throw new fn.HttpError(404, 'Publication introuvable');
    const p = fn.plain(pub);
    if (p.auteur_id === caller.id) throw new fn.HttpError(400, 'Vous ne pouvez pas signaler votre propre publication.');
    if (!notif.hit(`journal_signal:${caller.id}`, 10, 24 * 3600 * 1000)) throw new fn.HttpError(429, 'Trop de signalements aujourd’hui.');
    const raison = String(typeof body.raison === 'string' ? body.raison : '').trim().slice(0, 300);
    const auteur = fn.findById('users', p.auteur_id);
    const nomAuteur = auteur ? notif.displayName(auteur) : 'un membre';
    const titre = `${notif.displayName(caller) || 'Un membre'} a signalé une publication de ${nomAuteur}`;
    const route = `/profile/${p.auteur_id}?publication=${p.id}`;
    const admins = notif.designatedAdminIds();
    notif.createNotifications(admins.map((uid) => ({
      user_id: uid, notification_id: `journal_signal_${p.id}_${caller.id}`, type: 'journal', content_type: 'journal', content_id: p.id,
      actor_id: p.auteur_id, actor_name: nomAuteur, title: titre, message: raison || String(p.texte || '').slice(0, 160), is_read: false,
    })), 'journalSignaler');
    notif.pushToAllowed(admins, { title: titre, body: raison || 'Publication du journal signalée', target_type: 'journal', target_id: p.auteur_id, route }, 'journalSignaler');
    return { ok: true };
  });
});
