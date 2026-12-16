import test from "node:test";
import assert from "node:assert/strict";
import { historique, ligneHistorique, dateAppel } from "./historiqueAppels.js";

const base = { id: "a1", type: "audio", groupe: false, participant_ids: ["moi", "toi"], conversation_id: "c1" };

test("appel sortant terminé : durée depuis debut/fin", () => {
  const l = ligneHistorique({ ...base, initiateur_id: "moi", statut: "termine", debut: "2026-12-16 10:00:00.000Z", fin: "2026-12-16 10:03:05.000Z", created: "2026-12-16 09:59:50.000Z" }, "moi");
  assert.equal(l.sortant, true);
  assert.equal(l.duree, 185);
  assert.equal(l.manque, false);
  assert.equal(l.autreId, "toi");
});

test("appel entrant manqué / refusé / en cours", () => {
  assert.equal(ligneHistorique({ ...base, initiateur_id: "toi", statut: "manque" }, "moi").manque, true);
  assert.equal(ligneHistorique({ ...base, initiateur_id: "toi", statut: "manque" }, "moi").rouge, true);
  assert.equal(ligneHistorique({ ...base, initiateur_id: "toi", statut: "refuse" }, "moi").refuse, true);
  const c = ligneHistorique({ ...base, initiateur_id: "toi", statut: "en_cours" }, "moi");
  assert.equal(c.enCours, true);
  assert.equal(c.titre, "Appel en cours");
});

test("historique : masqués exclus, filtre manqués, du plus récent au plus ancien", () => {
  const l = historique([
    { ...base, id: "1", initiateur_id: "toi", statut: "manque", created: "2026-12-10 10:00:00Z" },
    { ...base, id: "2", initiateur_id: "moi", statut: "termine", created: "2026-12-12 10:00:00Z" },
    { ...base, id: "3", initiateur_id: "toi", statut: "manque", created: "2026-12-11 10:00:00Z", masque_pour: ["moi"] },
    { ...base, id: "4", participant_ids: ["x", "y"], initiateur_id: "x", statut: "termine" },
  ], "moi");
  assert.deepEqual(l.map((x) => x.id), ["2", "1"]);
  assert.deepEqual(historique([{ ...base, id: "1", initiateur_id: "toi", statut: "manque" }, { ...base, id: "2", initiateur_id: "moi", statut: "termine" }], "moi", "manques").map((x) => x.id), ["1"]);
});

test("dateAppel : aujourd'hui / hier / date", () => {
  const maintenant = Date.parse("2026-12-16T15:00:00");
  assert.match(dateAppel(Date.parse("2026-12-16T09:05:00"), maintenant), /^Aujourd'hui 09:05$/);
  assert.match(dateAppel(Date.parse("2026-12-15T09:05:00"), maintenant), /^Hier 09:05$/);
  assert.match(dateAppel(Date.parse("2026-12-02T09:05:00"), maintenant), /^2 déc\.? 09:05$/);
});
