// 1.4.9 : formulaire « Mon intention de don » (pb_hooks/lib/intentionDon.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';
import { verifierIntention, DONS as DONS_APP, DEVISES as DEV_APP, CONTACTS as CT_APP } from '../../src/lib/intentionDon.js';

const d = chargerLib('intentionDon.js');
const base = { prenom: 'Hery', nom: 'Rakoto', contact: 'whatsapp', coordonnee: '+261 34 12 345 67', don: 'argent', devise: 'MGA', montant: '50 000', message: 'Merci' };

test('corps vide (ancienne appli) : ancien message', () => {
  assert.deepEqual(d.lireIntention({}), { ok: true, nom: '', message: 'veut faire un don, contactez-le' });
});

test('argent en MGA : don, montant, contact et message lisibles', () => {
  const r = d.lireIntention(base);
  assert.equal(r.ok, true);
  assert.equal(r.nom, 'Hery Rakoto');
  assert.match(r.message, /Don : Argent/);
  assert.match(r.message, /Montant : 50 000 MGA/);
  assert.match(r.message, /Contact : WhatsApp — \+261 34 12 345 67/);
  assert.match(r.message, /Message : Merci/);
});

test('autre don : pas de devise ; message dans l\'appli : pas de coordonnée', () => {
  const r = d.lireIntention({ ...base, don: 'vetements', contact: 'app', coordonnee: '', devise: 'XXX' });
  assert.equal(r.ok, true);
  assert.doesNotMatch(r.message, /Montant|Devise/);
  assert.match(r.message, /Contact : Message dans l'application$/m);
});

test('refus : nom manquant, e-mail ou numéro invalide, type ou devise inconnus', () => {
  assert.equal(d.lireIntention({ ...base, nom: ' ' }).ok, false);
  assert.equal(d.lireIntention({ ...base, contact: 'email', coordonnee: 'pas-un-mail' }).ok, false);
  assert.equal(d.lireIntention({ ...base, coordonnee: 'abc' }).ok, false);
  assert.equal(d.lireIntention({ ...base, don: 'voiture' }).ok, false);
  assert.equal(d.lireIntention({ ...base, devise: 'BTC' }).ok, false);
});

test('mêmes listes dans l\'appli et sur le serveur (5 dons, 3 devises, 4 contacts)', () => {
  assert.deepEqual(Object.keys(DONS_APP).sort(), Object.keys(d.DONS).sort());
  assert.deepEqual(Object.keys(DEV_APP), ['MGA', 'EUR', 'USD']);
  assert.deepEqual(Object.keys(CT_APP).sort(), Object.keys(d.CONTACTS).sort());
  assert.equal(Object.keys(DONS_APP).length, 5);
});

test('vérification côté appli', () => {
  assert.equal(verifierIntention(base), '');
  assert.match(verifierIntention({ ...base, prenom: '' }), /prénom/);
  assert.match(verifierIntention({ ...base, montant: '12abc' }), /chiffres/);
});
