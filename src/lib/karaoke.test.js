import test from "node:test";
import assert from "node:assert/strict";
import { ligneActive, lireSynchro } from "./karaoke.js";
import { lignesParole, texteDeHtml } from "./texteHtml.js";

test("1.4.15 karaoké : lignes de la parole depuis l'éditeur riche", () => {
  assert.equal(texteDeHtml("<p>Ta grâce&nbsp;me</p><p>suffit<br>Amen &amp; amen</p>"), "Ta grâce me\nsuffit\nAmen & amen");
  assert.deepEqual(lignesParole("<p>Un</p><p></p><p> Deux </p>"), ["Un", "Deux"]);
});

test("1.4.15 karaoké : temps enregistrés et ligne active", () => {
  assert.deepEqual(lireSynchro("[1.234, 5, 9]"), [1.23, 5, 9]);
  assert.deepEqual(lireSynchro("abîmé"), []);
  assert.deepEqual(lireSynchro([3, 2]), [3]);
  const t = [2, 5, 9];
  assert.equal(ligneActive(t, 0), -1);
  assert.equal(ligneActive(t, 5.2), 1);
  assert.equal(ligneActive(t, 30), 2);
});
