// 1.4.27 : fiches d'entraînement de l'assistant (pocketbase/scripts/fiches-assistant-1-4-27.mjs). Chaque référence
// existe dans la Bible de l'app ; chaque citation « … » figure mot pour mot dans les versets cités ; chaque question
// restée sans fiche (export du 16/12/2026) trouve maintenant la bonne fiche.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { indexerBible, lireReferences, versetsDeReference, trouverNote, plier } from "./assistantBiblique.js";
import { FICHES } from "../../pocketbase/scripts/fiches-assistant-1-4-27.mjs";

const FR = indexerBible(JSON.parse(fs.readFileSync(new URL("../../public/data/bibles/lsg1910_fr_CORRIGE.json", import.meta.url))));
const notes = FICHES.map((f, i) => ({ ...f, id: `f${i}`, langue: "fr", statut: "publie" }));

test("chaque référence existe dans la Bible (Louis Segond 1910)", () => {
  for (const f of FICHES) {
    const refs = lireReferences(f.versets);
    const attendues = String(f.versets).split(";").map((x) => x.trim()).filter(Boolean).length;
    assert.equal(refs.length, attendues, `références mal lues : ${f.question} (${f.versets})`);
    for (const r of refs) assert.ok(versetsDeReference(FR, r).length, `verset introuvable : ${f.question} -> ${JSON.stringify(r)}`);
  }
});

test("chaque citation figure mot pour mot dans les versets cités", () => {
  for (const f of FICHES) {
    const texte = plier(lireReferences(f.versets).flatMap((r) => versetsDeReference(FR, r)).map((v) => v.texte).join(" "));
    for (const [, c] of String(f.reponse).matchAll(/«\s*([^»]+?)\s*»/g)) {
      assert.ok(texte.includes(plier(c)), `citation absente des versets : « ${c} » (${f.question})`);
    }
  }
});

test("les questions des membres trouvent leur fiche", () => {
  const cas = [
    ["Que dit la Bible sur « amour » ?", "Que dit la Bible sur l'amour ?"], ["Qu'est-ce que l'amour selon la Bible ?", "Que dit la Bible sur l'amour ?"],
    ["Qui est Melchisédek ?", "Qui est Melchisédek ?"], ["Que dit la Bible sur « humilité » ?", "Que dit la Bible sur l'humilité ?"],
    ["Que dit la Bible sur « foi » ?", "Qu'est-ce que la foi ?"], ["Qu'est-ce que la grâce ?", "Qu'est-ce que la grâce ?"],
    ["Que dit la Bible sur « confiance » ?", "Que dit la Bible sur la confiance ?"], ["Jésus", "Qui est Jésus ?"],
    ["Que dit la Bible sur le pardon ?", "Que dit la Bible sur le pardon ?"], ["Pourquoi nous sommes sauvés par la foi", "Pourquoi sommes-nous sauvés par la foi ?"],
    ["Bonjour", "Que peux-tu faire ?"], ["Grâce", "Qu'est-ce que la grâce ?"], ["Compare grace et foi", "Quelle différence entre la grâce et la foi ?"],
    ["Definition de grace", "Qu'est-ce que la grâce ?"], ["Qu'est ce qui se passe dans le ciel?", "Que fera-t-on au ciel ?"],
    ["C'est quoi l'activité qu'on fait dans le ciel donc?", "Que fera-t-on au ciel ?"], ["Quelle est la Volonté de Dieu pour ses enfants ?", "Quelle est la volonté de Dieu pour ses enfants ?"],
    ["tu peux me donner quelle info ?", "Que peux-tu faire ?"], ["Resumer la Bible", "Peux-tu résumer la Bible ?"],
    ["C'est quoi le baptêm?", "Qu'est-ce que le baptême ?"], ["Combien de type de baptême?", "Combien de types de baptême y a-t-il ?"],
    ["Est ce qu'on a besoin d'etre baptisé pour etre sauvé?", "Faut-il être baptisé pour être sauvé ?"],
    ["Comment savoir que j'ai eu la pensée de l'éternité ?", "Que veut dire « la pensée de l'éternité » ?"], ["Paul", "Qui est Paul ?"],
    ["Qui Jésus", "Qui est Jésus ?"], ["Que dit la Bible sur « paix » ?", "Que dit la Bible sur la paix ?"],
    ["Que dit la Bible sur la reconnaissance ?", "Que dit la Bible sur la reconnaissance ?"], ["Qu'il est bon d'être humilié", "Que dit la Bible sur l'humilité ?"],
  ];
  const ratees = cas.filter(([q, attendue]) => trouverNote(notes, q, "fr")?.question !== attendue)
    .map(([q, attendue]) => `${q} -> ${trouverNote(notes, q, "fr")?.question || "(aucune)"} (attendu : ${attendue})`);
  assert.deepEqual(ratees, []);
});
