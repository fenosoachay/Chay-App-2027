// Les chants (src/lib/chants.js). Lancement : node --test src/lib/chants.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { assemblerChants, couleurChant, COULEURS_CHANTS } from "./chants.js";

test("chants dans l'ordre, paroles disparues écartées", () => {
  const r = assemblerChants(
    [{ id: "c2", parole_id: "p2", order: 2 }, { id: "c1", parole_id: "p1", order: 1 }, { id: "c3", parole_id: "absente", order: 3 }],
    [{ id: "p1", title: "Un" }, { id: "p2", title: "Deux" }],
  );
  assert.deepEqual(r.map((c) => c.parole.title), ["Un", "Deux"]);
});
test("couleurs en boucle", () => {
  assert.equal(couleurChant(0), COULEURS_CHANTS[0]);
  assert.equal(couleurChant(COULEURS_CHANTS.length + 1), COULEURS_CHANTS[1]);
});
