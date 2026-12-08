import test from "node:test";
import assert from "node:assert/strict";
import { choisirCandidats } from "./nouveautesAccueil.js";

const T = ["audio", "article", "autre"];

test("Préc./Nouv. : types multimédia, contenu lié pour « autre », pas de doublon", () => {
  const l = [
    { id: "1", type: "annonce", title: "Réunion" },
    { id: "2", type: "audio", resource_type: "MusicTrack", resource_id: "m1", description: "Chay attire ton attention sur ce chant" },
    { id: "3", type: "audio", resource_type: "MusicTrack", resource_id: "m1" },
    { id: "4", type: "autre", title: "Sans lien" },
    { id: "5", type: "autre", resource_type: "Paroles", resource_id: "p1" },
    { id: "6", type: "article", resource_type: "Article", resource_id: "a1" },
  ];
  assert.deepEqual(choisirCandidats(l, T).map((c) => c.id), ["2", "5", "6"]);
  assert.deepEqual(choisirCandidats(null, T), []);
});
