import test from "node:test";
import assert from "node:assert/strict";
import { decouperStrong, occurrences } from "./strong.js";

test("1.4.15 Strong : découpage et occurrences", () => {
  assert.deepEqual(decouperStrong("Au {commencement|H7225} Dieu."), [{ texte: "Au " }, { texte: "commencement", strong: "H7225" }, { texte: " Dieu." }]);
  const d = { GEN: { 1: [[1, "{Dieu|H430} créa"], [2, "rien"]] }, JHN: { 3: [[16, "{Dieu|G2316}"]] } };
  assert.deepEqual(occurrences(d, "H430").map((o) => `${o.bookId} ${o.chapter}:${o.verse}`), ["GEN 1:1"]);
  assert.equal(occurrences(d, "H43").length, 0);
});
