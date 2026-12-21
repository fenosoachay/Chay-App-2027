// Versions de la Bible visibles selon le niveau du compte. Lancement : node --test src/lib/bibleAcces.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { lireAcces, versionVisible } from "./bibleAccesRegles.js";

const acces = lireAcces(JSON.stringify({
  fra_darby: { lecture: "tous", comparateur: "membre" },
  fra_martin: { lecture: "vip", comparateur: "masquee" },
  fra_lsg: { lecture: "masquee", comparateur: "masquee" },
  mg: { lecture: "nimporte", comparateur: 3 },
}));
const utilisateur = { role: "user", niveau: "tous" };
const membre = { role: "user", niveau: "membre" };
const vip = { role: "user", niveau: "vip" };
const admin = { role: "admin", niveau: "tous" };

test("niveaux : Utilisateur < Membre < VIP ; masquée pour tous sauf admins", () => {
  assert.equal(versionVisible(acces, "fra_darby", "lecture", utilisateur), true);
  assert.equal(versionVisible(acces, "fra_darby", "comparateur", utilisateur), false);
  assert.equal(versionVisible(acces, "fra_darby", "comparateur", membre), true);
  assert.equal(versionVisible(acces, "fra_martin", "lecture", membre), false);
  assert.equal(versionVisible(acces, "fra_martin", "lecture", vip), true);
  assert.equal(versionVisible(acces, "fra_martin", "comparateur", vip), false);
  assert.equal(versionVisible(acces, "fra_martin", "comparateur", admin), true);
});

test("Louis Segond toujours visible ; valeurs inconnues = tous ; sans réglage = tout visible", () => {
  assert.equal(versionVisible(acces, "fra_lsg", "lecture", utilisateur), true);
  assert.deepEqual(acces.mg, { lecture: "tous", comparateur: "tous" });
  assert.equal(versionVisible({}, "eng_kjv", "comparateur", utilisateur), true);
  assert.deepEqual(lireAcces("pas du json"), {});
});

test("1.4.18 : déconnecté, seulement Louis Segond et malgache ; 1.4.31 : connecté, toutes, même sans Internet", async () => {
  const { versionProposee } = await import("./bibleAccesRegles.js");
  for (const id of ["fra_lsg", "mg"]) assert.equal(versionProposee(id, { enLigne: false, connecte: false }), true);
  for (const id of ["fra_darby", "eng_kjv"]) {
    assert.equal(versionProposee(id, { enLigne: false, connecte: true }), true);
    assert.equal(versionProposee(id, { enLigne: true, connecte: false }), false);
    assert.equal(versionProposee(id, { enLigne: true, connecte: true }), true);
  }
});
