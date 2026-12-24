// Téléversements (bloc 4) : constantes, stockage R2 (S3 multipart signé SigV4), sessions,
// morceaux sur disque (upload_chunk) et nettoyages. Chargé dans les handlers par
// require(`${__hooks}/lib/televersement.js`) (les handlers PocketBase sont isolés).
//
// Configuration R2 : variables d'environnement du processus PocketBase (jamais dans le dépôt) :
//   R2_ENDPOINT          https://<compte>.r2.cloudflarestorage.com   (bac à sable : http://127.0.0.1:9000)
//   R2_BUCKET            nom du bucket
//   R2_ACCESS_KEY_ID     clé d'accès (jeton API R2 limité à ce bucket)
//   R2_SECRET_ACCESS_KEY secret
//   R2_REGION            auto (R2)
//   R2_PUBLIC_BASE_URL   adresse publique de lecture (domaine du bucket), sans « / » final
//   R2_PREFIX            préfixe des clés (défaut : videos)
//   R2_ACL               ACL posée sur chaque nouvel objet (vide pour R2) ; « public-read » pour l'Object Storage
//                        OVHcloud (S3), où les objets sont privés par défaut et où les « bucket policies » n'existent pas
//                        encore : sans elle, les membres ne pourraient pas lire les vidéos.
//   Object Storage OVHcloud : R2_ENDPOINT https://s3.gra.io.cloud.ovh.net, R2_REGION gra,
//                        R2_PUBLIC_BASE_URL https://<bucket>.s3.gra.io.cloud.ovh.net, R2_ACL public-read.
// Adresse publique de PocketBase pour les fichiers assemblés : CHAY_PUBLIC_URL (sinon l'hôte de la requête).

const fnLib = require(`${__hooks}/lib/fn.js`);
const sigv4 = require(`${__hooks}/lib/sigv4.js`);

const HttpError = fnLib.HttpError;
const MIO = 1024 * 1024;
const CHUNK_SIZE = 8 * MIO; // identique à src/lib/upload.js (CHUNK_SIZE)
const MAX_CHUNKED_BYTES = 100 * MIO; // upload_chunk : jusqu'à 100 Mo (au-delà : R2)
const MAX_VIDEO_BYTES = 5 * 1024 * MIO; // R2 : 5 Go
// Fichiers de plus de 100 Mo qui ne sont pas des vidéos : R2 aussi. Avant la 1.3.6, un mp3 de plus de 100 Mo
// partait vers R2 et recevait 415 « Seules les vidéos… » (échec des gros mp3 de prédication). Plafonds :
const MAX_AUDIO_BYTES = 1024 * MIO; // audio : 1 Go
const MAX_IMAGE_BYTES = 200 * MIO; // image (fonds d'écran) : 200 Mo
const PART_SIZE = 8 * MIO; // R2 : parts de 8 Mo (minimum S3 : 5 Mo sauf la dernière)
const MIN_PART = 5 * MIO;
const MAX_PARTS = 10000;
const SESSION_TTL_MS = 24 * 3600 * 1000;
const PRESIGN_TTL_SEC = 900;
// Vidéos acceptées (1.3.25 : tous les formats courants). mp4, m4v, mov, webm, mkv et 3gp se lisent sur les téléphones ;
// avi, wmv, flv, mpeg et ts sont acceptés mais ne se lisent pas partout (l'admin en est averti à l'envoi).
const VIDEO_EXT = ['mp4', 'm4v', 'mov', 'webm', 'mkv', '3gp', '3g2', 'avi', 'wmv', 'asf', 'flv', 'mpeg', 'mpg', 'ts', 'mts', 'm2ts'];
const VIDEO_TYPES = {
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska',
  '3gp': 'video/3gpp', '3g2': 'video/3gpp2', avi: 'video/x-msvideo', wmv: 'video/x-ms-wmv', asf: 'video/x-ms-asf',
  flv: 'video/x-flv', mpeg: 'video/mpeg', mpg: 'video/mpeg', ts: 'video/mp2t', mts: 'video/mp2t', m2ts: 'video/mp2t',
};
// Audio et images (1.3.25 : tous les formats courants ; wma, amr et aiff ne se lisent pas sur tous les téléphones).
const AUDIO_TYPES = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', m4b: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg',
  opus: 'audio/ogg', flac: 'audio/flac', wma: 'audio/x-ms-wma', amr: 'audio/amr', aiff: 'audio/aiff', aif: 'audio/aiff',
  '3ga': 'audio/3gpp', mka: 'audio/x-matroska', weba: 'audio/webm', ac3: 'audio/ac3', mp2: 'audio/mpeg', caf: 'audio/x-caf',
};
const IMAGE_TYPES = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic',
  heif: 'image/heif', avif: 'image/avif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
};
const SESSIONS = 'UploadSession';
const FILE_COLLECTIONS = ['Fichier', 'FichierAdmin'];
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

// ── Dates et noms ────────────────────────────────────────────────────────────

/** Date PocketBase ("AAAA-MM-JJ HH:MM:SS.sssZ") à `offsetMs` de maintenant. */
const pbDate = (offsetMs) => new Date(Date.now() + (offsetMs || 0)).toISOString().replace('T', ' ');

/** Extension sûre (minuscules, 1 à 5 caractères alphanumériques) ou `fallback`. */
function extensionOf(name, fallback) {
  const m = /\.([A-Za-z0-9]{1,5})$/.exec(String(name || ''));
  return m ? m[1].toLowerCase() : fallback;
}

/** Politique : toutes les vidéos vont sur R2 (initMultipartUpload), jamais dans le stockage de PocketBase. */
const VIDEO_REFUSED = 'Les vidéos sont envoyées vers le stockage vidéo (R2), pas dans PocketBase';
const isVideoName = (name) => VIDEO_EXT.indexOf(extensionOf(name, '')) >= 0;

/** Nom de fichier imprévisible (le nom d'origine n'est pas conservé). */
function randomFileName(originalName, fallbackExt) {
  return `f_${$security.randomStringWithAlphabet(20, ALPHABET)}.${extensionOf(originalName, fallbackExt || 'bin')}`;
}

/** Slug ASCII d'un nom de fichier (sans extension), pour une clé R2 lisible. */
function slug(name) {
  let s = String(name || '').replace(/\.[A-Za-z0-9]{1,5}$/, '');
  try { s = s.normalize('NFD').replace(/[̀-ͯ]/g, ''); } catch (_) { /* normalize indisponible */ }
  s = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return s || 'video';
}

// ── Configuration ────────────────────────────────────────────────────────────

/** Configuration R2 depuis l'environnement, ou null si incomplète. */
function r2Config() {
  const endpoint = String($os.getenv('R2_ENDPOINT') || '').replace(/\/+$/, '');
  const cfg = {
    endpoint,
    bucket: $os.getenv('R2_BUCKET') || '',
    accessKeyId: $os.getenv('R2_ACCESS_KEY_ID') || '',
    secretAccessKey: $os.getenv('R2_SECRET_ACCESS_KEY') || '',
    region: $os.getenv('R2_REGION') || 'auto',
    publicBaseUrl: String($os.getenv('R2_PUBLIC_BASE_URL') || '').replace(/\/+$/, ''),
    prefix: String($os.getenv('R2_PREFIX') || 'videos').replace(/^\/+|\/+$/g, ''),
    // ACL « prédéfinie » S3 seulement (lettres et tirets) ; vide : aucune en-tête envoyée (R2).
    acl: /^[a-z-]{1,40}$/.test(String($os.getenv('R2_ACL') || '')) ? String($os.getenv('R2_ACL')) : '',
  };
  const m = /^(https?:)\/\/([^/]+)$/.exec(endpoint);
  if (!m || !cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.publicBaseUrl) return null;
  cfg.protocol = m[1];
  cfg.host = m[2];
  return cfg;
}

function requireR2() {
  const cfg = r2Config();
  if (!cfg) throw new HttpError(500, 'Stockage vidéo (R2) non configuré sur le serveur');
  return cfg;
}

/** Adresse publique de PocketBase (CHAY_PUBLIC_URL, sinon schéma + hôte de la requête). */
function publicBaseUrl(e) {
  const env = String($os.getenv('CHAY_PUBLIC_URL') || '').replace(/\/+$/, '');
  if (env) return env;
  const req = e.request;
  return `${req.tls ? 'https' : 'http'}://${req.host}`;
}

/** Adresse publique d'un fichier PocketBase (même forme que pb.files.getURL du SDK). */
function fileUrl(base, record, fieldName) {
  return `${base}/api/files/${record.collection().id}/${record.id}/${encodeURIComponent(record.getString(fieldName || 'fichier'))}`;
}

/** Adresse publique d'un objet R2. */
function objectUrl(cfg, key) {
  return `${cfg.publicBaseUrl}/${key.split('/').map((s) => encodeURIComponent(s)).join('/')}`;
}

// ── Requêtes S3 signées (serveur -> R2) ──────────────────────────────────────

/** Requête signée (en-tête Authorization). Renvoie { status, text, bytes }. */
function s3(cfg, method, key, query, body, headers, timeoutSec) {
  const path = `/${cfg.bucket}${key ? `/${key}` : ''}`;
  const signed = sigv4.signHeaders({
    method, host: cfg.host, path, query: query || {}, body: body || '', headers: headers || {},
    accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: 's3',
  });
  const qs = sigv4.canonicalQuery(query || {});
  const res = $http.send({
    url: `${cfg.protocol}//${cfg.host}${sigv4.uriEncode(path, true)}${qs ? `?${qs}` : ''}`,
    method,
    body: body || '',
    headers: signed,
    timeout: timeoutSec || 60,
  });
  const bytes = res.body || [];
  return { status: res.statusCode, text: toString(bytes), bytes, headers: res.headers || {} };
}

const xmlValue = (xml, tag) => {
  const m = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml || '');
  return m ? m[1] : '';
};
const xmlUnescape = (s) => String(s).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const xmlEscape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function s3Fail(what, res) {
  $app.logger().error('[r2] échec', 'operation', what, 'status', res.status, 'code', xmlValue(res.text, 'Code'));
  return new HttpError(502, `Stockage vidéo : échec de ${what} (HTTP ${res.status})`);
}

function createMultipart(cfg, key, contentType) {
  const headers = contentType ? { 'content-type': contentType } : {};
  if (cfg.acl) headers['x-amz-acl'] = cfg.acl; // OVHcloud : objet lisible publiquement (voir R2_ACL)
  const res = s3(cfg, 'POST', key, { uploads: '' }, '', headers);
  const uploadId = xmlUnescape(xmlValue(res.text, 'UploadId'));
  if (res.status !== 200 || !uploadId) throw s3Fail('CreateMultipartUpload', res);
  return uploadId;
}

/** Parts déjà reçues par R2 : [{ partNumber, etag, size }] (null si l'upload n'existe plus). */
function listParts(cfg, key, uploadId) {
  const parts = [];
  let marker = '';
  for (let guard = 0; guard < 20; guard++) {
    const query = { uploadId, 'max-parts': '1000' };
    if (marker) query['part-number-marker'] = marker;
    const res = s3(cfg, 'GET', key, query);
    if (res.status === 404) return null;
    if (res.status !== 200) throw s3Fail('ListParts', res);
    const re = /<Part>([\s\S]*?)<\/Part>/g;
    let m;
    while ((m = re.exec(res.text))) {
      parts.push({
        partNumber: Number(xmlValue(m[1], 'PartNumber')),
        etag: xmlUnescape(xmlValue(m[1], 'ETag')).replace(/"/g, ''),
        size: Number(xmlValue(m[1], 'Size')),
      });
    }
    if (xmlValue(res.text, 'IsTruncated') !== 'true') break;
    marker = xmlValue(res.text, 'NextPartNumberMarker');
    if (!marker) break;
  }
  return parts;
}

function completeMultipart(cfg, key, uploadId, parts) {
  const xml = `<CompleteMultipartUpload>${parts.map((p) => `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>${xmlEscape(`"${p.etag}"`)}</ETag></Part>`).join('')}</CompleteMultipartUpload>`;
  const res = s3(cfg, 'POST', key, { uploadId }, xml, { 'content-type': 'application/xml' }, 300);
  if (res.status !== 200 || /<Error>/.test(res.text)) throw s3Fail('CompleteMultipartUpload', res);
}

function abortMultipart(cfg, key, uploadId) {
  const res = s3(cfg, 'DELETE', key, { uploadId });
  return res.status === 204 || res.status === 200 || res.status === 404;
}

/** Premiers octets de l'objet (Range) pour vérifier le type réel. */
/** 1.4.22 : taille de l'objet dans R2 (octets), ou -1 s'il n'existe pas. */
function objectSize(cfg, key) {
  const res = s3(cfg, 'HEAD', key);
  if (res.status === 404) return -1;
  if (res.status !== 200) throw s3Fail('HeadObject', res);
  const h = res.headers['Content-Length'] || res.headers['content-length'] || [];
  const n = Number(Array.isArray(h) ? h[0] : h);
  return Number.isFinite(n) ? n : -1;
}

function headBytes(cfg, key) {
  const res = s3(cfg, 'GET', key, {}, '', { range: 'bytes=0-63' });
  if (res.status !== 206 && res.status !== 200) throw s3Fail('lecture de contrôle', res);
  return res.bytes;
}

const commencePar = (bytes, sig, at) => sig.every((b, i) => bytes[(at || 0) + i] === b);
const FTYP = [0x66, 0x74, 0x79, 0x70];
const RIFF = [0x52, 0x49, 0x46, 0x46];

/**
 * Vrai si les premiers octets sont ceux d'une vidéo : ISO-BMFF « ftyp » (mp4, mov, m4v, 3gp), EBML (webm, mkv),
 * RIFF….AVI (avi), ASF (wmv), « FLV », MPEG-PS (00 00 01 BA / B3), MPEG-TS (0x47 tous les 188 octets, ou 192 en m2ts).
 */
function looksLikeVideo(bytes) {
  if (!bytes || bytes.length < 12) return false;
  return commencePar(bytes, FTYP, 4)
    || commencePar(bytes, [0x1a, 0x45, 0xdf, 0xa3])
    || (commencePar(bytes, RIFF) && commencePar(bytes, [0x41, 0x56, 0x49, 0x20], 8))
    || commencePar(bytes, [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11])
    || commencePar(bytes, [0x46, 0x4c, 0x56, 0x01])
    || commencePar(bytes, [0x00, 0x00, 0x01, 0xba])
    || commencePar(bytes, [0x00, 0x00, 0x01, 0xb3])
    || bytes[0] === 0x47
    || bytes[4] === 0x47;
}

/** Audio : mp3 (ID3 ou trame MPEG), AAC brut (ADTS), FLAC, Ogg / Opus, WAV, m4a (ISO-BMFF « ftyp »). */
function looksLikeAudio(bytes) {
  if (!bytes || bytes.length < 12) return false;
  return commencePar(bytes, [0x49, 0x44, 0x33]) // « ID3 »
    || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) // trame MPEG / ADTS
    || commencePar(bytes, [0x66, 0x4c, 0x61, 0x43]) // « fLaC »
    || commencePar(bytes, [0x4f, 0x67, 0x67, 0x53]) // « OggS »
    || (commencePar(bytes, RIFF) && commencePar(bytes, [0x57, 0x41, 0x56, 0x45], 8)) // « RIFF….WAVE »
    || commencePar(bytes, FTYP, 4)
    || commencePar(bytes, [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11]) // wma (ASF)
    || commencePar(bytes, [0x23, 0x21, 0x41, 0x4d, 0x52]) // « #!AMR »
    || (commencePar(bytes, [0x46, 0x4f, 0x52, 0x4d]) && (commencePar(bytes, [0x41, 0x49, 0x46, 0x46], 8) || commencePar(bytes, [0x41, 0x49, 0x46, 0x43], 8))) // aiff
    || commencePar(bytes, [0x1a, 0x45, 0xdf, 0xa3]) // mka / weba (EBML)
    || commencePar(bytes, [0x0b, 0x77]) // ac3
    || commencePar(bytes, [0x63, 0x61, 0x66, 0x66]); // « caff »
}

/** Image : JPEG, PNG, GIF, WebP, HEIC / AVIF (ISO-BMFF « ftyp »), BMP, TIFF. */
function looksLikeImage(bytes) {
  if (!bytes || bytes.length < 12) return false;
  return commencePar(bytes, [0xff, 0xd8, 0xff])
    || commencePar(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    || commencePar(bytes, [0x47, 0x49, 0x46, 0x38])
    || (commencePar(bytes, RIFF) && commencePar(bytes, [0x57, 0x45, 0x42, 0x50], 8))
    || commencePar(bytes, FTYP, 4)
    || commencePar(bytes, [0x42, 0x4d]) // « BM »
    || commencePar(bytes, [0x49, 0x49, 0x2a, 0x00]) || commencePar(bytes, [0x4d, 0x4d, 0x00, 0x2a]); // TIFF
}

const FAMILLES = {
  video: { types: VIDEO_TYPES, max: MAX_VIDEO_BYTES, maxTexte: '5 Go', controle: looksLikeVideo, nom: 'une vidéo' },
  audio: { types: AUDIO_TYPES, max: MAX_AUDIO_BYTES, maxTexte: '1 Go', controle: looksLikeAudio, nom: 'un fichier audio' },
  image: { types: IMAGE_TYPES, max: MAX_IMAGE_BYTES, maxTexte: '200 Mo', controle: looksLikeImage, nom: 'une image' },
};

/**
 * Famille d'un fichier envoyé vers R2, d'après son extension et le type annoncé par le navigateur :
 * { famille, ext, mime, max, maxTexte } ou null (refus 415). Un type annoncé d'une autre famille est refusé ;
 * un type vide ou « application/octet-stream » (certains Android) est accepté : le contenu est contrôlé à la fin.
 */
function familleR2(fileName, fileType) {
  const ext = extensionOf(fileName, '');
  const type = String(fileType || '').toLowerCase();
  for (const famille of Object.keys(FAMILLES)) {
    const f = FAMILLES[famille];
    if (!f.types[ext]) continue;
    if (type && type !== 'application/octet-stream' && type.indexOf(`${famille}/`) !== 0) return null;
    return { famille, ext, mime: f.types[ext], max: f.max, maxTexte: f.maxTexte, nom: f.nom };
  }
  return null;
}

// ── Pièces jointes des messages (1.3.35) ─────────────────────────────────────
// Tout membre peut joindre à un message : message vocal, photo, vidéo, audio, document ou n'importe quel
// fichier, jusqu'à 500 Mo, toujours vers R2 (sous <préfixe>/messages/). Les types qui pourraient s'exécuter
// dans un navigateur (html, svg, js…) sont servis en « application/octet-stream » : ils se téléchargent.
// Limite par membre : MAX_MESSAGE_JOUR fichiers et MAX_MESSAGE_OCTETS_JOUR sur 24 heures glissantes.
const MAX_MESSAGE_BYTES = 500 * MIO;
const MAX_MESSAGE_JOUR = 60;
const MAX_MESSAGE_OCTETS_JOUR = 3 * 1024 * MIO;
const STORAGE_MESSAGE = 's3-message';
const DOC_TYPES = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation', rtf: 'application/rtf', txt: 'text/plain', csv: 'text/csv',
  epub: 'application/epub+zip', zip: 'application/zip', rar: 'application/vnd.rar', '7z': 'application/x-7z-compressed',
};

/** Famille d'une pièce jointe de message : { famille, ext, mime, max, maxTexte, nom } (jamais null). */
function familleMessage(fileName, fileType) {
  const base = { max: MAX_MESSAGE_BYTES, maxTexte: '500 Mo' };
  const r2 = familleR2(fileName, fileType);
  if (r2) return Object.assign({}, r2, base);
  const ext = extensionOf(fileName, 'bin');
  if (DOC_TYPES[ext]) return Object.assign({ famille: 'document', ext, mime: DOC_TYPES[ext], nom: 'un document' }, base);
  return Object.assign({ famille: 'fichier', ext, mime: 'application/octet-stream', nom: 'un fichier' }, base);
}

/** Contenu d'une pièce jointe conforme : vidéo, audio, image et PDF vérifiés ; les autres fichiers acceptés. */
function contenuMessageConforme(mime, bytes) {
  if (mime === 'application/pdf') return Boolean(bytes && bytes.length >= 4) && commencePar(bytes, [0x25, 0x50, 0x44, 0x46]);
  if (FAMILLES[String(mime || '').split('/')[0]]) return contenuConforme(mime, bytes);
  return true;
}

/** Limite par membre (24 h glissantes) : message d'erreur, ou null si l'envoi est permis. */
function refusQuotaMessage(userId, taille) {
  const depuis = pbDate(-24 * 3600 * 1000);
  const recents = $app.findRecordsByFilter(SESSIONS, 'created_by = {:u} && storage = {:t} && created >= {:d}', '', 0, 0,
    { u: userId, t: STORAGE_MESSAGE, d: depuis });
  if (recents.length >= MAX_MESSAGE_JOUR) return `Limite atteinte : ${MAX_MESSAGE_JOUR} fichiers par jour. Réessayez demain.`;
  const total = recents.reduce((n, r) => n + r.getInt('size'), 0);
  if (total + taille > MAX_MESSAGE_OCTETS_JOUR) return 'Limite atteinte : 3 Go de fichiers par jour. Réessayez demain.';
  return null;
}

/** Contenu assemblé conforme à la famille enregistrée dans la session (son type MIME) ? */
function contenuConforme(mime, bytes) {
  const f = FAMILLES[String(mime || '').split('/')[0]];
  return Boolean(f) && f.controle(bytes);
}

// Bible › « Sagesse en audio » (1.3.7) : audio d'un chapitre rangé par livre et chapitre dans R2 :
//   <préfixe>/bible/<livre>/<Livre>-<chapitre sur 2 ou 3 chiffres>-<aléatoire>.mp3
// (partie aléatoire : un remplacement reçoit une nouvelle adresse, jamais servie depuis un cache périmé).
// 1.3.8 : Psaumes retirés, Ecclésiaste ajouté (nom ASCII dans la clé : « Ecclesiaste-01 »).
const LIVRES_BIBLE_AUDIO = { proverbes: { nom: 'Proverbes', chapitres: 31 }, ecclesiaste: { nom: 'Ecclesiaste', chapitres: 12 }, hebreux: { nom: 'Hebreux', chapitres: 13 } };

/** Rangement demandé : null (aucun), { livre, chapitre } ou { erreur }. */
function rangementBible(r) {
  if (r === undefined || r === null || r === '') return null;
  if (typeof r !== 'object') return { erreur: 'rangement invalide' };
  const livre = typeof r.livre === 'string' ? r.livre : '';
  const chapitre = Number(r.chapitre);
  const l = LIVRES_BIBLE_AUDIO[livre];
  if (!l) return { erreur: 'livre inconnu (proverbes, ecclesiaste ou hebreux)' };
  if (!Number.isInteger(chapitre) || chapitre < 1 || chapitre > l.chapitres) return { erreur: `chapitre invalide (1 à ${l.chapitres})` };
  return { livre, chapitre };
}

/** Clé R2 d'un chapitre (voir plus haut). */
function cleBible(prefix, rangement, aleatoire, ext) {
  const l = LIVRES_BIBLE_AUDIO[rangement.livre];
  const num = String(rangement.chapitre).padStart(String(l.chapitres).length, '0');
  return `${prefix}/bible/${rangement.livre}/${l.nom}-${num}-${aleatoire}.${ext || 'mp3'}`;
}

/** « une vidéo », « un fichier audio », « une image » (messages d'erreur). */
const nomFamille = (mime) => (FAMILLES[String(mime || '').split('/')[0]] || { nom: 'un fichier autorisé' }).nom;

function deleteObject(cfg, key) {
  s3(cfg, 'DELETE', key, {});
}

/** Suppression VÉRIFIÉE d'un objet : true si supprimé ou déjà absent (204, 200, 404), sinon erreur. */
function supprimerObjet(cfg, key) {
  const res = s3(cfg, 'DELETE', key, {});
  if (res.status === 204 || res.status === 200 || res.status === 404) return true;
  throw s3Fail('DeleteObject', res);
}

/** Objets sous un préfixe (ListObjectsV2, toutes les pages) : [{ key, size }]. */
function listObjects(cfg, prefix) {
  const out = [];
  let jeton = '';
  for (let guard = 0; guard < 200; guard++) {
    const query = { 'list-type': '2', prefix, 'max-keys': '1000' };
    if (jeton) query['continuation-token'] = jeton;
    const res = s3(cfg, 'GET', '', query);
    if (res.status !== 200) throw s3Fail('ListObjectsV2', res);
    const re = /<Contents>([\s\S]*?)<\/Contents>/g;
    let m;
    while ((m = re.exec(res.text))) out.push({ key: xmlUnescape(xmlValue(m[1], 'Key')), size: Number(xmlValue(m[1], 'Size')) || 0 });
    if (xmlValue(res.text, 'IsTruncated') !== 'true') break;
    jeton = xmlUnescape(xmlValue(res.text, 'NextContinuationToken'));
    if (!jeton) break;
  }
  return out;
}

/** Téléversements multipart en cours dans R2 sous le préfixe : [{ key, uploadId, initiated(ms) }]. */
function listUploads(cfg) {
  const res = s3(cfg, 'GET', '', { uploads: '', prefix: `${cfg.prefix}/` });
  if (res.status !== 200) throw s3Fail('ListMultipartUploads', res);
  const out = [];
  const re = /<Upload>([\s\S]*?)<\/Upload>/g;
  let m;
  while ((m = re.exec(res.text))) {
    out.push({ key: xmlUnescape(xmlValue(m[1], 'Key')), uploadId: xmlUnescape(xmlValue(m[1], 'UploadId')), initiated: Date.parse(xmlValue(m[1], 'Initiated')) });
  }
  return out;
}

/** URL présignée pour UploadPart, taille imposée (content-length signé). */
function presignPart(cfg, key, uploadId, partNumber, size) {
  return sigv4.presign({
    method: 'PUT', protocol: cfg.protocol, host: cfg.host, path: `/${cfg.bucket}/${key}`,
    query: { partNumber: String(partNumber), uploadId }, headers: { 'content-length': String(size) },
    expires: PRESIGN_TTL_SEC, accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: cfg.region, service: 's3',
  });
}

// ── Sessions ─────────────────────────────────────────────────────────────────

/** Session de l'utilisateur (session_id fourni par le client, propriétaire imposé), ou null. */
function findSession(sessionId, userId, storage) {
  return fnLib.findOne($app, SESSIONS, 'session_id = {:s} && created_by = {:u} && storage = {:t}', '-created', { s: sessionId, u: userId, t: storage });
}

function requireSessionId(body) {
  const v = body.session_id;
  if (typeof v !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(v)) throw new HttpError(400, 'session_id invalide');
  return v;
}

const isExpired = (session) => !session.getString('expires_at') || session.getString('expires_at') < pbDate(0);

/** Taille attendue de la part / du morceau `n` (numérotation à partir de `first`). */
function expectedSize(total, size, partSize, n, first) {
  const i = n - first;
  return i < Math.ceil(size / partSize) - 1 ? partSize : size - partSize * (Math.ceil(size / partSize) - 1);
}

// ── Morceaux sur disque (upload_chunk) ───────────────────────────────────────

const chunksRoot = () => `${$app.dataDir()}/.televersements`;
const chunkDir = (session) => `${chunksRoot()}/${session.id}`;

function statSize(path) {
  try { return $os.stat(path).size(); } catch (_) { return -1; }
}

/** Indices des morceaux déjà reçus avec la bonne taille. */
function storedChunks(session) {
  const total = session.getInt('total_chunks');
  const size = session.getInt('size');
  const out = [];
  for (let i = 0; i < total; i++) {
    if (statSize(`${chunkDir(session)}/${i}.part`) === expectedSize(total, size, CHUNK_SIZE, i, 0)) out.push(i);
  }
  return out;
}

/** Copie un fichier téléversé (multipart) dans le dossier de la session, sans passer par JavaScript (io.Copy Go). */
function writeChunk(session, index, uploaded) {
  $os.mkdirAll(chunkDir(session), 0o755);
  const root = $os.openRoot(chunkDir(session));
  let src = null;
  let dst = null;
  try {
    src = uploaded.reader.open();
    dst = root.openFile(`${index}.tmp`, 0x1 | 0x40 | 0x200, 0o644); // O_WRONLY | O_CREATE | O_TRUNC
    dst.readFrom(src);
  } finally {
    if (dst) dst.close();
    if (src) src.close();
    root.close();
  }
  $os.rename(`${chunkDir(session)}/${index}.tmp`, `${chunkDir(session)}/${index}.part`);
}

/** Assemble les morceaux dans un seul fichier ; renvoie son chemin. */
function assembleChunks(session) {
  const root = $os.openRoot(chunkDir(session));
  let dst = null;
  try {
    dst = root.openFile('assemble.bin', 0x1 | 0x40 | 0x200, 0o644);
    for (let i = 0; i < session.getInt('total_chunks'); i++) {
      const src = root.open(`${i}.part`);
      try { dst.readFrom(src); } finally { src.close(); }
    }
  } finally {
    if (dst) dst.close();
    root.close();
  }
  return `${chunkDir(session)}/assemble.bin`;
}

function removeChunkDir(session) {
  try { $os.removeAll(chunkDir(session)); } catch (_) { /* déjà absent */ }
}

// ── Nettoyages ───────────────────────────────────────────────────────────────

/**
 * Sessions expirées (plus de 24 h) : abandon des téléversements R2, suppression des morceaux
 * sur disque et de la session. Puis téléversements R2 de plus de 24 h sans session ouverte,
 * et dossiers de morceaux sans session.
 */
function cleanupIncomplete() {
  const cfg = r2Config();
  const result = { sessions_supprimees: 0, uploads_abandonnes: 0, dossiers_supprimes: 0, erreurs: 0 };
  const expired = $app.findRecordsByFilter(SESSIONS, 'expires_at != "" && expires_at < {:now}', '', 0, 0, { now: pbDate(0) });
  for (const s of expired) {
    try {
      const done = s.getString('status') === 'done' || s.getString('status') === 'completed';
      if ((s.getString('storage') === 's3-multipart' || s.getString('storage') === STORAGE_MESSAGE) && !done && s.getString('upload_id') && cfg) {
        if (abortMultipart(cfg, s.getString('s3_key'), s.getString('upload_id'))) result.uploads_abandonnes++;
      }
      if (s.getString('storage') === 'chunk') removeChunkDir(s);
      $app.delete(s);
      result.sessions_supprimees++;
    } catch (_) {
      result.erreurs++;
    }
  }
  if (cfg) {
    try {
      const open = {};
      for (const s of $app.findRecordsByFilter(SESSIONS, '(storage = "s3-multipart" || storage = "s3-message") && upload_id != ""', '', 0, 0)) open[s.getString('upload_id')] = true;
      for (const u of listUploads(cfg)) {
        if (!open[u.uploadId] && u.initiated < Date.now() - SESSION_TTL_MS && abortMultipart(cfg, u.key, u.uploadId)) result.uploads_abandonnes++;
      }
    } catch (_) {
      result.erreurs++;
    }
  }
  try {
    for (const entry of $os.readDir(chunksRoot())) {
      const name = entry.name();
      if (!fnLib.findById(SESSIONS, name)) {
        $os.removeAll(`${chunksRoot()}/${name}`);
        result.dossiers_supprimes++;
      }
    }
  } catch (_) { /* dossier absent */ }
  return result;
}

/** Champs (collection, nom, type) où une référence à un fichier peut se trouver : texte, éditeur, url, json. */
function referenceFields() {
  const out = [];
  const skip = FILE_COLLECTIONS.concat([SESSIONS, 'UploadChunk']);
  for (const col of $app.findAllCollections()) {
    if (col.system || col.type === 'view' || skip.indexOf(col.name) >= 0) continue;
    for (const field of col.fields) {
      const t = field.type();
      if (['text', 'editor', 'url', 'json'].indexOf(t) < 0 || field.getName() === 'id') continue;
      out.push({ col: col.name, name: field.getName(), type: t });
    }
  }
  return out;
}

/** Valeur brute + versions décodées (adresse encodée dans une autre adresse : %2Fapi%2Ffiles%2F…). */
function decodedForms(v) {
  const forms = [v];
  let cur = v;
  for (let i = 0; i < 3 && /%[0-9a-f]{2}/i.test(cur); i++) {
    try { cur = decodeURIComponent(cur); } catch (_) { cur = cur.replace(/%2f/gi, '/'); }
    forms.push(cur);
  }
  return forms.join('\n');
}

/**
 * Identifiants de Fichier / FichierAdmin référencés par une adresse /api/files/<collection>/<id>/… dans un champ
 * texte, éditeur, url ou json de n'importe quelle collection. Formes reconnues : collection par identifiant ou par
 * nom, avec ou sans hôte, et adresse ENCODÉE dans une autre adresse (%2Fapi%2Ffiles%2F). L'identifiant n'est pas
 * limité à 24 caractères hexadécimaux : un identifiant trop large ne fait que protéger davantage.
 */
function referencedFileIds() {
  const ids = {};
  const re = /\/api\/files\/[^/"'\s?#]+\/([A-Za-z0-9_-]{5,40})\//g;
  for (const f of referenceFields()) {
    // « % » est un joker de LIKE : le motif encodé est passé avec des jokers explicites (sinon pas d'encadrement auto).
    const rows = $app.findRecordsByFilter(f.col, `${f.name} ~ "api/files/" || ${f.name} ~ {:enc}`, '', 0, 0, { enc: '%api%2Ffiles%2F%' });
    for (const r of rows) {
      const v = decodedForms(f.type === 'json' ? JSON.stringify(r.get(f.name)) : r.getString(f.name));
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(v))) ids[m[1]] = true;
    }
  }
  return ids;
}

/** Le NOM du fichier (aléatoire, unique : f_… ou nom PocketBase) apparaît-il dans un champ de référence ? */
function fileNameReferenced(fileName, fields) {
  if (!fileName || fileName.length < 8) return true; // nom trop court pour être sûr : on garde
  for (const f of fields) {
    if ($app.findRecordsByFilter(f.col, `${f.name} ~ {:n}`, '', 1, 0, { n: fileName }).length) return true;
  }
  return false;
}

// Au-delà, le mode actif ne supprime rien et le signale : un nombre anormal de candidats indique plutôt une
// forme de référence non reconnue qu'une vraie accumulation.
const MAX_DELETIONS_PER_RUN = 50;

/**
 * Fichiers non référencés, créés depuis plus de `graceHours` : supprimés (sauf simulation).
 * Un fichier n'est candidat que si ni son adresse (toutes formes) ni son nom de fichier n'apparaît nulle part.
 * Prudence : rien n'est supprimé si aucune référence n'est trouvée alors qu'il y a plus de 20 candidats, ni si
 * plus de MAX_DELETIONS_PER_RUN fichiers seraient supprimés d'un coup.
 */
function cleanupOrphans(graceHours, simulation, onlyIds) {
  const refs = referencedFileIds();
  const refCount = Object.keys(refs).length;
  const cutoff = pbDate(-graceHours * 3600 * 1000);
  const result = { simulation: Boolean(simulation), examines: 0, references: refCount, orphelins: 0, supprimes: 0, proteges_par_nom: 0, annule: false };
  const orphans = [];
  const fields = referenceFields();
  for (const name of FILE_COLLECTIONS) {
    for (const r of $app.findRecordsByFilter(name, 'created <= {:c}', '', 0, 0, { c: cutoff })) {
      if (onlyIds && onlyIds.indexOf(r.id) < 0) continue;
      result.examines++;
      if (refs[r.id]) continue;
      if (fileNameReferenced(r.getString('fichier'), fields)) { result.proteges_par_nom++; continue; }
      orphans.push(r);
    }
  }
  result.orphelins = orphans.length;
  if (refCount === 0 && orphans.length > 20) {
    result.annule = true;
    $app.logger().warn('[fichiers] nettoyage annulé : aucune référence trouvée', 'orphelins', orphans.length);
    return result;
  }
  if (!simulation && orphans.length > MAX_DELETIONS_PER_RUN) {
    result.annule = true;
    $app.logger().warn('[fichiers] nettoyage annulé : trop de fichiers à supprimer d’un coup', 'orphelins', orphans.length, 'maximum', MAX_DELETIONS_PER_RUN);
    return result;
  }
  if (!simulation) {
    for (const r of orphans) {
      try { $app.delete(r); result.supprimes++; } catch (_) { /* suivant */ }
    }
  }
  return result;
}

module.exports = {
  MIO,
  CHUNK_SIZE,
  MAX_CHUNKED_BYTES,
  MAX_VIDEO_BYTES,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  PART_SIZE,
  MIN_PART,
  MAX_PARTS,
  SESSION_TTL_MS,
  PRESIGN_TTL_SEC,
  VIDEO_EXT,
  VIDEO_TYPES,
  AUDIO_TYPES,
  IMAGE_TYPES,
  familleR2,
  familleMessage,
  contenuMessageConforme,
  refusQuotaMessage,
  MAX_MESSAGE_BYTES,
  STORAGE_MESSAGE,
  rangementBible,
  cleBible,
  contenuConforme,
  nomFamille,
  looksLikeAudio,
  looksLikeImage,
  VIDEO_REFUSED,
  isVideoName,
  SESSIONS,
  FILE_COLLECTIONS,
  pbDate,
  extensionOf,
  randomFileName,
  slug,
  r2Config,
  requireR2,
  publicBaseUrl,
  fileUrl,
  objectUrl,
  createMultipart,
  listParts,
  completeMultipart,
  abortMultipart,
  headBytes,
  looksLikeVideo,
  deleteObject,
  supprimerObjet,
  listObjects,
  listUploads,
  presignPart,
  findSession,
  requireSessionId,
  isExpired,
  objectSize,
  expectedSize,
  chunkDir,
  storedChunks,
  writeChunk,
  assembleChunks,
  removeChunkDir,
  cleanupIncomplete,
  cleanupOrphans,
};
