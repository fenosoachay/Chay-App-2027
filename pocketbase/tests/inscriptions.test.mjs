import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';
import { champsUsers } from '../scripts/migrer-1-4-20.mjs';

const ins = chargerLib('inscriptions.js');

test('seul « en_attente » bloque (vide = compte d\'avant la 1.4.20)', () => {
  assert.equal(ins.enAttente('en_attente'), true);
  assert.equal(ins.enAttente('valide'), false);
  assert.equal(ins.enAttente(''), false);
  assert.equal(ins.enAttente(undefined), false);
});

test('compte en attente : seulement connexion, fin d\'inscription et son propre compte', () => {
  const ok = (m, p) => ins.demandeAutorisee(m, p, 'u1');
  assert.equal(ok('POST', '/api/collections/users/auth-refresh'), true);
  assert.equal(ok('POST', '/api/collections/users/auth-with-password'), true);
  assert.equal(ok('POST', '/api/collections/users/auth-with-otp'), true);
  assert.equal(ok('POST', '/api/fn/setSignupPassword'), true);
  assert.equal(ok('POST', '/api/fn/deleteMyAccount'), true);
  assert.equal(ok('PATCH', '/api/collections/users/records/u1'), true);
  assert.equal(ok('GET', '/api/collections/users/records/u1?expand=x'), true);
  assert.equal(ok('OPTIONS', '/api/collections/Message/records'), true);
  assert.equal(ok('GET', '/'), true);
  // refusé
  assert.equal(ok('GET', '/api/collections/users/records/u2'), false);
  assert.equal(ok('DELETE', '/api/collections/users/records/u1'), false);
  assert.equal(ok('GET', '/api/collections/users/records'), false);
  assert.equal(ok('GET', '/api/collections/Message/records'), false);
  assert.equal(ok('POST', '/api/fn/createMessage'), false);
  assert.equal(ok('GET', '/api/realtime'), false);
  assert.equal(ok('POST', '/api/fn/deciderInscription'), false);
});

test('réponse bloquée : 403 avec un code lisible par l\'app', () => {
  const r = ins.reponseBloquee();
  assert.equal(r.status, 403);
  assert.equal(r.code, 'inscription_en_attente');
});

test('décision : valider ou refuser seulement', () => {
  assert.equal(ins.decision('valider'), 'valider');
  assert.equal(ins.decision('refuser'), 'refuser');
  assert.equal(ins.decision('supprimer'), null);
  assert.equal(ins.decision(undefined), null);
});

const mail = {
  appUrl: () => 'https://membres.chay.fr',
  shell: (t, b) => `<h1>${t}</h1>${b}`,
  paragraph: (h) => `<p>${h}</p>`,
  button: (href, l) => `<a href="${href}">${l}</a>`,
};

test('e-mails : félicitations et refus poli, avec le prénom', () => {
  const v = ins.emailValidee(mail, 'Fenosoa');
  assert.match(v.sujet, /Félicitations/);
  assert.match(v.html, /Félicitations Fenosoa !/);
  assert.match(v.html, /membres\.chay\.fr\/ouvrir/);
  const r = ins.emailRefusee(mail, 'Fenosoa');
  assert.match(r.html, /Bonjour Fenosoa,/);
  assert.match(r.texte, /pas en mesure de valider/);
  assert.doesNotMatch(r.sujet, /refus/i);
  assert.match(ins.emailValidee(mail, '').html, /<h1>Félicitations !<\/h1>/);
});

test('notification aux admins : ouvre la liste des inscriptions', () => {
  const n = ins.notificationInscription('u9', 'Jean Rabe');
  assert.equal(n.route, '/admin/inscriptions');
  assert.match(n.body, /Jean Rabe/);
  assert.equal(n.notification_id, 'inscription_u9');
});

test('migration : ajoute users.approbation et alerte_inactivite une seule fois', () => {
  const f = champsUsers([{ name: 'email' }]);
  const a = f.find((x) => x.name === 'approbation');
  assert.deepEqual(a.values, ['en_attente', 'valide']);
  assert.ok(f.some((x) => x.name === 'alerte_inactivite' && x.type === 'date'));
  assert.equal(champsUsers(f), null);
  // déjà migré avant (approbation seule) : n'ajoute que l'alerte
  const g = champsUsers([{ name: 'approbation', values: ['en_attente', 'valide'] }]);
  assert.deepEqual(g.map((x) => x.name), ['approbation', 'alerte_inactivite']);
  assert.throws(() => champsUsers([{ name: 'approbation', values: ['x'] }]));
});

test('demandeAdmin : superuser ou admin de l\'app seulement, jamais d\'erreur', () => {
  const u = (role) => ({ collection: () => ({ name: 'users' }), getString: () => role });
  assert.equal(ins.demandeAdmin({ hasSuperuserAuth: () => true, auth: null }), true);
  assert.equal(ins.demandeAdmin({ hasSuperuserAuth: () => false, auth: u('admin') }), true);
  assert.equal(ins.demandeAdmin({ hasSuperuserAuth: () => false, auth: u('user') }), false);
  assert.equal(ins.demandeAdmin({ hasSuperuserAuth: () => false, auth: null }), false);
  assert.equal(ins.demandeAdmin({}), false);
});
