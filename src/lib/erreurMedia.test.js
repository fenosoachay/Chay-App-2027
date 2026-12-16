// 1.4.26 : raison exacte quand le micro ne démarre pas (avant : toujours « Micro nécessaire »).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./appelAudio.js", import.meta.url), "utf8");
const corps = src.slice(src.indexOf("export function etatErreurMedia"));
const { etatErreurMedia } = await import(`data:text/javascript,${encodeURIComponent(corps.slice(0, corps.indexOf("\n}\n") + 3))}`);

test("erreurs du navigateur classées", () => {
  assert.equal(etatErreurMedia({ name: "NotAllowedError" }), "refuse");
  assert.equal(etatErreurMedia({ name: "NotFoundError" }), "absent");
  assert.equal(etatErreurMedia({ name: "NotReadableError" }), "occupe");
  assert.equal(etatErreurMedia({ name: "TypeError" }), "erreur");
  assert.equal(etatErreurMedia(null), "erreur");
});

test("micro et caméra demandés séparément", () => {
  assert.match(src, /essayer\(\{ audio: true \}\)/);
  assert.match(src, /essayer\(\{ video: true \}\)/);
  assert.doesNotMatch(src, /getUserMedia\(\{ audio: true, video: Boolean\(video\) \}\)/);
});
