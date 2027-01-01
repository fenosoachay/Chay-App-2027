import test from "node:test";
import assert from "node:assert/strict";
import { VERSETS_FRONDE, indicesCaches, motNu, motsVerset, versetNiveau, versetsCollectionnes } from "./versetsFronde.js";
import { NIVEAUX, creerMonde } from "./fronde.js";

test("un verset par niveau, textes non vides", () => {
  assert.ok(VERSETS_FRONDE.length >= NIVEAUX.length);
  for (let n = 0; n < NIVEAUX.length; n++) assert.ok(versetNiveau(n).texte && versetNiveau(n).ref);
});

test("autant de mots cachés que de personnes (au plus le nombre de mots)", () => {
  for (let n = 0; n < NIVEAUX.length; n++) {
    const k = creerMonde(n).cibles.length;
    const v = versetNiveau(n);
    const c = indicesCaches(v.texte, k);
    assert.equal(c.length, Math.min(k, motsVerset(v.texte).length), `niveau ${n + 1}`);
    assert.deepEqual([...c].sort((a, b) => a - b), c);
  }
});

test("mot dévoilé sans ponctuation ; collection d'après le progrès", () => {
  assert.equal(motNu("berger:"), "berger");
  assert.equal(motNu("L'Eternel"), "L'Eternel");
  assert.deepEqual(versetsCollectionnes({ etoiles: { 1: 3, 2: 0, 4: 1 }, versets: [3] }), [1, 3, 4]);
  assert.deepEqual(versetsCollectionnes(null), []);
});
