// 1.4.38 — Jeux en ligne : règles des défis (lib/defis.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chargerLib } from './charger-cjs.mjs';

const d = chargerLib('defis.js');

test('points : le plus rapide marque le plus (1 000 à 0 s, 500 à 15 s), 0 si faux ou trop tard', () => {
  assert.equal(d.pointsReponse(true, 0), 1000);
  assert.equal(d.pointsReponse(true, 7500), 750);
  assert.equal(d.pointsReponse(true, 15000), 500);
  assert.equal(d.pointsReponse(true, 16500), 500); // grâce réseau (2 s)
  assert.equal(d.pointsReponse(true, 17100), 0);
  assert.equal(d.pointsReponse(false, 100), 0);
});

test('étapes : 3 tirées au sort, toutes différentes, au moins une de la Bible ; ou choisies et nettoyées', () => {
  for (let k = 0; k < 80; k++) {
    let x = (k + 1) / 97;
    const e = d.etapesAleatoires(() => { x = (x * 9301 + 0.49297) % 1; return x; });
    assert.equal(e.length, 3);
    assert.equal(new Set(e.map((s) => s.type)).size, 3);
    assert.ok(e.some((s) => s.type === 'trivia' || s.type === 'enigmes'));
    for (const s of e) assert.equal(s.n, d.estJeu(s.type) ? 1 : s.type === 'trivia' ? 8 : 5);
  }
  assert.equal(d.etapesAleatoires(() => 0.3).length, 3); // même avec un tirage qui se répète
  assert.deepEqual(d.nettoyerEtapes([{ type: 'trivia', n: 50 }, { type: 'enigmes', n: 1 }, { type: 'billard', n: 9 }]),
    [{ type: 'trivia', n: 15 }, { type: 'enigmes', n: 3 }, { type: 'billard', n: 1 }]);
  assert.equal(d.nettoyerEtapes([{ type: 'poker', n: 5 }]), null);
  assert.equal(d.nettoyerEtapes(new Array(9).fill({ type: 'trivia', n: 5 })).length, 5);
});

test('jeux : 11 jeux, score de 0 à 1 000, partie trop courte ou hors délai = 0', () => {
  assert.equal(Object.keys(d.JEUX).length, 11);
  assert.equal(d.pointsJeu('billard', 640, 40000), 640);
  assert.equal(d.pointsJeu('billard', 5000, 40000), 1000);
  assert.equal(d.pointsJeu('billard', 640, 2000), 0); // trop rapide pour être vrai
  assert.equal(d.pointsJeu('billard', 640, 200000), 0); // hors délai
  assert.equal(d.pointsJeu('trivia', 640, 40000), 0);
  assert.equal(d.limiteMs('echecs'), 300000);
  assert.equal(d.limiteMs('trivia'), 15000);
});

test('énigmes : 40 « Qui suis-je ? », 4 options, réponse valide ; sans la réponse côté téléphone', () => {
  assert.ok(d.ENIGMES.length >= 40);
  for (const e of d.ENIGMES) { assert.equal(e.o.length, 4); assert.ok(['A', 'B', 'C', 'D'].includes(e.r)); }
  const p = d.enigmePublique(0);
  assert.ok(p.texte.startsWith('Qui suis-je ?'));
  assert.equal(Object.keys(p.options).length, 4);
  assert.equal(JSON.stringify(p).includes('"r"'), false);
});

test('fin d\'étape : à plusieurs on attend les autres (20 s au plus) ; solo et défi du jour continuent tout de suite', () => {
  const etapes = [{ questions: [{}, {}] }, { questions: [{}] }];
  const moi = { etape: 0, question: 2, fin_etape: 1000 };
  const lent = { etape: 0, question: 1 };
  assert.equal(d.peutContinuer({ mode: 'multi', etapes, moi, autres: [lent], maintenant: 5000 }), false);
  assert.equal(d.peutContinuer({ mode: 'multi', etapes, moi, autres: [lent], maintenant: 21000 }), true);
  assert.equal(d.peutContinuer({ mode: 'multi', etapes, moi, autres: [{ ...lent, quitte: true }], maintenant: 5000 }), true);
  assert.equal(d.peutContinuer({ mode: 'multi', etapes, moi, autres: [{ etape: 0, question: 2 }], maintenant: 5000 }), true);
  assert.equal(d.peutContinuer({ mode: 'solo', etapes, moi, autres: [], maintenant: 1001 }), true);
  assert.equal(d.position(etapes, { etape: 1, question: 1 }).fini, true);
});

test('classement, code et jour à Paris', () => {
  const c = d.classer([{ nom: 'B', points: 900, temps: 5000 }, { nom: 'A', points: 900, temps: 3000 }, { nom: 'C', points: 1200 }]);
  assert.deepEqual(c.map((x) => x.nom), ['C', 'A', 'B']);
  assert.match(d.genererCode(() => 0.3), /^[A-HJ-NP-Z]{4}$/);
  assert.equal(d.jourParis(new Date('2027-01-01T23:30:00Z')), '2027-01-02'); // hiver : +1 h
  assert.equal(d.jourParis(new Date('2027-07-01T22:30:00Z')), '2027-07-02'); // été : +2 h
  assert.equal(d.jourParis(new Date('2027-07-01T21:30:00Z')), '2027-07-01');
});
