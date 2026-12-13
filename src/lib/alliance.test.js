// Vocabulaire de l'Alliance (src/lib/alliance.js). Lancement : node --test src/lib/alliance.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { versAlliance } from "./alliance.js";

const T = "Testament";
test("français : accords (le/du/au, l'Ancien) et minuscules", () => {
  assert.equal(versAlliance(`Dans le Nouveau ${T} et l'Ancien ${T}`), "Dans la Nouvelle Alliance et l'Ancienne Alliance");
  assert.equal(versAlliance(`lettres du Nouveau ${T}, prophètes de l'Ancien ${T}`), "lettres de la Nouvelle Alliance, prophètes de l'Ancienne Alliance");
  assert.equal(versAlliance(`au Nouveau ${T}`), "à la Nouvelle Alliance");
  assert.equal(versAlliance(`nouveau ${T.toLowerCase()}`), "nouvelle alliance");
  assert.equal(versAlliance(`les deux ${T}s`), "les deux Alliances");
});
test("autres langues, et le mot seul (Écritures) n'est pas touché", () => {
  assert.equal(versAlliance(`Old ${T}`, "en"), "Old Covenant");
  assert.equal(versAlliance(`Nuevo ${T}o`, "es"), "Nuevo Pacto");
  assert.equal(versAlliance(`${T}a Vaovao`, "mg"), "Fanekena Vaovao");
  assert.equal(versAlliance(`là où il y a un ${T.toLowerCase()}`), `là où il y a un ${T.toLowerCase()}`);
});
