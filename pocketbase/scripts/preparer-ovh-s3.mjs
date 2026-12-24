// Prépare le conteneur Object Storage OVHcloud (S3) qui remplace Cloudflare R2 pour les fichiers envoyés dans l'app :
//  1. CORS : l'app (site et APK) envoie les morceaux de vidéo directement au conteneur (URL présignées) ; il faut
//     autoriser ses origines et exposer l'en-tête ETag (indispensable pour terminer l'envoi) ;
//  2. cycle de vie : abandon des envois inachevés après 1 jour (comme la règle posée sur R2) ;
//  3. essai complet : dépôt d'un petit fichier « public-read », lecture SANS clé par l'adresse publique, suppression.
// Les clés ne sont jamais écrites dans un fichier ni affichées : variables d'environnement de la session PowerShell.
// Usage (PowerShell, dans le dossier du projet) :
//   $env:OVH_S3_KEY = Read-Host "Cle d'acces (Access key)"
//   $s = Read-Host "Cle secrete (Secret key)" -AsSecureString
//   $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
//   $env:OVH_S3_SECRET = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)
//   node pocketbase/scripts/preparer-ovh-s3.mjs
//   Remove-Item Env:OVH_S3_KEY, Env:OVH_S3_SECRET
import crypto from 'node:crypto';
import { chargerLib } from '../tests/charger-cjs.mjs';

const v4 = chargerLib('sigv4.js');
const BUCKET = process.env.OVH_S3_BUCKET || 'chay-medias';
const REGION = process.env.OVH_S3_REGION || 'gra';
const HOST = `s3.${REGION}.io.cloud.ovh.net`;
const PUBLIC = `https://${BUCKET}.${HOST}`;
const KEY = process.env.OVH_S3_KEY || '';
const SECRET = process.env.OVH_S3_SECRET || '';
const ORIGINES = ['https://membres.chay.fr', 'https://localhost', 'capacitor://localhost', 'http://localhost'];

if (!KEY || !SECRET) {
  console.error('ARRET : OVH_S3_KEY et OVH_S3_SECRET manquantes (voir les lignes Usage en haut du fichier).');
  process.exit(1);
}

const md5 = (txt) => crypto.createHash('md5').update(txt, 'utf8').digest('base64');

async function s3(method, key, query = {}, body = '', headers = {}) {
  const path = `/${BUCKET}${key ? `/${key}` : ''}`;
  const signes = v4.signHeaders({
    method, host: HOST, path, query, body, headers, accessKeyId: KEY, secretAccessKey: SECRET, region: REGION, service: 's3',
  });
  const qs = v4.canonicalQuery(query);
  const res = await fetch(`https://${HOST}${v4.uriEncode(path, true)}${qs ? `?${qs}` : ''}`, {
    method, headers: { ...headers, ...signes }, body: body || undefined,
  });
  return { status: res.status, text: await res.text() };
}

function verifier(etape, res, attendus = [200]) {
  if (!attendus.includes(res.status)) {
    const code = (/<Code>([^<]*)<\/Code>/.exec(res.text) || [])[1] || '';
    console.error(`ECHEC ${etape} : HTTP ${res.status} ${code}`);
    process.exit(1);
  }
  console.log(`OK ${etape}`);
}

// 1. CORS
const cors = `<CORSConfiguration><CORSRule>${ORIGINES.map((o) => `<AllowedOrigin>${o}</AllowedOrigin>`).join('')}`
  + '<AllowedMethod>PUT</AllowedMethod><AllowedMethod>GET</AllowedMethod><AllowedMethod>HEAD</AllowedMethod>'
  + '<AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><MaxAgeSeconds>3600</MaxAgeSeconds>'
  + '</CORSRule></CORSConfiguration>';
verifier('CORS', await s3('PUT', '', { cors: '' }, cors, { 'content-type': 'application/xml', 'content-md5': md5(cors) }));

// 2. Cycle de vie (non bloquant : la tâche horaire du serveur nettoie aussi les envois inachevés)
const cycle = '<LifecycleConfiguration><Rule><ID>envois-inacheves</ID><Filter><Prefix></Prefix></Filter><Status>Enabled</Status>'
  + '<AbortIncompleteMultipartUpload><DaysAfterInitiation>1</DaysAfterInitiation></AbortIncompleteMultipartUpload></Rule></LifecycleConfiguration>';
const rCycle = await s3('PUT', '', { lifecycle: '' }, cycle, { 'content-type': 'application/xml', 'content-md5': md5(cycle) });
if (rCycle.status === 200) console.log('OK cycle de vie (envois inacheves abandonnes apres 1 jour)');
else console.log(`AVERTISSEMENT cycle de vie non pose (HTTP ${rCycle.status}) : sans gravite, le serveur nettoie aussi.`);

// 3. Essai : dépôt public, lecture sans clé, suppression
const cle = `essai/verification-${Date.now()}.txt`;
const contenu = 'Chay : verification du stockage OVH';
verifier('depot du fichier d essai', await s3('PUT', cle, {}, contenu, { 'content-type': 'text/plain', 'x-amz-acl': 'public-read' }));
const lu = await fetch(`${PUBLIC}/${cle}`, { headers: { Origin: 'https://membres.chay.fr' } });
const texte = await lu.text();
if (lu.status !== 200 || texte !== contenu) {
  console.error(`ECHEC lecture publique : HTTP ${lu.status}`);
  await s3('DELETE', cle);
  process.exit(1);
}
console.log(`OK lecture publique sans cle (${PUBLIC}/...)`);
verifier('suppression du fichier d essai', await s3('DELETE', cle), [200, 204]);
console.log('OVH_S3_PRET');
