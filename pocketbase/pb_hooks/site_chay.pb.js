// Site public chay.fr (refonte 2026). Contenus gérés dans l'app › Administration › « Site chay.fr ».
//  - POST /api/chay/site/contact (public, sans compte) : formulaire « Nous contacter » du site.
//    Le message est rangé dans ContactMessage (source « site ») et les admins sont prévenus (cloche + push,
//    ouverture d'Administration › Messages). Anti-robots : champ piège, délai minimum, 3 envois par IP et
//    par heure, 5 par adresse e-mail et par jour.
//  - SiteCulte : le lien YouTube collé par l'admin est vérifié ; l'identifiant est rangé dans youtube_id et, si le
//    titre est vide, il est repris de YouTube (oEmbed, sans clé).
//  - POST /api/chay/site/visite (public) : compteur de visites (SiteVisite, une ligne par jour ; 1 par personne et par jour).
//  - tâche planifiée site_direct (toutes les 5 minutes) : la chaîne YouTube est-elle en direct ? Résultat dans
//    SiteEtat (cle « direct ») ; le site affiche alors le bandeau « Culte en direct ».
// Collections : pocketbase/scripts/migrer-site-chay.mjs. Règles : lib/siteChay.js.

routerAdd('POST', '/api/chay/site/contact', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'siteContact', 'Message non envoyé', () => {
    const site = require(`${__hooks}/lib/siteChay.js`);
    const notif = require(`${__hooks}/lib/notifications.js`);
    const d = site.lireContact(fn.readBody(e));
    if (d.robot) return { envoye: true };
    if (d.erreur) throw new fn.HttpError(400, d.erreur);
    let ip = '';
    try { ip = e.realIP() || ''; } catch (_) { ip = ''; }
    if (!notif.hit(`site_contact_ip:${ip || 'inconnue'}`, site.PAR_IP_HEURE, 3600 * 1000)) {
      throw new fn.HttpError(429, 'Trop de messages envoyés. Réessayez dans une heure.');
    }
    const depuis = new Date(Date.now() - 24 * 3600 * 1000).toISOString().replace('T', ' ');
    const recents = $app.findRecordsByFilter('ContactMessage', 'email = {:m} && created >= {:d}', '', site.PAR_EMAIL_JOUR + 1, 0,
      { m: d.valeurs.email, d: depuis });
    if (recents.length >= site.PAR_EMAIL_JOUR) throw new fn.HttpError(429, 'Trop de messages envoyés aujourd’hui avec cette adresse.');

    const rec = fn.newRecord($app, 'ContactMessage', {
      name: d.valeurs.nom, email: d.valeurs.email, subject: d.valeurs.sujet, message: d.valeurs.message, source: 'site',
    });
    $app.save(rec);

    // 1.4.22 : aussi dans la conversation e-mail partagée (chay@chay.fr) : réponse possible depuis l'app.
    try {
      require(`${__hooks}/lib/courrielChay.js`).recevoir($app, {
        de: d.valeurs.email, nom: d.valeurs.nom, sujet: d.valeurs.sujet, texte: d.valeurs.message,
        message_id: `site-${rec.id}@chay.fr`, source: 'site',
      });
    } catch (_) {
      $app.logger().warn('[siteContact] message non copié dans la messagerie');
    }
    // Et dans les boîtes e-mail : envoyé à chay@chay.fr (Zimbra le transfère à Fenosoa et Meva), « Répondre » =
    // l'adresse du visiteur. Venant de no-reply@chay.fr, le service courriel ne le range pas une 2e fois.
    try {
      const mail = require(`${__hooks}/lib/courriel.js`);
      const v = d.valeurs;
      const boite = String($os.getenv('COURRIEL_BOITE') || 'chay@chay.fr');
      const html = mail.shell(`Message du site : ${v.sujet}`,
        mail.paragraph(`<strong>${mail.escapeHtml(v.nom)}</strong> &lt;${mail.escapeHtml(v.email)}&gt;<br>Sujet : ${mail.escapeHtml(v.sujet)}`)
        + mail.paragraph(mail.escapeHtml(v.message).replace(/\n/g, '<br>'))
        + mail.paragraph('Répondez à cet e-mail : la réponse part directement chez cette personne. Le message est aussi dans l’app (Messages).', 'color:#6b6b6b;font-size:13px'));
      const texte = `Message du formulaire du site chay.fr\n\nDe : ${v.nom} <${v.email}>\nSujet : ${v.sujet}\n\n${v.message}`;
      mail.trySend('siteContact', boite, `[Site chay.fr] ${v.sujet} — ${v.nom}`, html, texte, { 'Reply-To': v.email });
    } catch (_) {
      $app.logger().warn('[siteContact] copie e-mail impossible');
    }

    // Prévenir les admins. Un échec n'annule pas le message.
    try {
      const n = site.notificationMessage(rec.id, d.valeurs.nom, d.valeurs.sujet);
      const admins = $app.findRecordsByFilter('users', "role = 'admin' && disabled != true && systeme != true", '', 0, 0).map((a) => a.id);
      if (admins.length && !notif.notificationExists(n.notification_id)) {
        notif.createNotifications(admins.map((id) => ({
          user_id: id, notification_id: n.notification_id, type: 'message_site', content_type: 'message_site',
          content_id: rec.id, title: n.title, message: n.body, is_read: false,
        })), 'siteContact');
        notif.pushToAllowed(admins, { title: n.title, body: n.body, target_type: 'message_site', target_id: rec.id, route: n.route }, 'siteContact');
      }
    } catch (_) {
      $app.logger().error('[siteContact] message enregistré, notification des admins impossible');
    }
    return { envoye: true };
  });
});

// Visites du site : POST /api/chay/site/visite (public). Une personne = 1 visite par jour, même si elle revient
// plusieurs fois (1.3.25) : le site ne l'appelle qu'une fois par jour et le serveur ne compte qu'une visite par
// adresse IP et par jour. Une ligne SiteVisite par jour (heure de Paris).
routerAdd('POST', '/api/chay/site/visite', (e) => {
  const fn = require(`${__hooks}/lib/fn.js`);
  return fn.run(e, 'siteVisite', 'Visite non comptée', () => {
    const site = require(`${__hooks}/lib/siteChay.js`);
    const notif = require(`${__hooks}/lib/notifications.js`);
    let ip = '';
    try { ip = e.realIP() || ''; } catch (_) { ip = ''; }
    const jour = site.jourParis(Date.now());
    if (!notif.hit(`site_visite:${jour}:${ip || 'inconnue'}`, 1, 24 * 3600 * 1000)) return { compte: false };
    const rec = fn.findOne($app, 'SiteVisite', 'jour = {:j}', '', { j: jour });
    if (rec) {
      rec.set('visites', (Number(rec.get('visites')) || 0) + 1);
      $app.save(rec);
    } else {
      $app.save(fn.newRecord($app, 'SiteVisite', { jour, visites: 1 }));
    }
    return { compte: true };
  });
});

// Cultes YouTube : identifiant vérifié + titre repris de YouTube si l'admin l'a laissé vide (lib/siteChay.js).
// (Une fonction déclarée ici ne serait pas visible dans les handlers : chaque handler s'exécute isolé.)
onRecordCreateRequest((e) => require(`${__hooks}/lib/siteChay.js`).preparerCulte(e), 'SiteCulte');
onRecordUpdateRequest((e) => require(`${__hooks}/lib/siteChay.js`).preparerCulte(e), 'SiteCulte');

// Direct YouTube : vérification toutes les 2 minutes (page publique de la chaîne, sans clé). Décembre 2026 :
// chaque vérification est écrite dans le journal ([siteDirect] en_direct … raison …) pour comprendre un échec.
cronAdd('site_direct', '*/2 * * * *', () => {
  const site = require(`${__hooks}/lib/siteChay.js`);
  const fn = require(`${__hooks}/lib/fn.js`);
  let etat = { en_direct: false, video_id: '' };
  // 1.4.18 : d'abord l'API officielle YouTube (fiable), si la clé est réglée sur le serveur.
  const cle = String($os.getenv('YOUTUBE_API_KEY') || '').trim();
  let apiOk = false;
  if (cle) {
    try {
      const r1 = $http.send({ url: site.urlDernieres(cle, site.CHAINE_ID, 5), method: 'GET', timeout: 15 });
      if (r1.statusCode === 200) {
        let ids = site.idsApi(JSON.parse(toString(r1.body || [])));
        // Toutes les 20 minutes, en plus : recherche « en direct » de la chaîne (100 unités ; rattrape un direct
        // qui ne serait pas encore dans la liste des vidéos).
        if (Math.floor(Date.now() / 60000) % 20 < 2) {
          const rs = $http.send({ url: site.urlRechercheDirect(cle, site.CHAINE_ID), method: 'GET', timeout: 15 });
          if (rs.statusCode === 200) ids = [...new Set(site.idsApi(JSON.parse(toString(rs.body || []))).concat(ids))];
        }
        if (!ids.length) { etat = { en_direct: false, video_id: '', raison: 'api_aucune_video' }; apiOk = true; }
        else {
          const r2 = $http.send({ url: site.urlEtats(cle, ids.slice(0, 50)), method: 'GET', timeout: 15 });
          if (r2.statusCode === 200) { etat = site.directApi(JSON.parse(toString(r2.body || []))); apiOk = true; }
          else $app.logger().warn('[siteDirect] API YouTube (videos)', 'statut', r2.statusCode);
        }
      } else {
        $app.logger().warn('[siteDirect] API YouTube (liste)', 'statut', r1.statusCode, 'reponse', toString(r1.body || []).slice(0, 200));
      }
    } catch (err) {
      $app.logger().warn('[siteDirect] API YouTube injoignable', 'erreur', String(err));
    }
  }
  try {
    if (apiOk) throw { apiOk: true }; // résultat de l'API : pas besoin de lire les pages
    const res = $http.send({
      url: 'https://www.youtube.com/@EgliseChay.fr-tv/live',
      method: 'GET',
      timeout: 15,
      // Évite la page de consentement européenne (sans cookie, YouTube ne renvoie pas la page de la vidéo).
      // Décembre 2026 : navigateur ordinaire (avec « ChaySite », YouTube renvoyait une page réduite, sans le direct).
      headers: {
        'Accept-Language': 'fr-FR,fr;q=0.9',
        Cookie: 'SOCS=CAI; CONSENT=YES+1',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    });
    if (res.statusCode !== 200) { $app.logger().warn('[siteDirect] YouTube a répondu', 'statut', res.statusCode); return; }
    etat = site.lireDirect(toString(res.body || []));
    // 1.4.15 : /live montre parfois le direct programmé au lieu du direct en cours : on regarde aussi « En direct ».
    if (!etat.en_direct) {
      try {
        const r2 = $http.send({ url: 'https://www.youtube.com/@EgliseChay.fr-tv/streams', method: 'GET', timeout: 15, headers: {
          'Accept-Language': 'fr-FR,fr;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+1',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        } });
        if (r2.statusCode === 200) {
          const e2 = site.lireDirectStreams(toString(r2.body || []));
          if (e2.en_direct) etat = e2;
        }
      } catch (_) { /* on garde l'état de /live */ }
    }
    // 1.4.16 : ni /live ni /streams : vidéos récentes du flux RSS de la chaîne, vérifiées une par une.
    if (!etat.en_direct) {
      try {
        const entetes = {
          'Accept-Language': 'fr-FR,fr;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+1',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        };
        const rf = $http.send({ url: `https://www.youtube.com/feeds/videos.xml?channel_id=${site.CHAINE_ID}`, method: 'GET', timeout: 15, headers: entetes });
        if (rf.statusCode === 200) {
          for (const id of site.lireFluxRecents(toString(rf.body || []), Date.now(), 12)) {
            const rv = $http.send({ url: `https://www.youtube.com/watch?v=${id}`, method: 'GET', timeout: 15, headers: entetes });
            if (rv.statusCode !== 200) continue;
            const e3 = site.lireDirect(toString(rv.body || []));
            if (e3.en_direct) { etat = Object.assign({}, e3, { raison: 'flux' }); break; }
          }
        }
      } catch (_) { /* on garde l'état précédent */ }
    }
    $app.logger().info('[siteDirect]', 'en_direct', etat.en_direct, 'video', etat.video_id, 'raison', etat.raison || '');
  } catch (err) {
    if (err && err.apiOk) {
      $app.logger().info('[siteDirect]', 'en_direct', etat.en_direct, 'video', etat.video_id, 'raison', etat.raison || '');
    } else {
      $app.logger().warn('[siteDirect] YouTube injoignable');
      return; // réseau indisponible : on garde le dernier état connu
    }
  }
  try {
    const valeur = JSON.stringify({ en_direct: etat.en_direct, video_id: etat.video_id, verifie: new Date().toISOString() });
    const existant = fn.findOne($app, 'SiteEtat', 'cle = {:c}', '', { c: 'direct' });
    if (existant) {
      existant.set('valeur', valeur);
      $app.save(existant);
    } else {
      $app.save(fn.newRecord($app, 'SiteEtat', { cle: 'direct', valeur }));
    }
  } catch (_) {
    $app.logger().error('[siteDirect] état non enregistré');
  }
});
