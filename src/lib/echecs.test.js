import test from "node:test";
import assert from "node:assert/strict";
import { coupOrdinateur, coups, depart, enEchec, fin, jouer, materiel } from "./echecs.js";

const perft = (e, n) => (n === 0 ? 1 : coups(e).reduce((s, m) => s + perft(jouer(e, m), n - 1), 0));
const sq = (s) => (8 - Number(s[1])) * 8 + (s.charCodeAt(0) - 97);
const joue = (e, de, a) => { const m = coups(e).find((x) => x.de === sq(de) && x.a === sq(a)); assert.ok(m, `${de}-${a} légal`); return jouer(e, m); };

test("échecs : nombre de coups légaux exact depuis le départ (20, 400, 8 902)", () => {
  const e = depart();
  assert.equal(perft(e, 1), 20);
  assert.equal(perft(e, 2), 400);
  assert.equal(perft(e, 3), 8902);
});

test("échecs : mat du berger, roque, prise en passant, promotion", () => {
  let e = depart();
  for (const [a, b] of [["e2", "e4"], ["e7", "e5"], ["d1", "h5"], ["b8", "c6"], ["f1", "c4"], ["g8", "f6"], ["h5", "f7"]]) e = joue(e, a, b);
  assert.equal(fin(e), "mat");
  assert.ok(enEchec(e));
  // roque : libérer f1, g1
  e = depart();
  for (const [a, b] of [["g1", "f3"], ["a7", "a6"], ["e2", "e3"], ["a6", "a5"], ["f1", "e2"], ["a5", "a4"]]) e = joue(e, a, b);
  e = joue(e, "e1", "g1");
  assert.equal(e.p[sq("g1")], "K"); assert.equal(e.p[sq("f1")], "R");
  // prise en passant
  e = depart();
  for (const [a, b] of [["e2", "e4"], ["a7", "a6"], ["e4", "e5"], ["d7", "d5"]]) e = joue(e, a, b);
  e = joue(e, "e5", "d6");
  assert.equal(e.p[sq("d5")], "");
  // promotion
  e = { p: Array(64).fill(""), tour: "w", roque: { K: false, Q: false, k: false, q: false }, ep: -1, demi: 0 };
  e.p[sq("a7")] = "P"; e.p[sq("e1")] = "K"; e.p[sq("h8")] = "k";
  e = joue(e, "a7", "a8");
  assert.equal(e.p[sq("a8")], "Q");
  assert.equal(materiel(e), 9);
});

test("échecs : l'ordinateur prend une dame offerte", () => {
  let e = depart();
  for (const [a, b] of [["e2", "e4"], ["d7", "d5"], ["d1", "g4"]]) e = joue(e, a, b);
  const m = coupOrdinateur(e, () => 0);
  assert.equal(e.p[m.a], "Q"); // c8xg4
});
