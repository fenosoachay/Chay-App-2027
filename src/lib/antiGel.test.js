// 1.4.27 : protections contre l'écran figé.
import test from "node:test";
import assert from "node:assert/strict";
import { doitDebloquer, dureeGel, SEUIL_GEL_MS } from "./antiGel.js";

test("page débloquée seulement quand aucune fenêtre n'est ouverte", () => {
  assert.equal(doitDebloquer({ pointerEventsBody: "none", defilementVerrouille: false, modalOuvert: false }), true);
  assert.equal(doitDebloquer({ pointerEventsBody: "", defilementVerrouille: true, modalOuvert: false }), true);
  assert.equal(doitDebloquer({ pointerEventsBody: "none", defilementVerrouille: true, modalOuvert: true }), false);
  assert.equal(doitDebloquer({ pointerEventsBody: "", defilementVerrouille: false, modalOuvert: false }), false);
});

test("gel compté à partir de 4 s de retard", () => {
  assert.equal(dureeGel(1000, 1000 + SEUIL_GEL_MS - 1), 0);
  assert.equal(dureeGel(1000, 1000 + 6500), 6500);
});

test("rendu allégé sur les téléphones modestes", async () => {
  const { appareilModeste } = await import("./renduLeger.js");
  assert.equal(appareilModeste({ deviceMemory: 4, hardwareConcurrency: 8 }), true);
  assert.equal(appareilModeste({ deviceMemory: 8, hardwareConcurrency: 4 }), true);
  assert.equal(appareilModeste({ deviceMemory: 8, hardwareConcurrency: 8 }), false);
  assert.equal(appareilModeste({}), false);
  assert.equal(appareilModeste(undefined), false);
});
