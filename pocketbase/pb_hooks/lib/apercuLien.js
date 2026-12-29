// 1.4.10 : aperçu d'un lien partagé (messages, publications) : titre, résumé et image lus dans la page
// (balises Open Graph / Twitter, sinon <title> et <meta name="description">). Fonctions pures, testées.

const MAX_URL = 2000;

/** Adresse acceptée (http/https publique) ou '' : jamais localhost, adresses privées ni ports exotiques. */
function urlAutorisee(brut) {
  const s = String(brut || '').trim();
  if (!s || s.length > MAX_URL) return '';
  const m = s.match(/^(https?):\/\/([^/?#:@\s]+)(?::(\d+))?([/?#][^\s]*)?$/i);
  if (!m) return '';
  const hote = m[2].toLowerCase();
  const port = m[3];
  if (port && port !== '80' && port !== '443') return '';
  if (hote === 'localhost' || hote.endsWith('.localhost') || hote.endsWith('.local') || hote.endsWith('.internal')) return '';
  if (hote.indexOf('.') === -1) return '';
  const ip = hote.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ip) {
    const [a, b] = [Number(ip[1]), Number(ip[2])];
    if (a === 10 || a === 127 || a === 0 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return '';
  }
  if (hote.startsWith('[')) return '';
  return `${m[1].toLowerCase()}://${hote}${port ? `:${port}` : ''}${m[4] || ''}`;
}

const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
function decoder(t) {
  return String(t || '')
    .replace(/&#(\d+);/g, (_, n) => { const c = Number(n); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { const c = parseInt(h, 16); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ''; })
    .replace(/&([a-z0-9#]+);/gi, (x, n) => (ENTITES[n.toLowerCase()] !== undefined ? ENTITES[n.toLowerCase()] : x))
    .replace(/\s+/g, ' ')
    .trim();
}

function attribut(balise, nom) {
  const m = balise.match(new RegExp(`\\s${nom}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? (m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4]) : '';
}

/** Lit les balises meta d'une page HTML. `base` : adresse de la page (pour les images en chemin relatif). */
function lireApercu(html, base) {
  const h = String(html || '').slice(0, 300000);
  const metas = {};
  for (const balise of h.match(/<meta\b[^>]*>/gi) || []) {
    const cle = (attribut(balise, 'property') || attribut(balise, 'name')).toLowerCase();
    const val = attribut(balise, 'content');
    if (cle && val && metas[cle] === undefined) metas[cle] = val;
  }
  const titreBalise = (h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  const titre = decoder(metas['og:title'] || metas['twitter:title'] || titreBalise).slice(0, 200);
  const description = decoder(metas['og:description'] || metas['twitter:description'] || metas.description).slice(0, 300);
  let image = decoder(metas['og:image'] || metas['og:image:url'] || metas['twitter:image'] || '');
  if (image && base) {
    if (image.startsWith('//')) image = `https:${image}`;
    else if (image.startsWith('/')) image = base.replace(/^(https?:\/\/[^/]+).*$/i, '$1') + image;
    else if (!/^https?:\/\//i.test(image)) image = '';
  }
  if (image && !/^https:\/\//i.test(image)) image = image.replace(/^http:\/\//i, 'https://');
  const site = decoder(metas['og:site_name'] || '').slice(0, 80);
  const domaine = String(base || '').replace(/^https?:\/\/(www\.)?([^/:?#]+).*$/i, '$2');
  return { titre, description, image: image.length <= MAX_URL ? image : '', site, domaine };
}

// 1.4.34 : sites qui refusent souvent la lecture de leur page par un serveur (YouTube : page de consentement ou
// « êtes-vous un robot ») mais proposent l'oEmbed, leur service officiel d'aperçu (titre, auteur, miniature).
const OEMBED = [
  { re: /^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//i, point: 'https://www.youtube.com/oembed?format=json&url=', site: 'YouTube' },
  { re: /^https?:\/\/((www|player)\.)?vimeo\.com\//i, point: 'https://vimeo.com/api/oembed.json?url=', site: 'Vimeo' },
  { re: /^https?:\/\/((www|vm|m)\.)?tiktok\.com\//i, point: 'https://www.tiktok.com/oembed?url=', site: 'TikTok' },
  { re: /^https?:\/\/(open\.)?spotify\.com\//i, point: 'https://open.spotify.com/oembed?url=', site: 'Spotify' },
  { re: /^https?:\/\/((www|m)\.)?soundcloud\.com\//i, point: 'https://soundcloud.com/oembed?format=json&url=', site: 'SoundCloud' },
  { re: /^https?:\/\/((www)\.)?(dailymotion\.com|dai\.ly)\//i, point: 'https://www.dailymotion.com/services/oembed?format=json&url=', site: 'Dailymotion' },
];

/** Adresse oEmbed pour ce lien, ou '' (site sans oEmbed connu). */
function adresseOembed(url) {
  const o = OEMBED.find((x) => x.re.test(String(url || '')));
  return o ? o.point + encodeURIComponent(url) : '';
}

/** Identifiant d'une vidéo YouTube (watch, youtu.be, shorts, live, embed), ou ''. */
function idYoutube(url) {
  const u = String(url || '');
  let m = u.match(/^https?:\/\/youtu\.be\/([A-Za-z0-9_-]{6,20})/i);
  if (m) return m[1];
  m = u.match(/^https?:\/\/((www|m|music)\.)?youtube\.com\/(shorts|live|embed)\/([A-Za-z0-9_-]{6,20})/i);
  if (m) return m[4];
  m = u.match(/^https?:\/\/((www|m|music)\.)?youtube\.com\/watch\?(.*&)?v=([A-Za-z0-9_-]{6,20})/i);
  return m ? m[4] : '';
}

/** Aperçu tiré d'une réponse oEmbed (JSON), au même format que lireApercu. */
function lireOembed(json, url) {
  let d = json;
  if (typeof json === 'string') { try { d = JSON.parse(json); } catch (_) { d = null; } }
  const o = OEMBED.find((x) => x.re.test(String(url || '')));
  const yt = idYoutube(url);
  const titre = decoder(d && d.title).slice(0, 200);
  const description = decoder(d && d.author_name).slice(0, 300);
  let image = String((d && d.thumbnail_url) || '');
  if (!/^https:\/\//i.test(image)) image = image.replace(/^http:\/\//i, 'https://');
  if (!/^https:\/\//i.test(image)) image = '';
  if (!image && yt) image = `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
  const domaine = String(url || '').replace(/^https?:\/\/(www\.)?([^/:?#]+).*$/i, '$2');
  return { titre, description, image: image.length <= MAX_URL ? image : '', site: decoder((d && d.provider_name) || (o && o.site) || '').slice(0, 80), domaine };
}

module.exports = { urlAutorisee, lireApercu, adresseOembed, idYoutube, lireOembed };
