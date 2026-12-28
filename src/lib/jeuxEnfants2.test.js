import assert from "node:assert/strict";
import test from "node:test";
import { DESSINS, partiePoints, placeNumero, pointTouche, repartir } from "./pointsARelier.js";
import { IMAGES, initiale, nbPaires, partieRelier } from "./relier.js";
import { SCENES, differenceTouchee, nbDifferences, partieDifferences } from "./differences.js";

test("points à relier : 9 dessins, le bon nombre de points, tous les coins gardés, dans le cadre", () => {
  assert.equal(DESSINS.length, 9);
  for (let n = 1; n <= 9; n += 1) {
    const { dessin, points } = partiePoints(n);
    assert.equal(points.length, dessin.points);
    assert.ok(dessin.points >= dessin.coins.length, dessin.nom);
    for (const c of dessin.coins) assert.ok(points.some((p) => p[0] === c[0] && p[1] === c[1]), `${dessin.nom} garde ${c}`);
    for (const [x, y] of points) assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100);
    assert.deepEqual(points[0], dessin.coins[0]);
  }
  assert.equal(partiePoints(1).points.length, 8);
  assert.equal(partiePoints(9).points.length, 40);
});

test("points à relier : répartition et toucher", () => {
  const p = repartir([[0, 0], [100, 0], [100, 10]], 6);
  assert.equal(p.length, 6);
  assert.deepEqual(p[0], [0, 0]);
  assert.equal(pointTouche([[10, 10], [50, 50]], 12, 11, 5), 0);
  assert.equal(pointTouche([[10, 10], [50, 50]], 30, 30, 5), -1);
  const [x] = placeNumero([[0, 50], [100, 50], [50, 0]], 0, 5);
  assert.ok(x < 0); // numéro posé vers l'extérieur
});

test("relie : bonnes paires, colonne de droite mélangée, lettres uniques", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map(nbPaires), [3, 4, 5, 3, 4, 5, 3, 4, 5]);
  assert.equal(new Set(IMAGES.map(([, m]) => initiale(m))).size, IMAGES.length);
  assert.equal(initiale("Étoile"), "E");
  for (let n = 1; n <= 9; n += 1) {
    for (let g = 1; g <= 20; g += 1) {
      const r = partieRelier(n, g);
      assert.equal(r.gauche.length, nbPaires(n));
      assert.deepEqual([...r.gauche.map((x) => x.id)].sort(), [...r.droite.map((x) => x.id)].sort());
      assert.ok(!r.droite.every((x, i) => x.id === r.gauche[i].id), "pas dans le même ordre");
    }
  }
  const petits = partieRelier(1, 3);
  for (const g of petits.gauche) assert.equal(petits.droite.find((d) => d.id === g.id).texte.length, Number(g.texte));
  const moyens = partieRelier(4, 3);
  assert.ok(moyens.droite.every((d) => /^[a-z]+$/.test(d.texte)));
});

test("différences : 3, 5 puis 7 ; l'image du bas diffère vraiment ; toucher", () => {
  assert.deepEqual([1, 4, 7].map(nbDifferences), [3, 5, 7]);
  for (const s of SCENES) {
    assert.ok(s.changements.length >= 7, s.nom);
    for (const c of s.changements) {
      if (c.cible) assert.ok(s.elements.some((e) => e.id === c.cible), `${s.nom} : ${c.cible}`);
      assert.ok(c.zone[0] >= 0 && c.zone[0] <= 100 && c.zone[1] >= 0 && c.zone[1] <= 62);
    }
  }
  for (let n = 1; n <= 9; n += 1) {
    const p = partieDifferences(n, 11 + n);
    assert.equal(p.choisis.length, nbDifferences(n));
    assert.notDeepEqual(p.elementsB, p.elementsA);
    const c = p.choisis[0];
    assert.equal(differenceTouchee(p.choisis, [], c.zone[0], c.zone[1]).id, c.id);
    assert.equal(differenceTouchee(p.choisis, [c.id], c.zone[0], c.zone[1])?.id === c.id, false);
  }
});
