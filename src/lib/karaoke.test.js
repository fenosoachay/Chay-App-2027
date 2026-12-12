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

test("1.4.15 karaoké : minutes et temps proposés", async () => {
  const { enMinutes, depuisMinutes, proposerTemps } = await import("./karaoke.js");
  assert.equal(enMinutes(65.5), "1:05.5");
  assert.equal(enMinutes(5), "0:05");
  assert.equal(depuisMinutes("1:05"), 65);
  assert.equal(depuisMinutes("1:05,5"), 65.5);
  assert.equal(depuisMinutes("42"), 42);
  assert.equal(depuisMinutes("1:75"), null);
  assert.equal(depuisMinutes("abc"), null);
  const p = proposerTemps(["court", "une ligne bien plus longue"], 100, { debut: 10, fin: 90 });
  assert.equal(p[0], 10);
  assert.ok(p[1] > 10 && p[1] < 50);
  assert.deepEqual(proposerTemps(["a"], 0), []);
});

test("1.4.15 karaoké : lignes et fond", async () => {
  const { lireLignes, lireFond, cssFond } = await import("./karaoke.js");
  assert.deepEqual(lireLignes('[{"t":5,"texte":" B "},{"t":1,"texte":"A"},{"t":null,"texte":"sans temps"},{"t":3,"texte":""}]'), [{ t: 1, texte: "A" }, { t: 5, texte: "B" }]);
  assert.deepEqual(lireLignes("abîmé"), []);
  assert.deepEqual(lireFond("#111111, #222222,#zzz"), ["#111111", "#222222"]);
  assert.equal(lireFond("#111111"), null);
  assert.equal(cssFond(["#111111", "#222222"]), "linear-gradient(160deg, #111111, #222222)");
});

test("1.4.16 : animations au choix et avancement de la phrase chantée", async () => {
  const { ANIMATIONS_KARAOKE, lireAnimation, avancementLigne } = await import("./karaoke.js");
  assert.equal(ANIMATIONS_KARAOKE.length, 5);
  assert.equal(lireAnimation("flou"), "flou");
  assert.equal(lireAnimation("inconnue"), "");
  assert.equal(lireAnimation(""), "");
  assert.equal(avancementLigne([0, 10, 20], 0, 5), 0.5);
  assert.equal(avancementLigne([0, 10, 20], 1, 25), 1);
  assert.equal(avancementLigne([0, 10, 20], 2, 22), 0.5); // dernière ligne : 4 s par défaut
  assert.equal(avancementLigne([0, 10, 20], -1, 0), 0);
});

test("1.4.17 : dupliquer des lignes : copies sans temps après la dernière choisie", async () => {
  const { dupliquerLignes } = await import("./karaoke.js");
  let n = 0;
  const l = [{ cle: "a", temps: "0:01", texte: "A" }, { cle: "b", temps: "0:05", texte: "B" }, { cle: "c", temps: "0:09", texte: "C" }];
  const r = dupliquerLignes(l, new Set(["a", "b"]), () => `n${++n}`);
  assert.deepEqual(r.map((x) => x.texte), ["A", "B", "A", "B", "C"]);
  assert.deepEqual(r.slice(2, 4).map((x) => [x.cle, x.temps]), [["n1", ""], ["n2", ""]]);
  assert.equal(dupliquerLignes(l, new Set(), () => "x"), l);
});
