import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const j = chargerLib('journal.js');
const a = (x) => JSON.parse(JSON.stringify(x));
const U = { niveau: 'tous', role: 'user' };
const M = { niveau: 'membre', role: 'user' };
const V = { niveau: 'vip', role: 'user' };
const A = { niveau: 'tous', role: 'admin' };

test('choix de confidentialité selon le niveau de l’auteur', () => {
  assert.deepEqual(a(j.choixPermis(U)), ['moi', 'tous']);
  assert.deepEqual(a(j.choixPermis(M)), ['moi', 'tous', 'membre']);
  assert.deepEqual(a(j.choixPermis(V)), ['moi', 'tous', 'membre', 'vip']);
  assert.deepEqual(a(j.choixPermis(A)), ['moi', 'tous', 'membre', 'vip']);
});

test('qui voit quoi : « moi » jamais pour les autres, VIP seulement pour les VIP (et admins)', () => {
  const pub = (v) => ({ auteur_id: 'auteur', visibilite: v });
  assert.equal(j.peutLire(pub('moi'), 'auteur', U), true);
  assert.equal(j.peutLire(pub('moi'), 'x', A), false);
  assert.equal(j.peutLire(pub('tous'), 'x', U), true);
  assert.equal(j.peutLire(pub('membre'), 'x', U), false);
  assert.equal(j.peutLire(pub('membre'), 'x', M), true);
  assert.equal(j.peutLire(pub('vip'), 'x', M), false);
  assert.equal(j.peutLire(pub('vip'), 'x', V), true);
  assert.equal(j.peutLire(pub('vip'), 'x', A), true);
  assert.equal(j.filtreVisibilites(j.visiblesPour(M)), "(visibilite = 'tous' || visibilite = 'membre')");
  assert.equal(j.filtreVisibilites(['x"; drop']), "(visibilite = '__aucune__')");
});

test('médias : 10 photos au plus, ou une seule vidéo', () => {
  assert.equal(j.genreMedia('image/jpeg'), 'image');
  assert.equal(j.genreMedia('video/mp4'), 'video');
  assert.equal(j.genreMedia('application/pdf'), '');
  assert.equal(j.erreurMedias(Array(10).fill({ genre: 'image' })), '');
  assert.match(j.erreurMedias(Array(11).fill({ genre: 'image' })), /10 photos/);
  assert.equal(j.erreurMedias([{ genre: 'video' }]), '');
  assert.match(j.erreurMedias([{ genre: 'video' }, { genre: 'image' }]), /seule vidéo/);
});

test('notification et texte', () => {
  const n = j.notification('p1', 'u1', 'Meva R.', 'Bonjour  à tous');
  assert.equal(n.title, 'Meva R. a publié dans son journal');
  assert.equal(n.message, 'Bonjour à tous');
  assert.equal(n.route, '/profile/u1?publication=p1');
  assert.equal(n.notification_id, 'journal_p1');
  assert.equal(j.nettoyerTexte('  a\r\nb  '), 'a\nb');
  assert.equal(j.nettoyerTexte('x'.repeat(6000)).length, 5000);
});
