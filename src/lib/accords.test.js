import test from "node:test";
import assert from "node:assert/strict";
import { doigteGuitare, ecrireAccord, lireAccord, lireChordPro, lireTonalite, notesAccord, tonaliteDepart } from "./accords.js";

test("1.4.15 accords : lecture en Do Ré Mi et en C D E", () => {
  assert.deepEqual(lireAccord("Sol7"), { pc: 7, qualite: "7", basse: null, bemol: false });
  assert.equal(lireAccord("Lam").qualite, "m");
  assert.equal(lireAccord("Am").pc, 9);
  assert.equal(lireAccord("Ré/Fa#").basse, 6);
  assert.equal(lireAccord("Sib").pc, 10);
  assert.equal(lireAccord("Refrain"), null);
});

test("1.4.15 accords : notation et transposition", () => {
  assert.equal(ecrireAccord("Do", { notation: "en" }), "C");
  assert.equal(ecrireAccord("G", { notation: "fr" }), "Sol");
  assert.equal(ecrireAccord("Do", { demi: 2 }), "Ré");
  assert.equal(ecrireAccord("Lam7", { demi: -2, notation: "en" }), "Gm7");
  assert.equal(ecrireAccord("Ré/Fa#", { demi: 1 }), "Mib/Sol");
  assert.equal(ecrireAccord("Bb", { demi: 2, notation: "en" }), "C");
  assert.equal(ecrireAccord("Lam", { demi: 1, bemol: true }), "Sibm");
  assert.deepEqual(lireTonalite("Lam"), { pc: 9, mineur: true, bemol: false });
});

test("1.4.15 accords : paroles avec accords au-dessus des syllabes", () => {
  const l = lireChordPro("{c: Refrain}\n[Do]Ta grâce me [Sol]suffit\n\nSans accord");
  assert.deepEqual(l[0], { type: "titre", texte: "Refrain" });
  assert.deepEqual(l[1].morceaux, [{ accord: "Do", texte: "Ta grâce me " }, { accord: "Sol", texte: "suffit" }]);
  assert.equal(l[2].type, "vide");
  assert.deepEqual(l[3].morceaux, [{ accord: null, texte: "Sans accord" }]);
  assert.deepEqual(lireChordPro("[Do][Sol]Amen")[0].morceaux, [{ accord: "Do", texte: "" }, { accord: "Sol", texte: "Amen" }]);
});

test("1.4.15 accords : piano et guitare", () => {
  assert.deepEqual(notesAccord("Do"), [0, 4, 7]);
  assert.deepEqual(notesAccord("Lam"), [9, 0, 4]);
  assert.deepEqual(doigteGuitare("Sol").cordes, [3, 2, 0, 0, 0, 3]);
  assert.deepEqual(doigteGuitare("Fa"), { cordes: [1, 3, 3, 2, 1, 1], barre: 1 });
  assert.deepEqual(doigteGuitare("Sib"), { cordes: [-1, 1, 3, 3, 3, 1], barre: 1 });
});

test("1.4.15 accords : accords sur la ligne du dessus et texte de l'éditeur riche", () => {
  const l = lireChordPro("Do          Sol\nTa grâce me suffit");
  assert.deepEqual(l[0].morceaux, [{ accord: "Do", texte: "Ta grâce me " }, { accord: "Sol", texte: "suffit" }]);
  assert.deepEqual(lireChordPro("La la la")[0].morceaux, [{ accord: null, texte: "La la la" }]);
  const h = lireChordPro("<p>[Do]Ta grâce&nbsp;me [Sol]suffit</p><p>{c: Refrain}</p>");
  assert.deepEqual(h[0].morceaux, [{ accord: "Do", texte: "Ta grâce me " }, { accord: "Sol", texte: "suffit" }]);
  assert.deepEqual(h[1], { type: "titre", texte: "Refrain" });
  assert.deepEqual(tonaliteDepart("", l), { pc: 0, mineur: false, bemol: false });
});
