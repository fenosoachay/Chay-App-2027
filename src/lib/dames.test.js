import test from "node:test";
import assert from "node:assert/strict";
import { compte, coupOrdinateur, coups, depart, gagnant, jouer, toutJouer } from "./dames.js";

test("dames : départ 12 pions chacun, 7 coups possibles pour les blancs", () => {
  const e = depart();
  assert.equal(compte(e, "w"), 12); assert.equal(compte(e, "b"), 12);
  assert.equal(coups(e).length, 7);
  assert.equal(gagnant(e), null);
});

test("dames : prise obligatoire, prise enchaînée, dame au bout", () => {
  const vide = () => ({ p: Array(64).fill(null), tour: "w", coups: 0 });
  let e = vide();
  e.p[5 * 8 + 2] = { c: "w", dame: false };
  e.p[4 * 8 + 3] = { c: "b", dame: false };
  e.p[2 * 8 + 5] = { c: "b", dame: false };
  e.p[7 * 8 + 6] = { c: "w", dame: false };
  const liste = coups(e);
  assert.equal(liste.length, 1); // la prise est obligatoire
  const r = jouer(e, liste[0]);
  assert.equal(r.encore, 3 * 8 + 4); // il peut reprendre
  const r2 = jouer(r.e, coups(r.e, r.encore)[0]);
  assert.equal(r2.encore, null);
  assert.equal(compte(r2.e, "b"), 0);
  assert.ok(r2.e.p[1 * 8 + 6]);
  assert.equal(gagnant(r2.e), "w");
  e = vide(); e.p[1 * 8 + 2] = { c: "w", dame: false }; e.p[7 * 8] = { c: "b", dame: false };
  const p = jouer(e, coups(e).find((m) => m.a === 0 * 8 + 1));
  assert.equal(p.e.p[1].dame, true);
});

test("dames : l'ordinateur joue une partie complète sans erreur", () => {
  let e = depart(); let n = 0;
  while (!gagnant(e) && n < 300) {
    const m = e.tour === "b" ? coupOrdinateur(e, () => 0.5) : coups(e)[0];
    e = toutJouer(e, m);
    n++;
  }
  // Partie finie, ou dames qui tournent en rond (l'écran limite la partie à 80 coups) : jamais d'erreur.
  assert.ok(gagnant(e) || compte(e, "w") + compte(e, "b") < 24);
});
