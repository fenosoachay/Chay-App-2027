// 1.4.16 : version Google Play : la mise à jour se fait dans l'app, jamais sur la fiche du Play Store.
// Lancement : node --test src/lib/miseAJourPlay.test.js
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const lire = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

test("plugin natif : immédiate, sinon flexible, sinon « indisponible » ; plus de fiche Play Store", () => {
  const java = lire("android/app/src/main/java/io/chay/app/ChayMiseAJourPlugin.java");
  assert.doesNotMatch(java, /market:\/\/|play\.google\.com\/store/);
  assert.match(java, /AppUpdateType\.IMMEDIATE/);
  assert.match(java, /AppUpdateType\.FLEXIBLE/);
  assert.match(java, /completeUpdate\(\)/);
  assert.match(java, /"indisponible"/);
});

test("écrans : « indisponible » expliqué dans l'app ; bouton seulement si Google Play a la mise à jour", () => {
  for (const p of ["src/components/home/AboutDialog.jsx", "src/components/MiseAJourObligatoire.jsx"]) {
    assert.match(lire(p), /r\?\.etat === "indisponible"/, p);
  }
  assert.match(lire("src/components/home/AboutDialog.jsx"), /\(!r \|\| !r\.disponible\) && info/);
});
