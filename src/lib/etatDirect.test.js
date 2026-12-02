import test from "node:test";
import assert from "node:assert/strict";
import { lireEtatDirect } from "./etatDirect.js";

const T = Date.parse("2026-12-06T10:00:00Z");
const v = (o) => JSON.stringify({ en_direct: true, video_id: "abcDEF12345", verifie: "2026-12-06T09:58:00Z", ...o });

test("direct récent -> identifiant de la vidéo", () => {
  assert.deepEqual(lireEtatDirect(v(), T), { video_id: "abcDEF12345" });
});

test("pas en direct, vérification trop ancienne, JSON ou identifiant invalide -> rien", () => {
  assert.equal(lireEtatDirect(v({ en_direct: false }), T), null);
  assert.equal(lireEtatDirect(v({ verifie: "2026-12-06T09:30:00Z" }), T), null);
  assert.equal(lireEtatDirect(v({ video_id: "<script>" }), T), null);
  assert.equal(lireEtatDirect("{pas du json", T), null);
  assert.equal(lireEtatDirect(undefined, T), null);
});
