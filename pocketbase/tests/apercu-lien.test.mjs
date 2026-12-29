// 1.4.10 : aperçu des liens (pb_hooks/lib/apercuLien.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const a = chargerLib('apercuLien.js');

test('adresses refusées : locales, privées, autres ports, sans point, autre protocole', () => {
  for (const u of ['http://localhost/x', 'http://127.0.0.1/', 'https://10.0.0.5/a', 'https://192.168.1.2', 'https://172.20.0.1', 'https://169.254.169.254/latest', 'https://serveur/', 'https://site.local/', 'ftp://exemple.org', 'https://exemple.org:8090/', 'javascript:alert(1)', 'https://user@exemple.org/'])
    assert.equal(a.urlAutorisee(u), '', u);
});

test('adresses acceptées', () => {
  assert.equal(a.urlAutorisee('https://Chay.fr/culte?x=1'), 'https://chay.fr/culte?x=1');
  assert.equal(a.urlAutorisee('http://exemple.org'), 'http://exemple.org');
});

test('Open Graph lu, entités décodées, image relative complétée', () => {
  const html = `<html><head><title>Ignoré</title>
    <meta property="og:title" content="Culte du dimanche &amp; louange">
    <meta content="Chaque dimanche à 13&nbsp;h" property="og:description">
    <meta property='og:image' content='/img/culte.jpg'>
    <meta property="og:site_name" content="Église Chay"></head></html>`;
  const v = a.lireApercu(html, 'https://www.chay.fr/culte');
  assert.equal(v.titre, 'Culte du dimanche & louange');
  assert.equal(v.description, 'Chaque dimanche à 13 h');
  assert.equal(v.image, 'https://www.chay.fr/img/culte.jpg');
  assert.equal(v.site, 'Église Chay');
  assert.equal(v.domaine, 'chay.fr');
});

test('sans Open Graph : <title> et meta description', () => {
  const v = a.lireApercu('<title> Mon   site </title><meta name="description" content="Résumé">', 'https://exemple.org/p');
  assert.equal(v.titre, 'Mon site');
  assert.equal(v.description, 'Résumé');
  assert.equal(v.image, '');
});

// 1.4.34 : oEmbed (YouTube et autres).
test('oEmbed : adresses reconnues, identifiant YouTube, lecture de la réponse', () => {
  const ap2 = chargerLib('apercuLien.js');
  assert.match(ap2.adresseOembed('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), /^https:\/\/www\.youtube\.com\/oembed\?format=json&url=https%3A%2F%2Fwww\.youtube\.com/);
  assert.match(ap2.adresseOembed('https://youtu.be/dQw4w9WgXcQ'), /youtube\.com\/oembed/);
  assert.match(ap2.adresseOembed('https://vm.tiktok.com/ZMabc/'), /tiktok\.com\/oembed/);
  assert.match(ap2.adresseOembed('https://open.spotify.com/track/123'), /spotify\.com\/oembed/);
  assert.equal(ap2.adresseOembed('https://www.facebook.com/x'), '');
  for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?t=3', 'https://m.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube.com/watch?feature=x&v=dQw4w9WgXcQ']) {
    assert.equal(ap2.idYoutube(u), 'dQw4w9WgXcQ', u);
  }
  const v = ap2.lireOembed('{"title":"Louange &amp; adoration","author_name":"Église Chay","provider_name":"YouTube","thumbnail_url":"https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"}', 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(v.titre, 'Louange & adoration');
  assert.equal(v.description, 'Église Chay');
  assert.equal(v.site, 'YouTube');
  assert.equal(v.domaine, 'youtu.be');
  assert.equal(ap2.lireOembed('pas du json', 'https://youtu.be/dQw4w9WgXcQ').image, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
});
