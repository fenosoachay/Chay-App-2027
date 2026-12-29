import test from "node:test";
import assert from "node:assert/strict";
import { doigteGuitare, ecrireAccord, ligneAccordsTexte, lignePartition, lireAccord, lireChordPro, lireTonalite, notesAccord, tonaliteDepart } from "./accords.js";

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

test("1.4.21 partition : accords au-dessus de la bonne lettre, crochets ou ligne d'accords", () => {
  const [a] = lireChordPro("[Em]Lève-[D]toi");
  const p = lignePartition(a.morceaux);
  assert.equal(p.paroles, "Lève-toi");
  assert.deepEqual(p.accords.map((x) => [x.col, x.nom]), [[0, "Em"], [5, "D"]]);
  assert.equal(ligneAccordsTexte(p.accords), "Em   D");
  const [b] = lireChordPro("Em     D\nPeuple puissant");
  const q = lignePartition(b.morceaux);
  assert.equal(q.paroles, "Peuple puissant");
  assert.equal(ligneAccordsTexte(q.accords), "Em     D");
});

test("1.4.21 partition : deux accords collés restent séparés, accords seuls, notation", () => {
  const [a] = lireChordPro("[C][Am]Seigneur");
  const p = lignePartition(a.morceaux, (x) => (x === "Am" ? "Lam" : "Do"));
  assert.equal(ligneAccordsTexte(p.accords), "Do Lam");
  assert.equal(p.paroles, "   Seigneur");
  const [b] = lireChordPro("[Em] [D]");
  const q = lignePartition(b.morceaux);
  assert.equal(q.accords.length, 2);
  assert.ok(q.accords[1].col >= 3);
});

test("1.4.31 : couleurs de l'éditeur gardées dans les notes des musiciens", async () => {
  const { segmentsColores } = await import("./accords.js");
  const html = '<p><span style="color: rgb(230, 0, 0);">[Do]Ta grâce</span> me [Sol]suffit</p><p><span style="color: #00f">Do        Sol</span></p><p>Amen amen</p>';
  const l = lireChordPro(html);
  const p1 = lignePartition(l[0].morceaux);
  assert.equal(p1.paroles, "Ta grâce me suffit");
  assert.equal(p1.accords[0].couleur, "rgb(230, 0, 0)");
  assert.equal(p1.accords[1].couleur, undefined);
  assert.deepEqual(segmentsColores(p1.paroles, p1.couleurs), [
    { texte: "Ta grâce", couleur: "rgb(230, 0, 0)" },
    { texte: " me suffit", couleur: null },
  ]);
  const p2 = lignePartition(l[1].morceaux);
  assert.equal(p2.accords[0].couleur, "#00f");
  assert.ok(!p2.couleurs || p2.couleurs.every((c) => c === null));
  // Couleur dangereuse ignorée, texte sans couleur inchangé.
  const sale = lignePartition(lireChordPro('<p><span style="color: url(x)">[Do]La</span></p>')[0].morceaux);
  assert.equal(sale.couleurs, undefined);
  assert.deepEqual(lireChordPro("<p>[Do]Amen</p>")[0].morceaux, [{ accord: "Do", texte: "Amen" }]);
});

test("1.4.34 notes accrochées : conversion des lignes de notes, aller-retour en crochets, couleurs", async () => {
  const { modeleAccords, htmlDepuisModele, motsLigne, noteValide, blocsPartition } = await import("./accords.js");
  const m = modeleAccords("E       G#\nDans ce lieu saint");
  assert.equal(m.length, 1);
  assert.equal(m[0].texte, "Dans ce lieu saint");
  assert.deepEqual(Object.keys(m[0].accords).map(Number), [0, 8]);
  assert.equal(m[0].accords[8].accord, "G#");
  const html = htmlDepuisModele(m);
  assert.equal(html, "<p>[E]Dans ce [G#]lieu saint</p>");
  // Aller-retour stable (plusieurs enregistrements ne changent rien).
  assert.equal(htmlDepuisModele(modeleAccords(html)), html);
  // Lignes vides, titres, couleurs et caractères spéciaux.
  const riche = '<p>{c: Refrain}</p><p><br></p><p><span style="color: #e60000;">[C]Gloire</span> &amp; <b>paix</b></p>';
  const m2 = modeleAccords(riche);
  assert.deepEqual(m2.map((l) => l.type), ["titre", "vide", "ligne"]);
  const h2 = htmlDepuisModele(m2);
  assert.equal(htmlDepuisModele(modeleAccords(h2)), h2);
  assert.match(h2, /<span style="color: #e60000;">\[C\]<\/span><span style="color: #e60000;">Gloire<\/span> &amp; paix/);
  // Mots touchables, notes sur une espace ou en fin de ligne.
  const l = { texte: "Je  viens", accords: { 2: { accord: "D" }, 9: { accord: "A" } } };
  assert.deepEqual(motsLigne(l).map((x) => [x.debut, x.texte]), [[0, "Je"], [2, " "], [4, "viens"], [9, ""]]);
  assert.equal(noteValide(" G# "), "G#");
  assert.equal(noteValide("Ré/Fa#"), "Ré/Fa#");
  assert.equal(noteValide("Bonjour"), "");
  // Blocs : coupure entre les mots, jamais sous une note qui déborde.
  const blocs = blocsPartition({ paroles: "a b cde", accords: [{ col: 0, nom: "G#m7", accord: "G#m7" }, { col: 4, nom: "C", accord: "C" }] });
  assert.deepEqual(blocs.map((b) => b.texte), ["a b ", "cde"]);
  assert.deepEqual(blocs[1].accords.map((a) => a.col), [0]);
  assert.equal(blocs.map((b) => b.texte).join(""), "a b cde");
});

test("1.4.34 lignes instrumentales : écart régulier, aller-retour, affichage en notes seules", async () => {
  const { ligneInstrumentale, estInstrumentale, notesDeLigne, htmlDepuisModele, modeleAccords, lireChordPro, lignePartition } = await import("./accords.js");
  const l = ligneInstrumentale(["C", "G", "Am", "F"]);
  assert.ok(estInstrumentale(l));
  const html = htmlDepuisModele([{ type: "titre", texte: "Intro" }, l]);
  assert.equal(html, "<p>{c: Intro}</p><p>[C]     [G]     [Am]      [F]     </p>");
  const m = modeleAccords(html);
  assert.ok(estInstrumentale(m[1]));
  assert.deepEqual(notesDeLigne(m[1]), ["C", "G", "Am", "F"]);
  const p = lignePartition(lireChordPro(html)[1].morceaux);
  assert.equal(p.paroles, "");
  assert.deepEqual(p.accords.map((a) => a.col), [0, 5, 10, 16]);
  // Ancienne ligne de notes seules (sans paroles en dessous) : reconnue aussi.
  assert.ok(estInstrumentale(modeleAccords("C    G    Am")[0]));
});
