// Niveaux des comptes (Utilisateur / Membre / VIP) : Admin › Équipe › Gérer les membres.
//  - POST /api/fn/listerNiveaux  (admin) : tous les comptes avec leur niveau ;
//  - POST /api/fn/definirNiveau  (admin) : { user_id, niveau: "tous" | "membre" | "vip" }.
// Un membre ne peut pas changer son propre niveau (règle de mise à jour de users, migrer-1-3-21).
// Qui voit quoi : règles des collections (champ audience) ; notifications : lib/notifications.js (peutVoir).

routerAdd('POST', '/api/fn/listerNiveaux', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'listerNiveaux', 'Erreur interne', () => {
    fn.requireAdmin(e, 'Forbidden');
    const rows = $app.findRecordsByFilter('users', 'systeme != true', '', 0, 0); // sans le compte automatique « Chay »
    return {
      membres: rows.map((r) => ({
        id: r.id,
        prenom: r.getString('first_name') || '',
        nom: r.getString('last_name') || '',
        email: r.email() || '',
        photo: r.getString('profile_photo_url') || '',
        role: r.getString('role') || 'user',
        niveau: r.getString('niveau') || 'tous',
        cree: r.getString('created') || '',
        inscription_terminee: r.getBool('consents_accepted'),
      })),
    };
  });
});

routerAdd('POST', '/api/fn/definirNiveau', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'definirNiveau', 'Niveau non enregistré', () => {
    fn.requireAdmin(e, 'Forbidden');
    const body = fn.readBody(e);
    const userId = fn.requireString(body, 'user_id', 'user_id requis', 64);
    const niveau = String(body.niveau || '');
    if (['tous', 'membre', 'vip'].indexOf(niveau) === -1) throw new fn.HttpError(400, 'Niveau invalide');
    const u = fn.findById('users', userId);
    if (!u) throw new fn.HttpError(404, 'Compte introuvable');
    u.set('niveau', niveau);
    $app.save(u);
    return { ok: true, niveau };
  });
});

// Décembre 2026 : fiche d'un membre pour les admins (Admin › Gérer les membres, toucher un membre) : identité,
// coordonnées, parcours spirituel, compte, activité dans l'app (30 derniers jours), appareils, enfants et jeux.
// Jamais : mot de passe, jetons, messages privés, sujets de prière (anonymes pour les admins), position précise.
//  - POST /api/fn/ficheMembre { user_id } -> { fiche }
routerAdd('POST', '/api/fn/ficheMembre', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'ficheMembre', 'Fiche indisponible', () => {
    fn.requireAdmin(e, 'Forbidden');
    const uid = fn.requireString(fn.readBody(e), 'user_id', 'user_id requis', 64);
    const u = fn.findById('users', uid);
    if (!u) throw new fn.HttpError(404, 'Compte introuvable');
    const s = (k) => { try { return u.getString(k) || ''; } catch (_) { return ''; } };
    const b = (k) => { try { return u.getBool(k); } catch (_) { return false; } };
    const sur = (f) => { try { return f(); } catch (_) { return null; } };
    const jour30 = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const activite = sur(() => {
      const jours = $app.findRecordsByFilter('ActiviteJour', 'user = {:u} && jour >= {:j}', '-jour', 0, 0, { u: uid, j: jour30 });
      const sections = {};
      let secondes = 0;
      for (const r of jours) {
        secondes += r.getInt('secondes');
        let sec = {};
        try { sec = JSON.parse(r.getString('sections') || '{}') || {}; } catch (_) { sec = {}; }
        for (const k of Object.keys(sec)) sections[k] = (sections[k] || 0) + (Number(sec[k]) || 0);
      }
      const top = Object.keys(sections).sort((a, c) => sections[c] - sections[a]).slice(0, 5).map((k) => ({ section: k, fois: sections[k] }));
      return { jours_actifs: jours.length, minutes: Math.round(secondes / 60), dernier_jour: jours[0] ? jours[0].getString('jour') : '', sections: top };
    });
    const appareils = sur(() => {
      const l = $app.findRecordsByFilter('DeviceToken', 'user_id = {:u}', '-updated', 20, 0, { u: uid });
      return { actifs: l.filter((r) => r.getBool('is_active')).length, total: l.length, dernier: l[0] ? (l[0].getString('last_seen') || l[0].getString('updated')) : '' };
    });
    const enfants = sur(() => $app.findRecordsByFilter('ProfilEnfant', 'user_id = {:u}', 'pseudo', 20, 0, { u: uid })
      .map((r) => ({ pseudo: r.getString('pseudo'), avatar: r.getString('avatar') })));
    const jeux = sur(() => {
      const lundi = new Date();
      lundi.setUTCDate(lundi.getUTCDate() - ((lundi.getUTCDay() + 6) % 7));
      const debut = `${lundi.toISOString().slice(0, 10)} 00:00:00.000Z`;
      const l = $app.findRecordsByFilter('ScoreJeu', 'user_id = {:u} && created >= {:d}', '', 0, 0, { u: uid, d: debut });
      return { parties_semaine: l.length, points_semaine: l.reduce((t, r) => t + r.getInt('points'), 0) };
    });
    // 1.4.24 : carte du membre. Position approximative (arrondie à ~5 km par l'app, PositionMembre), sinon la
    // ville donnée à l'inscription. Jamais de position précise.
    const position = sur(() => {
      const pos = fn.findOne($app, 'PositionMembre', 'user = {:u}', '', { u: uid });
      if (pos && Number.isFinite(pos.getFloat('lat')) && Number.isFinite(pos.getFloat('lon')) && (pos.getFloat('lat') || pos.getFloat('lon'))) {
        return { lat: pos.getFloat('lat'), lon: pos.getFloat('lon'), source: 'app', maj: pos.getString('jour') };
      }
      const lat = u.getFloat('location_lat');
      const lon = u.getFloat('location_lng');
      if (lat || lon) return { lat: Math.round(lat * 20) / 20, lon: Math.round(lon * 20) / 20, source: 'inscription', maj: '' };
      return null;
    });
    let reglages = {};
    try { reglages = JSON.parse(s('settings') || '{}') || {}; } catch (_) { reglages = {}; }
    return {
      fiche: {
        id: u.id,
        identite: {
          prenom: s('first_name'), nom: s('last_name'), photo: s('profile_photo_url'), genre: s('gender'),
          naissance: s('birth_date'), lieu_naissance: s('birth_place'), bio: s('bio') || s('profile_bio'),
        },
        contact: { email: u.email() || '', telephone: s('phone'), ville: s('city'), pays: s('country'), lieu: s('location_label') },
        parcours: {
          eglise: s('church'), connait_chay_depuis: s('known_chay_since'), conversion: s('conversion_date'),
          baptise: b('baptized'), bapteme: s('baptism_date'), recit: s('spiritual_journey'),
        },
        compte: {
          role: s('role') || 'user', niveau: s('niveau') || 'tous', cree: s('created'), inscription_terminee: b('consents_accepted'),
          verset_du_jour: reglages.notif_verse === false ? 'désactivé' : (reglages.notif_verse_time || '07:00'),
          fuseau: reglages.tz || '',
          // 1.4.24 : dernière ouverture de l'app (users.derniere_activite, mise à jour toutes les 6 h au plus).
          derniere_activite: s('derniere_activite'),
        },
        position,
        activite, appareils, enfants, jeux,
        // 1.4.20 : jours restants avant la suppression automatique pour inactivité.
        inactivite: sur(() => {
          const ina = require(`${__hooks}/lib/inactivite.js`);
          const etat = ina.etat({ role: s('role'), created: s('created'), derniere_activite: s('derniere_activite'), alerte_inactivite: s('alerte_inactivite') }, Date.now());
          return Object.assign(etat, { suppressions_adresse: ina.suppressionsAdresse($app, u.email()), max_suppressions: ina.MAX_SUPPRESSIONS_ADRESSE });
        }),
      },
    };
  });
});
