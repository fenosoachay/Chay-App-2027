import test from "node:test";
import assert from "node:assert/strict";
import { feteActive, etatFete, lignesTexte, texteA, decorationsA } from "./fetes.js";

const noel = { id: "n", actif: true, debut: "2026-12-14 00:00:00.000Z", fin: "2026-12-25 22:59:00.000Z", texte: "Joyeux Noël !\n\nArahaba tratry ny Krismasy !", positions_texte: ["haut", "site"], decorations: ["neige", "neige", "inconnue", "guirlande"], lieux_deco: ["partout"] };
const an = { id: "a", actif: true, debut: "2026-12-20T00:00:00Z", fin: "2027-01-02T00:00:00Z", decorations: ["feux"], lieux_deco: ["accueil"] };

test("fête en cours : la plus récemment commencée", () => {
  assert.equal(feteActive([noel, an], Date.parse("2026-12-15T12:00:00Z"))?.id, "n");
  assert.equal(feteActive([noel, an], Date.parse("2026-12-21T12:00:00Z"))?.id, "a");
  assert.equal(feteActive([noel, an], Date.parse("2027-02-01T00:00:00Z")), null);
  assert.equal(feteActive([{ ...noel, actif: false }], Date.parse("2026-12-15T12:00:00Z")), null);
});

test("état, lignes du texte, emplacements", () => {
  assert.equal(etatFete(noel, Date.parse("2026-12-01T00:00:00Z")), "programmee");
  assert.equal(etatFete(noel, Date.parse("2026-12-15T00:00:00Z")), "en_cours");
  assert.equal(etatFete(noel, Date.parse("2027-01-01T00:00:00Z")), "terminee");
  assert.deepEqual(lignesTexte(noel), ["Joyeux Noël !", "Arahaba tratry ny Krismasy !"]);
  assert.equal(texteA(noel, "haut"), true);
  assert.equal(texteA(noel, "bas"), false);
  assert.deepEqual(decorationsA(noel, "accueil"), ["neige", "guirlande"]);
  assert.deepEqual(decorationsA(an, "connexion"), []);
});
