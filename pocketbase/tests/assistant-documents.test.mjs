// 1.4.13 : documents d'entraînement de l'assistant (pb_hooks/lib/assistantDocuments.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';
import { repondre, rediger, texteSimple } from '../../src/lib/assistantBiblique.js';

const d = chargerLib('assistantDocuments.js');
const docs = [
  { texte: "Enseignement sur le baptême.\nLe baptême ne sauve pas par lui-même ; il est la réponse d'une foi sincère. Il se fait par immersion, dans l'eau, comme Jésus au Jourdain. Le repas du Seigneur se prend chaque premier dimanche du mois.\nLa dîme n'est pas une obligation dans l'Église Chay : chacun donne selon son cœur." },
  { texte: 'Court.\nLa prière du matin se fait à 6 h, ensemble, chaque mardi.' },
];

test('demande : mots pliés, uniques, 6 au plus ; sans mot : refusée', () => {
  assert.deepEqual(d.lireDemande({ mots: ['Baptême', 'x', 'baptême', 'eau', 'foi!'] }), { ok: true, mots: ['bapteme', 'eau', 'foi'] });
  assert.equal(d.lireDemande({ mots: [] }).ok, false);
  assert.equal(d.lireDemande(null).ok, false);
  assert.equal(d.lireDemande({ mots: Array.from({ length: 9 }, (_, i) => `mot${i}x`) }).mots.length, 6);
});

test('recherche : la meilleure phrase, et la suivante si elle continue l’idée (« Il… »)', () => {
  assert.deepEqual(d.chercher(docs, ['bapteme']), ["Le baptême ne sauve pas par lui-même ; il est la réponse d'une foi sincère. Il se fait par immersion, dans l'eau, comme Jésus au Jourdain."]);
  assert.deepEqual(d.chercher(docs, ['dime']), ["La dîme n'est pas une obligation dans l'Église Chay : chacun donne selon son cœur."]);
  assert.deepEqual(d.chercher(docs, ['priere', 'matin']), ['La prière du matin se fait à 6 h, ensemble, chaque mardi.']);
  assert.deepEqual(d.chercher(docs, ['cene', 'seigneur', 'repas']), ['Le repas du Seigneur se prend chaque premier dimanche du mois.']);
  assert.deepEqual(d.chercher(docs, ['baleine']), []);
  assert.deepEqual(d.chercher([], ['bapteme']), []);
  // Le même texte dans deux documents (Word et PDF) : repris une seule fois.
  assert.equal(d.chercher([...docs, docs[0]], ['bapteme']).length, 1);
});

test('phrases : trop courtes écartées, phrases coupées à la ponctuation', () => {
  const p = d.phrasesDe('Court.\nUne première phrase assez longue pour compter. Une seconde phrase assez longue aussi !');
  assert.deepEqual(p, ['Une première phrase assez longue pour compter.', 'Une seconde phrase assez longue aussi !']);
});

test("réponse : les phrases des documents suivent l'introduction, sans citer le document", () => {
  const r = repondre({ question: 'Le baptême est-il nécessaire ?', langue: 'fr', index: [] });
  r.enseignement = ["Le baptême ne sauve pas par lui-même ; il est la réponse d'une foi sincère."];
  const red = rediger(r);
  const t = texteSimple(red, 'fr', { sources: true });
  assert.match(t, /Le baptême ne sauve pas par lui-même/);
  assert.doesNotMatch(t, /document/i);
  // Sans Bible chargée ici : les phrases des documents forment la réponse (au lieu de « rien trouvé »).
  assert.equal(red.paragraphes[0][0], r.enseignement[0]);
  const r2 = repondre({ question: 'Le baptême est-il nécessaire ?', langue: 'fr', index: [] });
  assert.doesNotMatch(texteSimple(rediger(r2), 'fr'), /Le baptême ne sauve pas/);
});
