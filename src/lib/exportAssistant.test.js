// 1.4.13 : export « pour l'entraînement » de l'assistant biblique.
import test from "node:test";
import assert from "node:assert/strict";
import { construireExport, nomExport } from "./exportAssistant.js";

test("export : questions les plus posées d'abord, avis, fiches, réglages et résumé", () => {
  const e = construireExport({
    questions: [{ texte: "C'est quoi le sabbat ?", langue: "fr", nombre: 2 }, { texte: "Qui a écrit l'Apocalypse ?", langue: "fr", nombre: 12 }],
    avis: [{ avis: "bas", question: "Le pardon", commentaire: "hors sujet", resume: "La Bible…" }, { avis: "haut", question: "Grâce" }],
    fiches: [{ statut: "publie", question: "Qui est Melchisédek ?", reponse: "Le roi de Salem.", pouce_haut: 3 }],
    reglages: { strict: false, sans_bible: false, sujets: "dîme" },
    maintenant: new Date("2026-12-03T19:00:00Z"),
  });
  assert.equal(e.type, "chay-assistant-entrainement");
  assert.equal(e.questions_sans_reponse[0].fois, 12);
  assert.deepEqual(e.resume, { questions_sans_reponse: 2, avis_negatifs: 1, avis_positifs: 1, fiches: 1 });
  assert.equal(e.avis[0].avis, "👎");
  assert.equal(e.reglages.sujets_reserves, "dîme");
  assert.equal(nomExport(new Date("2026-12-03T19:00:00Z")), "assistant-chay-2026-12-03.json");
});
