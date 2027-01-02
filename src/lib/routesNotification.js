// Écran précis ouvert au clic sur une notification : push Android, push navigateur (public/sw.js) et cloche.
// Mêmes règles que pocketbase/pb_hooks/lib/cibles.js (test de parité dans routesNotification.test.js).

const ROUTE_RE = /^\/[A-Za-z0-9\-._~/?=&%]*$/;
const ROUTE_MAX = 200;
const PISTES = { MusicTrack: "music", Sermon: "sermons", Video: "films" };

const q = (v) => encodeURIComponent(String(v));
export const routeValide = (r) =>
  typeof r === "string" && r.length <= ROUTE_MAX && ROUTE_RE.test(r) && r.indexOf("//") !== 0;

/** Contenu publié (collection Content) -> écran de la ressource elle-même. */
export function routeContenu(c) {
  if (!c) return "/media";
  const type = c.resource_type || "";
  const id = c.resource_id || "";
  if (id && PISTES[type]) {
    return `/media?cat=${PISTES[type]}${c.playlist_id ? `&playlist=${q(c.playlist_id)}` : ""}&track=${q(id)}`;
  }
  if (id && type === "VideoEnfant") return `/kids?vue=videos${c.playlist_id ? `&playlist=${q(c.playlist_id)}` : ""}&track=${q(id)}`;
  if (id && type === "YouTubeVideo") return `/media?cat=youtube&video=${q(id)}`;
  if (id && type === "Article") return `/media?cat=articles&article=${q(id)}`;
  if (id && type === "GalleryImage") return `/media?cat=gallery&image=${q(id)}`;
  if (id && type === "Paroles") return `/media?cat=paroles&parole=${q(id)}`;
  if (id && type === "Verset") return `/media?cat=verset&verset=${q(id)}`;
  if (id && type === "Announcement") return `/?annonce=${q(id)}`;
  if (id && type === "CoupDeCoeur") return `/?coeur=${q(id)}`; // 1.4.8 : accueil › Coup de cœur, qui brille
  // 1.4.15 : fonds d'écran, coloriages, mots croisés et question logique ont aussi leur notification.
  if (type === "Wallpaper") return id ? `/media?cat=fonds&fond=${q(id)}` : "/media?cat=fonds"; // 1.4.16 : le fond visé s'ouvre et brille
  // 1.4.17 : le coloriage visé brille ; la page des mots croisés brille ; livres recommandés.
  if (type === "Coloriage") return id ? `/kids?vue=jeux&jeu=coloriage&coloriage=${q(id)}` : "/kids?vue=jeux&jeu=coloriage";
  if (type === "MotCroise") return "/mots-croises?notif=1";
  if (type === "Livre") return id ? `/media?cat=livres&livre=${q(id)}` : "/media?cat=livres";
  if (type === "QuestionLogique") return "/?question=1";
  return c.id ? `/?contenu=${q(c.id)}` : "/media";
}

/** Route connue sans rien charger ; null pour « content » (il faut la ligne Content). */
export function routeCible(type, id) {
  switch (type) {
    case "message": return id ? `/messages?c=${q(id)}` : "/messages";
    case "community": return "/community";
    case "daily_verse": return id ? `/?verset=${q(id)}` : "/";
    case "announcement": return id ? `/?annonce=${q(id)}` : "/";
    case "theme_request":
    case "theme_answer": return "/requests?tab=theme";
    case "prayer": return "/requests?tab=my-prayers";
    case "app_update": return "/?apropos=1";
    case "signalement": return "/admin/signalements";
    case "message_site": return "/admin/messages";
    case "priere_nouvelle": return "/requests?tab=prayer";
    case "mission_request": return "/admin/missions";
    case "donation_request": return "/admin/donations";
    case "inscription": return "/admin/inscriptions"; // 1.4.20 : inscription à valider
    case "nouveau_membre": return id ? `/admin/membres?membre=${q(id)}` : "/admin/membres";
    case "journal": return id ? `/profile/${q(id)}` : "/"; // 1.4.26 : id = l'auteur du journal
    case "defi": return id ? `/jeux-en-ligne?defi=${q(id)}` : "/jeux-en-ligne"; // 1.4.38 : « X vous défie »
    case "content": return null;
    default: return "/";
  }
}

/** 1.4.35 : route d"un fil de commentaires d"après sa clé : « gallery:<photo> », « video:<vidéo> », sinon une publication. */
export function routeCleCommentaire(cle) {
  const k = String(cle || "");
  const m = /^(gallery|video):([A-Za-z0-9_-]{1,64})$/.exec(k);
  if (m && m[1] === "gallery") return `/media?cat=gallery&image=${encodeURIComponent(m[2])}`;
  if (m && m[1] === "video") return `/media?cat=films&track=${encodeURIComponent(m[2])}`;
  return "/community";
}

/** Notification de la cloche (UserNotification) -> { target_type, target_id } du push équivalent. */
export function cibleCloche(n) {
  if (!n) return { target_type: "", target_id: "" };
  const t = n.type || "";
  const ct = n.content_type || "";
  if (t === "message" || ct === "message") return { target_type: "message", target_id: n.content_id || "" };
  if (t === "new_content") return { target_type: "content", target_id: n.content_id || "" };
  if (t === "daily_verse" || ct === "devotional") return { target_type: "daily_verse", target_id: n.content_id || "" };
  if (t === "announcement" || ct === "announcement") return { target_type: "announcement", target_id: n.content_id || "" };
  if (ct === "prayer" || t.indexOf("prayer") === 0) return { target_type: "prayer", target_id: n.content_id || "" };
  if (t === "theme_request" || t === "theme_answer") return { target_type: t, target_id: n.content_id || "" };
  // 1.4.35 : mention dans un commentaire de photo ou de vidéo : on ouvre la photo / la vidéo.
  if (t === "comment" && /^(gallery|video):/.test(n.post_id || "")) return { target_type: "content", target_id: "", route: routeCleCommentaire(n.post_id) };
  if (t === "like" || t === "comment" || t === "community_post") return { target_type: "community", target_id: n.post_id || "" };
  // 1.4.26 : « X a publié dans son journal » -> son profil, sur la publication.
  if (t === "journal") return { target_type: "journal", target_id: n.actor_id || "", route: n.actor_id ? `/profile/${encodeURIComponent(n.actor_id)}?publication=${encodeURIComponent(n.content_id || "")}` : undefined };
  return { target_type: t, target_id: n.content_id || "" };
}

/**
 * Route d'une notification (données du push, ou cibleCloche(n)). `chargerContenu(id)` charge la ligne
 * Content quand il faut la lire (anciens push sans `route`, file de reprise, cloche) ; en cas d'échec,
 * Multimédia s'ouvre.
 */
export async function routeNotification(data, chargerContenu) {
  const d = data || {};
  if (routeValide(d.route)) return d.route;
  const connue = routeCible(d.target_type, d.target_id);
  if (connue) return connue;
  if (!d.target_id || typeof chargerContenu !== "function") return "/media";
  try {
    return routeContenu(await chargerContenu(d.target_id));
  } catch {
    return "/media";
  }
}

/**
 * Cloche : les messages privés n'y figurent plus (seul le push reste). Les anciennes notifications
 * « X vous a envoyé un message » restent en base mais ne sont plus affichées ni comptées.
 */
export const visibleDansCloche = (n) => Boolean(n) && n.type !== "message" && n.content_type !== "message";
