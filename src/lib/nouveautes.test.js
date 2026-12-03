// 1.4.12 : nouveautés de chaque version (src/lib/nouveautes.js).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { NOUVEAUTES, CATEGORIES, VERSION_ACTUELLE, comparerVersions, historique, nouveautesDepuis, versionPrecedente, versionVue } from "./nouveautes.js";

test("la version la plus récente est celle de l'APK (build.gradle)", () => {
  const gradle = fs.readFileSync(new URL("../../android/app/build.gradle", import.meta.url), "utf8");
  assert.equal(VERSION_ACTUELLE, gradle.match(/versionName "([^"]+)"/)[1]);
});

test("historique rangé du plus récent au plus ancien, sans doublon, catégories connues", () => {
  for (let i = 1; i < NOUVEAUTES.length; i++) assert.ok(comparerVersions(NOUVEAUTES[i - 1].version, NOUVEAUTES[i].version) > 0, NOUVEAUTES[i].version);
  for (const v of NOUVEAUTES) for (const it of v.items) {
    assert.ok(CATEGORIES[it.cat], `${v.version} : ${it.cat}`);
    assert.ok(it.titre.length > 3);
  }
});

test("comparer des versions", () => {
  assert.ok(comparerVersions("1.4.12", "1.4.9") > 0);
  assert.ok(comparerVersions("1.3.43", "1.4.0") < 0);
  assert.equal(comparerVersions("1.4.0", "1.4"), 0);
});

const L = [
  { version: "1.5.0", items: [] },
  { version: "1.4.13", items: [{ cat: "bible", titre: "C" }] },
  { version: "1.4.12", items: [{ cat: "bible", titre: "B" }] },
  { version: "1.4.11", items: [{ cat: "bible", titre: "A" }] },
];

test("quoi de neuf : seulement les versions plus récentes que celle déjà vue, avec du nouveau", () => {
  assert.deepEqual(nouveautesDepuis("1.4.12", "1.4.13", L).map((v) => v.version), ["1.4.13"]);
  assert.deepEqual(nouveautesDepuis("1.4.11", "1.4.13", L).map((v) => v.version), ["1.4.13", "1.4.12"]);
  assert.deepEqual(nouveautesDepuis("1.4.13", "1.5.0", L), []); // rien de nouveau pour les membres : pas de liste
  assert.deepEqual(nouveautesDepuis("1.4.13", "1.4.13", L), []); // même version
  assert.deepEqual(nouveautesDepuis(null, "1.4.13", L), []); // première installation
  assert.deepEqual(historique(L).map((v) => v.version), ["1.4.13", "1.4.12", "1.4.11"]);
});

test("version déjà vue : mise à jour depuis une version qui ne notait rien, ou première installation", () => {
  assert.equal(versionVue("1.4.12", true), "1.4.12");
  assert.equal(versionVue(null, true, "1.4.12"), versionPrecedente("1.4.12"));
  assert.equal(versionPrecedente("1.4.12"), "1.4.11");
  assert.equal(versionVue(null, false), null);
  assert.deepEqual(nouveautesDepuis(versionVue(null, true)).map((v) => v.version), [VERSION_ACTUELLE]);
});
