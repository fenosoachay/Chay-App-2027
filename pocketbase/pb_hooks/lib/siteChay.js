// Site public chay.fr (refonte 2026) : règles pures, testées dans Node (pocketbase/tests/site-chay.test.mjs).
// Utilisé par pb_hooks/site_chay.pb.js. Aucune dépendance PocketBase ici.

const MAX = { nom: 100, email: 200, sujet: 100, message: 5000 };
const SUJETS = ['Demande de prière', 'Question', 'Témoignage', 'Association Chay', 'Autre'];
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[A-Za-z]{2,}$/;
// Délai minimum entre l'ouverture de la page et l'envoi : un robot remplit le formulaire instantanément.
const DELAI_MIN_MS = 3000;
// Au plus 3 messages par adresse IP par heure, et 5 par adresse e-mail par jour.
const PAR_IP_HEURE = 3;
const PAR_EMAIL_JOUR = 5;

const propre = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max + 1) : '');

/**
 * Formulaire « Nous contacter » du site.
 * Renvoie { erreur } (message à afficher) ou { robot: true } (envoi silencieusement ignoré) ou { valeurs }.
 */
function lireContact(body) {
  const b = body && typeof body === 'object' ? body : {};
  // Champ piège invisible pour les humains : rempli = robot. On répond « envoyé » sans rien enregistrer.
  if (propre(b.site_web, 500)) return { robot: true };
  const t = Number(b.t);
  if (!Number.isFinite(t) || t < DELAI_MIN_MS) return { robot: true };
  const nom = propre(b.nom, MAX.nom);
  const email = propre(b.email, MAX.email);
  const sujet = propre(b.sujet, MAX.sujet);
  const message = propre(b.message, MAX.message);
  if (!nom) return { erreur: 'Indiquez votre nom.' };
  if (nom.length > MAX.nom) return { erreur: 'Nom trop long.' };
  if (!email || email.length > MAX.email || !EMAIL_RE.test(email)) return { erreur: 'Adresse e-mail invalide.' };
  if (!message) return { erreur: 'Écrivez votre message.' };
  if (message.length > MAX.message) return { erreur: 'Message trop long (5 000 caractères au plus).' };
  return { valeurs: { nom, email: email.toLowerCase(), sujet: SUJETS.includes(sujet) ? sujet : 'Autre', message } };
}

/** Notification des admins pour un message du site. */
function notificationMessage(id, nom, sujet) {
  return {
    title: '✉️ Nouveau message du site',
    body: `${nom} : ${sujet}`.slice(0, 180),
    route: '/admin/messages',
    notification_id: `message_site_${id}`,
  };
}

/** Identifiant d'une vidéo YouTube (11 caractères) à partir d'un lien ou de l'identifiant lui-même ; '' sinon. */
function idYoutube(lien) {
  const s = String(lien || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#/].*)?$/);
  return m ? m[1] : '';
}

/** Titre renvoyé par l'oEmbed YouTube (JSON), borné ; '' si absent. */
function titreOembed(json) {
  try {
    const o = typeof json === 'string' ? JSON.parse(json) : json;
    return typeof o?.title === 'string' ? o.title.trim().slice(0, 200) : '';
  } catch (_) {
    return '';
  }
}

/**
 * Page https://www.youtube.com/@chaine/live : en direct si la page est celle d'une vidéo (lien canonique « watch?v= »)
 * ET que YouTube la marque « isLiveNow ». Renvoie { en_direct, video_id }.
 */
// Décembre 2026 : lecture plus tolérante (le direct n'était jamais détecté). YouTube ne renvoie pas toujours la
// même page : lien canonique écrit autrement (guillemets, ordre des attributs, m.youtube.com), « isLiveNow » ou
// seulement « isLive » dans videoDetails, balise itemprop isLiveBroadcast sans date de fin, ou page de
// consentement (aucune donnée). raison : pourquoi ce n'est pas « en direct » (journal du serveur).
function lireDirect(html) {
  const s = String(html || '');
  if (!s) return { en_direct: false, video_id: '', raison: 'page_vide' };
  if (/consent\.youtube\.com|before you continue to youtube|avant d'accéder à youtube/i.test(s) && !/videoDetails/.test(s)) {
    return { en_direct: false, video_id: '', raison: 'consentement' };
  }
  const id = (() => {
    const can = s.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']https:\/\/(?:www\.|m\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/)
      || s.match(/<link[^>]+href=["']https:\/\/(?:www\.|m\.)?youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})["'][^>]+rel=["']canonical["']/);
    if (can) return can[1];
    const vd = s.match(/"videoDetails"\s*:\s*\{\s*"videoId"\s*:\s*"([A-Za-z0-9_-]{11})"/);
    if (vd) return vd[1];
    const og = s.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})/);
    return og ? og[1] : '';
  })();
  // 1.4.15 : un direct seulement PROGRAMMÉ (« à venir ») n'est pas en direct : YouTube le montre sur /live avec
  // isLiveBroadcast mais aussi isUpcoming / upcomingEventData / isLiveNow:false.
  const aVenir = /"isUpcoming"\s*:\s*true/.test(s) || /"upcomingEventData"/.test(s) || /LIVE_STREAM_OFFLINE/.test(s);
  const maintenant = /"isLiveNow"\s*:\s*true/.test(s);
  const live = maintenant || (!aVenir && !/"isLiveNow"\s*:\s*false/.test(s) && (
    (/"isLive"\s*:\s*true/.test(s) && /"isLiveContent"\s*:\s*true/.test(s))
    || (/itemprop=["']isLiveBroadcast["'][^>]*content=["']True["']/i.test(s) && !/itemprop=["']endDate["']/i.test(s))));
  if (id && live) return { en_direct: true, video_id: id, raison: '' };
  return { en_direct: false, video_id: '', raison: !id ? 'pas_de_video' : aVenir ? 'a_venir' : 'pas_en_direct' };
}

/**
 * 1.4.15 : page https://www.youtube.com/@chaine/streams : la vidéo marquée « EN DIRECT » (badge LIVE_NOW ou
 * vignette « LIVE »), s'il y en a une. Sert quand /live montre un direct programmé au lieu du direct en cours.
 */
function lireDirectStreams(html) {
  const s = String(html || '');
  const morceaux = s.split(/"videoRenderer"\s*:\s*\{\s*"videoId"\s*:\s*"/).slice(1);
  for (const m of morceaux) {
    const id = (m.match(/^([A-Za-z0-9_-]{11})"/) || [])[1];
    if (!id) continue;
    const bloc = m.slice(0, 8000);
    if (/BADGE_STYLE_TYPE_LIVE_NOW/.test(bloc) || /"style"\s*:\s*"LIVE"/.test(bloc)) {
      if (/"upcomingEventData"/.test(bloc)) continue;
      return { en_direct: true, video_id: id, raison: '' };
    }
  }
  return { en_direct: false, video_id: '', raison: 'pas_en_direct' };
}

/**
 * Avant l'enregistrement d'un culte (hook SiteCulte) : lien vérifié, youtube_id rempli, titre repris de YouTube
 * s'il est vide. Utilise les objets globaux de PocketBase ($http, BadRequestError, toString, $app).
 */
function preparerCulte(e) {
  const r = e.record;
  const id = idYoutube(r.getString('youtube_url'));
  if (!id) throw new BadRequestError('Lien YouTube invalide. Collez le lien de la vidéo (https://www.youtube.com/watch?v=…).');
  r.set('youtube_id', id);
  if (!r.getString('titre').trim()) {
    try {
      const res = $http.send({
        url: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`,
        method: 'GET',
        timeout: 8,
      });
      if (res.statusCode === 200) r.set('titre', titreOembed(toString(res.body || [])));
    } catch (_) {
      $app.logger().warn('[siteCulte] titre YouTube indisponible', 'video', id);
    }
  }
  return e.next();
}

/** Dernier dimanche d'un mois (UTC), à 01:00 UTC : changement d'heure européen. */
function dernierDimanche(annee, mois) {
  const d = new Date(Date.UTC(annee, mois + 1, 0, 1));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.getTime();
}
/** Date du jour à Paris (AAAA-MM-JJ), heure d'été comprise. */
function jourParis(ms) {
  const annee = new Date(ms).getUTCFullYear();
  const ete = ms >= dernierDimanche(annee, 2) && ms < dernierDimanche(annee, 9);
  return new Date(ms + (ete ? 2 : 1) * 3600 * 1000).toISOString().slice(0, 10);
}

/**
 * 1.4.16 : flux RSS de la chaîne (https://www.youtube.com/feeds/videos.xml?channel_id=…) : identifiants des vidéos
 * publiées depuis moins de `heures` heures, les plus récentes d'abord (3 au plus). Un direct y paraît dès qu'il
 * commence, même quand /live et /streams ne le montrent pas (constaté le 10 décembre 2026 : direct lancé depuis un
 * téléphone, jamais vu sur /live). Chaque vidéo est ensuite vérifiée sur sa propre page (lireDirect).
 */
function lireFluxRecents(xml, maintenantMs, heures) {
  const s = String(xml || '');
  const limite = maintenantMs - (heures || 12) * 3600 * 1000;
  const ids = [];
  for (const entree of s.split(/<entry\b/).slice(1)) {
    const id = (entree.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/) || [])[1];
    const pub = Date.parse((entree.match(/<published>([^<]+)<\/published>/) || [])[1] || '');
    if (id && Number.isFinite(pub) && pub >= limite) ids.push({ id, pub });
  }
  return ids.sort((a, b) => b.pub - a.pub).slice(0, 3).map((x) => x.id);
}

/** Chaîne YouTube de l'église (@EgliseChay.fr-tv). */
const CHAINE_ID = 'UC38fg_8mE_wqFh0_F4KvU-A';

// 1.4.18 : API officielle YouTube (clé YOUTUBE_API_KEY dans /etc/chay/pocketbase.env). Plus de page à déchiffrer :
// les dernières vidéos de la chaîne (liste « uploads », 1 unité), puis leur état (1 unité) : « live » = en direct.
// Environ 1 500 unités par jour sur 10 000 gratuites. Sans clé, ou si l'API ne répond pas : l'ancienne méthode.
const API_YT = 'https://www.googleapis.com/youtube/v3';
/** Liste « uploads » de la chaîne : son identifiant commence par UU au lieu de UC. */
const listeUploads = (chaineId) => `UU${String(chaineId).slice(2)}`;
const urlDernieres = (cle, chaineId, n) => `${API_YT}/playlistItems?part=contentDetails&maxResults=${n || 5}&playlistId=${listeUploads(chaineId)}&key=${encodeURIComponent(cle)}`;
const urlEtats = (cle, ids) => `${API_YT}/videos?part=snippet,liveStreamingDetails&id=${ids.join(',')}&key=${encodeURIComponent(cle)}`;
const urlRechercheDirect = (cle, chaineId) => `${API_YT}/search?part=id&channelId=${chaineId}&eventType=live&type=video&maxResults=1&key=${encodeURIComponent(cle)}`;

/** Identifiants des vidéos d'une réponse playlistItems (ou search). */
function idsApi(json) {
  const items = (json && json.items) || [];
  return items.map((it) => (it.contentDetails && it.contentDetails.videoId) || (it.id && it.id.videoId) || (it.snippet && it.snippet.resourceId && it.snippet.resourceId.videoId) || '')
    .filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id));
}

/** Réponse videos.list -> { en_direct, video_id, raison } : en direct = « live » et pas encore terminé. */
function directApi(json) {
  for (const it of (json && json.items) || []) {
    const live = it.snippet && it.snippet.liveBroadcastContent === 'live';
    const fini = it.liveStreamingDetails && it.liveStreamingDetails.actualEndTime;
    if (live && !fini && /^[A-Za-z0-9_-]{11}$/.test(it.id || '')) return { en_direct: true, video_id: it.id, raison: 'api' };
  }
  return { en_direct: false, video_id: '', raison: 'api_pas_en_direct' };
}

module.exports = { lireDirectStreams, lireFluxRecents, CHAINE_ID,
  listeUploads, urlDernieres, urlEtats, urlRechercheDirect, idsApi, directApi,
  jourParis,
  preparerCulte,
  lireContact, notificationMessage, idYoutube, titreOembed, lireDirect,
  SUJETS, DELAI_MIN_MS, PAR_IP_HEURE, PAR_EMAIL_JOUR, MAX,
};
