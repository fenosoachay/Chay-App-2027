// Annonce par e-mail (pb_hooks/lib/annonceEmail.js). Lancement : node --test pocketbase/tests/annonce-email.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const lib = chargerLib('annonceEmail.js');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mail = { escapeHtml: esc, shell: (t, c) => `<h1>${esc(t)}</h1>${c}`, paragraph: (s) => `<p>${s}</p>`, button: (u, l) => `<a href="${esc(u)}">${esc(l)}</a>`, appUrl: () => 'https://membres.chay.fr' };

test('saisie : sujet et message obligatoires, sujet sur une ligne', () => {
  assert.ok(lib.lireSaisie({ sujet: '', message: 'Un message assez long' }).erreur);
  assert.ok(lib.lireSaisie({ sujet: 'Bonjour', message: 'court' }).erreur);
  const s = lib.lireSaisie({ sujet: 'Grande\nnouvelle ', message: 'Bonjour à tous,\r\n\r\nSuite.' });
  assert.equal(s.sujet, 'Grande nouvelle');
  assert.equal(s.message, 'Bonjour à tous,\n\nSuite.');
  assert.equal(s.bouton, true);
  assert.equal(lib.lireSaisie({ sujet: 'Bonjour', message: 'Un message assez long', bouton: false }).bouton, false);
});

test('e-mail : paragraphes, **gras**, HTML de l’admin échappé, bouton qui ouvre l’app', () => {
  const c = lib.construire(mail, { sujet: 'Nouvelle', message: 'Bonjour,\n\n**Important** <script>x</script>\nligne 2', bouton: true });
  assert.match(c.html, /<p>Bonjour,<\/p><p><strong>Important<\/strong> &lt;script&gt;x&lt;\/script&gt;<br>ligne 2<\/p>/);
  assert.match(c.html, /href="https:\/\/membres\.chay\.fr\/ouvrir">Ouvrir Chay/);
  assert.match(c.texte, /Important <script>x<\/script>\nligne 2/);
  assert.match(c.texte, /Ouvrir Chay : https:\/\/membres\.chay\.fr\/ouvrir$/);
  assert.doesNotMatch(lib.construire(mail, { sujet: 'S', message: 'Un message', bouton: false }).html, /Ouvrir Chay/);
});

test('destinataires : e-mails coupés respectés, sauf message important', () => {
  assert.equal(lib.destinataire({}, false), true);
  assert.equal(lib.destinataire({ notif_email: false }, false), false);
  assert.equal(lib.destinataire({ notifications_enabled: false }, false), false);
  assert.equal(lib.destinataire({ notif_email: false }, true), true);
  assert.equal(lib.lireSaisie({ sujet: 'Bonjour', message: 'Un message assez long', important: true }).important, true);
});
