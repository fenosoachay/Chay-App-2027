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
