import test from "node:test";
import assert from "node:assert/strict";
import { chargerJusquaReussir } from "./cibleMedia.js";

test("1.4.35 cible : réessaie après une erreur réseau, s'arrête si la page est quittée", async () => {
  let n = 0;
  const attentes = [];
  const r = await chargerJusquaReussir(async () => { n++; if (n < 3) throw new Error("réseau"); return "ok"; },
    { attendre: async (ms) => { attentes.push(ms); } });
  assert.equal(r, "ok");
  assert.deepEqual(attentes, [2000, 4000]);
  let vivant = true;
  const r2 = await chargerJusquaReussir(async () => { throw new Error("x"); },
    { actif: () => vivant, attendre: async () => { vivant = false; } });
  assert.equal(r2, null);
});

test("1.4.35 cible : 404/403 = introuvable ; erreur réseau = on réessaie", async () => {
  const { lireOuNull, estIntrouvable } = await import("./cibleMedia.js");
  assert.equal(estIntrouvable({ status: 404 }), true);
  assert.equal(estIntrouvable({ status: 0 }), false);
  assert.equal(await lireOuNull(Promise.reject({ status: 404 })), null);
  await assert.rejects(lireOuNull(Promise.reject({ status: 0 })));
  assert.equal(await lireOuNull(Promise.resolve("r")), "r");
});
