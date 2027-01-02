import test from "node:test";
import assert from "node:assert/strict";
import { DUREE_GEL_MS, appareilModeste, ecranFragile, gelRecent } from "./renduLeger.js";

test("1.4.37 : un gel vu allège le rendu 7 jours, pas pour toujours", () => {
  const maintenant = Date.parse("2027-01-10T12:00:00Z");
  assert.equal(gelRecent(String(maintenant - 3600 * 1000), maintenant), true);
  assert.equal(gelRecent(String(maintenant - DUREE_GEL_MS - 1), maintenant), false);
  assert.equal(gelRecent("1", maintenant), false); // ancienne valeur (avant 1.4.37) : oubliée
  assert.equal(gelRecent(null, maintenant), false);
});

test("écran fragile : Huawei / Honor, Android 9 ou plus ancien", () => {
  assert.equal(ecranFragile({ userAgent: "Mozilla/5.0 (Linux; Android 9; SM-G960F)" }), true);
  assert.equal(ecranFragile({ userAgent: "Mozilla/5.0 (Linux; Android 14; 23021RAA2Y)" }), false);
  assert.equal(ecranFragile({ userAgent: "Mozilla/5.0 (Linux; Android 12; HONOR X8)" }), true);
  assert.equal(appareilModeste({ deviceMemory: 4, userAgent: "Android 14" }), true);
});
