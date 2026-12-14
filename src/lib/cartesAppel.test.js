import test from "node:test";
import assert from "node:assert/strict";
import { appelDuMessage, carteAppel, dureeAppel } from "./cartesAppel.js";

test("durées", () => {
  assert.equal(dureeAppel(35), "35 s");
  assert.equal(dureeAppel(130), "2 min");
  assert.equal(dureeAppel(3900), "1 h 05");
});

test("anciens messages reconnus, « 0 s » devient un appel annulé", () => {
  assert.deepEqual(appelDuMessage({ text: "📞 Appel vocal · 2 min" }), { type: "audio", statut: "termine", duree: 120 });
  assert.deepEqual(appelDuMessage({ text: "🎥 Appel vidéo · 38 s" }), { type: "video", statut: "termine", duree: 38 });
  assert.equal(appelDuMessage({ text: "📞 Appel vocal · 0 s" }).statut, "annule");
  assert.deepEqual(appelDuMessage({ text: "🎥 Appel vidéo manqué" }), { type: "video", statut: "manque", duree: 0 });
  assert.equal(appelDuMessage({ text: "Bonjour" }), null);
  assert.equal(appelDuMessage({ text: "x", appel: { type: "audio", statut: "refuse" } }).statut, "refuse");
});

test("titre selon qui lit la carte", () => {
  assert.equal(carteAppel({ type: "video", statut: "manque" }, false).titre, "Appel vidéo manqué");
  assert.equal(carteAppel({ type: "video", statut: "manque" }, false).rouge, true);
  assert.equal(carteAppel({ type: "video", statut: "manque" }, true).titre, "Pas de réponse");
  assert.equal(carteAppel({ type: "audio", statut: "termine", duree: 120 }, true).detail, "2 min");
  assert.equal(carteAppel({ type: "audio", statut: "occupe" }, true).titre, "Occupé");
});
