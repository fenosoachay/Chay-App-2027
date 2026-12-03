// 1.4.11 : assistant biblique hors connexion (src/lib/assistantBiblique.js), sur les vraies Bibles.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { motsCles, trouverReference, indexerBible, chercherVersets, trouverNote, repondre, lireReferences, devinerLangue, TEXTES } from "./assistantBiblique.js";

const charger = (f) => indexerBible(JSON.parse(fs.readFileSync(new URL(`../../public/data/bibles/${f}`, import.meta.url))));
const FR = charger("lsg1910_fr_CORRIGE.json");
const EN = charger("kjv_en.json");
const ES = charger("rv1909_es.json");

test("les trois Bibles ont 66 livres et environ 31 000 versets", () => {
  for (const idx of [FR, EN, ES]) {
    assert.equal(new Set(idx.map((v) => v.livre)).size, 66);
    assert.ok(idx.length > 30000, String(idx.length));
  }
  assert.ok(ES.find((v) => v.livre === "JHN" && v.chapitre === 3 && v.verset === 16).texte.startsWith("Porque de tal manera"));
});

test("mots-clés sans mots vides, dans chaque langue", () => {
  assert.deepEqual(motsCles("Qui est Melchisédek ?", "fr"), ["melchisedek"]);
  assert.deepEqual(motsCles("What does the Bible say about forgiveness?", "en"), ["forgiveness"]);
  assert.deepEqual(motsCles("¿Qué dice la Biblia sobre el perdón?", "es"), ["perdon"]);
});

test("références en français, anglais, espagnol", () => {
  assert.deepEqual(trouverReference("Jean 3:16"), { livre: "JHN", chapitre: 3, debut: 16, fin: 16 });
  assert.deepEqual(trouverReference("que dit 1 Jean 4.8 ?"), { livre: "1JN", chapitre: 4, debut: 8, fin: 8 });
  assert.deepEqual(trouverReference("Hébreux 7:1-3"), { livre: "HEB", chapitre: 7, debut: 1, fin: 3 });
  assert.deepEqual(trouverReference("1er Rois 2"), { livre: "1KI", chapitre: 2, debut: null, fin: null });
  assert.deepEqual(trouverReference("John 3:16"), { livre: "JHN", chapitre: 3, debut: 16, fin: 16 });
  assert.deepEqual(trouverReference("Salmos 23"), { livre: "PSA", chapitre: 23, debut: null, fin: null });
  assert.equal(trouverReference("Qui est Jean ?"), null);
  assert.equal(lireReferences("Genèse 14:18-20; Hébreux 7:1-3").length, 2);
});

test("versets trouvés : Melchisédek dans Genèse et Hébreux", () => {
  const { versets, total } = chercherVersets(FR, ["melchisedek"]);
  assert.ok(total >= 8, String(total));
  assert.ok(versets.some((v) => v.livre === "GEN" || v.livre === "HEB" || v.livre === "PSA"));
});

test("anglais et espagnol cherchent dans leur Bible", () => {
  assert.ok(chercherVersets(EN, ["melchizedek", "melchisedec"]).total > 0);
  assert.ok(chercherVersets(ES, ["perdon"]).total > 0);
});

test("réponse des responsables : même langue, question proche", () => {
  const notes = [
    { question: "Qui est Melchisédek ?", variantes: "roi de Salem", langue: "fr", reponse: "Le roi de Salem…", versets: "Genèse 14:18-20" },
    { question: "What is grace?", langue: "en", reponse: "…" },
  ];
  assert.equal(trouverNote(notes, "Melchisédek, qui est-ce ?", "fr")?.reponse, "Le roi de Salem…");
  assert.equal(trouverNote(notes, "Parle-moi du roi de Salem", "fr")?.reponse, "Le roi de Salem…");
  assert.equal(trouverNote(notes, "Qui est Melchisédek ?", "en"), null);
  assert.equal(trouverNote(notes, "Qui est David ?", "fr"), null);
  const r = repondre({ question: "Qui est Melchisédek ?", langue: "fr", index: FR, notes });
  assert.equal(r.note.reponse, "Le roi de Salem…");
  assert.equal(r.versetsNote.length, 3);
  assert.ok(r.versets.every((v) => !(v.livre === "GEN" && v.chapitre === 14 && v.verset >= 18 && v.verset <= 20)));
});

test("une référence donne le passage, sans recherche de mots", () => {
  const r = repondre({ question: "Jean 3:16", langue: "fr", index: FR });
  assert.equal(r.passage.length, 1);
  assert.match(r.passage[0].texte, /Car Dieu a tant aimé le monde/);
  assert.equal(r.versets.length, 0);
});

test("suggestions avec les mots tels qu'écrits ; langue devinée", () => {
  const r = repondre({ question: "Que dit la Bible sur la grâce et le pardon ?", langue: "fr", index: FR });
  assert.ok(r.suggestions.includes("Que veut dire « grâce » ?"), r.suggestions.join(" | "));
  assert.equal(devinerLangue("What does the Bible say about love?"), "en");
  assert.equal(devinerLangue("¿Qué dice la Biblia sobre el amor?"), "es");
  assert.ok(TEXTES.es.exemples.length === 4);
});

test("autre orthographe d'un nom propre : clés sonores", async () => {
  const { cleSonore } = await import("./assistantBiblique.js");
  for (const x of ["Melchisédek", "Melchisédec", "Melchizedek", "Melquisedec", "Melchîsedec"]) assert.equal(cleSonore(x), "melkisedek", x);
  assert.ok(chercherVersets(ES, ["melquisedec"]).total > 0);
});
