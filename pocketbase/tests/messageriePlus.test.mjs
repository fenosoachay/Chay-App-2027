import assert from 'node:assert/strict';
import test from 'node:test';
import { chargerLib } from './charger-cjs.mjs';

const l = chargerLib('messageriePlus.js');
const j = (x) => JSON.parse(JSON.stringify(x));

test('aperçu du message épinglé', () => {
  assert.equal(l.apercu({ text: '  Bonjour   à tous ' }), 'Bonjour à tous');
  assert.equal(l.apercu({ text: 'x'.repeat(200) }).length, 140);
  assert.equal(l.apercu({ image_url: 'u' }), '📷 Photo');
  assert.equal(l.apercu({ piece_jointe: { vocal: true } }), '🎤 Message vocal');
  assert.equal(l.apercu({ piece_jointe: { genre: 'document', nom: 'Planning.pdf' } }), '📎 Planning.pdf');
  assert.equal(l.apercu({ text: '📊 Sondage : Date ?', sondage: { question: 'Date ?' } }), '📊 Date ?');
  const e = l.epingle({ id: 'm1', text: 'Salut', sender_name: 'Meva' }, 'u1', '2026-12-16T00:00:00Z');
  assert.deepEqual(j(e), { id: 'm1', apercu: 'Salut', auteur: 'Meva', par: 'u1', at: '2026-12-16T00:00:00Z' });
});

test('couleurs autorisées', () => {
  assert.equal(l.couleurValide('bleu'), true);
  assert.equal(l.couleurValide('chay'), true);
  assert.equal(l.couleurValide('#ff0000'), false);
});

test('sondage : question, 2 à 10 réponses, doublons retirés', () => {
  assert.equal(l.nouveauSondage('', ['a', 'b'], false, 'u'), 'Écrivez la question du sondage.');
  assert.equal(l.nouveauSondage('Q', ['a', ' A ', ''], false, 'u'), 'Proposez au moins 2 réponses différentes.');
  assert.match(l.nouveauSondage('Q', Array.from({ length: 11 }, (_, i) => `r${i}`), false, 'u'), /10 réponses/);
  const s = l.nouveauSondage(' Quel jour ? ', ['Samedi', 'Dimanche'], true, 'u');
  assert.deepEqual(j(s), { question: 'Quel jour ?', options: [{ id: 'o1', texte: 'Samedi' }, { id: 'o2', texte: 'Dimanche' }], multiple: true, votes: {}, par: 'u', ferme: false });
});

test('vote : une réponse (ou plusieurs si permis), retrait, clos', () => {
  const s = l.nouveauSondage('Q', ['a', 'b', 'c'], false, 'auteur');
  assert.equal(l.voter(s, 'u1', ['o1', 'o2']), 'Une seule réponse possible.');
  assert.equal(l.voter(s, 'u1', ['o9']), 'Réponse inconnue.');
  const v = l.voter(s, 'u1', ['o2']);
  assert.deepEqual(j(v.votes), { u1: ['o2'] });
  assert.deepEqual(j(l.voter(v, 'u1', []).votes), {});
  const m = l.voter(l.nouveauSondage('Q', ['a', 'b'], true, 'x'), 'u1', ['o1', 'o2', 'o1']);
  assert.deepEqual(j(m.votes), { u1: ['o1', 'o2'] });
  assert.match(l.clore(s, 'u1'), /auteur/);
  const f = l.clore(s, 'auteur');
  assert.equal(f.ferme, true);
  assert.equal(l.voter(f, 'u1', ['o1']), 'Ce sondage est clos.');
});
