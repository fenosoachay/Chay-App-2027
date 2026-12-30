import test from "node:test";
import assert from "node:assert/strict";
import { isOnline, lastSeenLabel, noterHeureServeur, maintenantServeur } from "./presenceHorloge.js";

test("1.4.35 présence : horloge du téléphone corrigée par l'heure serveur", () => {
  const local = Date.now();
  noterHeureServeur(new Date(local + 5 * 60000).toISOString(), local); // téléphone en retard de 5 min
  assert.ok(Math.abs(maintenantServeur() - (Date.now() + 5 * 60000)) < 1000);
  assert.equal(isOnline(new Date(local + 4 * 60000).toISOString()), true);
  assert.equal(isOnline(new Date(local - 60000).toISOString()), false);
  assert.equal(lastSeenLabel(new Date(local + 5 * 60000).toISOString()), "Actif maintenant");
  noterHeureServeur("2001-01-01T00:00:00Z", local); // écart aberrant : ignoré
  assert.ok(Math.abs(maintenantServeur() - (Date.now() + 5 * 60000)) < 1000);
  noterHeureServeur(new Date(local).toISOString(), local);
  assert.equal(isOnline("pas une date"), false);
  assert.equal(lastSeenLabel(null), "hors ligne");
});
