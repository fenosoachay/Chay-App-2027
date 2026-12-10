// Conseils de lecture : découpage du texte de l'admin en fiches. Lancement : node --test src/lib/conseilsLecture.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { decouperConseils, separerReference, COULEURS_FICHES } from "./conseilsLecture.js";

const el = (tag, texte, html = `<${tag}>${texte}</${tag}>`) => ({ tag, texte, html });

test("titres -> fiches colorées ; texte avant le 1er titre -> introduction", () => {
  const r = decouperConseils([
    el("p", "Quelques repères."),
    el("h2", "Commencez par prier"),
    el("p", "Demandez à Dieu…"),
    el("p", ""),
    el("p", "…d'ouvrir votre cœur."),
    el("h3", "Lisez peu, mais bien"),
    el("ul", "Un chapitre"),
  ]);
  assert.deepEqual(r.intro, ["<p>Quelques repères.</p>"]);
  assert.equal(r.fiches.length, 2);
  assert.equal(r.fiches[0].titre, "Commencez par prier");
  assert.deepEqual(r.fiches[0].html, ["<p>Demandez à Dieu…</p>", "<p>…d'ouvrir votre cœur.</p>"]);
  assert.equal(r.fiches[0].couleur, COULEURS_FICHES[0]);
  assert.equal(r.fiches[1].couleur, COULEURS_FICHES[1]);
  assert.deepEqual(r.fiches[1].html, ["<ul>Un chapitre</ul>"]);
});

test("citations -> fiche verset avec référence ; lignes de citation consécutives réunies", () => {
  const r = decouperConseils([
    el("h2", "Méditez"),
    el("blockquote", "« Ta parole est une lampe à mes pieds,"),
    el("blockquote", "et une lumière sur mon sentier. »"),
    el("blockquote", "Psaume 119.105"),
    el("p", "Après la citation."),
  ]);
  assert.equal(r.fiches.length, 3);
  assert.equal(r.fiches[1].type, "verset");
  assert.equal(r.fiches[1].texte, "« Ta parole est une lampe à mes pieds,\net une lumière sur mon sentier. »");
  assert.equal(r.fiches[1].reference, "Psaume 119.105");
  assert.deepEqual(r.intro, []);
  assert.deepEqual([r.fiches[2].titre, r.fiches[2].html], ["", ["<p>Après la citation.</p>"]]);
});

test("référence collée à la fin de la citation", () => {
  assert.deepEqual(separerReference("« Heureux l'homme… » Psaume 1:1"), { texte: "« Heureux l'homme… »", reference: "Psaume 1:1" });
  assert.deepEqual(separerReference("Lisez chaque jour."), { texte: "Lisez chaque jour.", reference: "" });
  assert.deepEqual(separerReference("Ligne\n1 Jean 4.8"), { texte: "Ligne", reference: "1 Jean 4.8" });
});
