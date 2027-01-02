import test from "node:test";
import assert from "node:assert/strict";
import { dateCourte, publieLe, titreDate } from "./dateCourte.js";

test("date courte : jour.mois.année, heure de Paris", () => {
  assert.equal(dateCourte("2027-01-01 10:00:00.000Z"), "01.01.27");
  assert.equal(dateCourte("2026-12-31T23:30:00Z"), "01.01.27"); // minuit passé à Paris
  assert.equal(dateCourte(""), "");
  assert.equal(dateCourte("n'importe quoi"), "");
});

test("titre avec la date devant", () => {
  assert.equal(titreDate("Noël 2026", "2026-12-24T12:00:00Z"), "Publié le 24.12.26 · Noël 2026");
  assert.equal(titreDate("Sans date", null), "Sans date");
});

test("publié le : sous le titre de la vidéo ouverte", () => {
  assert.equal(publieLe("2026-11-27T12:00:00Z"), "Publié le 27.11.26");
  assert.equal(publieLe(null), "");
});
