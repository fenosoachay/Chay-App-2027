import test from "node:test";
import assert from "node:assert/strict";
import { nettoyerDecorations, TYPES_DECORATION, MAX_DECORATIONS } from "./decorationsFete.js";

test("20 décorations, 5 au plus, sans doublon ni inconnue", () => {
  assert.equal(TYPES_DECORATION.length, 20);
  assert.deepEqual(nettoyerDecorations(["neige", "neige", "x", "feux"]), ["neige", "feux"]);
  assert.equal(nettoyerDecorations(TYPES_DECORATION).length, MAX_DECORATIONS);
});
