// 1.4.13 : lecture à voix haute (src/lib/voix.js) : découpage des longs textes.
import test from "node:test";
import assert from "node:assert/strict";
import { morceaux } from "./voix.js";

test("les longs textes sont lus par morceaux, coupés en fin de phrase", () => {
  const t = "Première phrase assez courte. ".repeat(20);
  const m = morceaux(t, 100);
  assert.ok(m.length > 3);
  assert.ok(m.every((x) => x.length <= 100));
  assert.ok(m.every((x) => x.endsWith(".")));
  assert.equal(m.join(" ").replace(/\s+/g, " "), t.trim().replace(/\s+/g, " "));
});

test("un silence est expliqué (code du moteur, moteurs installés)", async () => {
  const { expliquerSilence } = await import("./voix.js");
  assert.match(expliquerSilence(-6, { moteur: "com.google.android.tts", moteurs: "Services vocaux Google" }), /internet.*Services vocaux Google/);
  assert.match(expliquerSilence(0, { moteurs: "" }), /n'a rien lu\. Aucun moteur/);
});

test("voix française pas téléchargée (seule une voix en ligne) : on propose de la télécharger", async () => {
  const { expliquerSilence } = await import("./voix.js");
  assert.match(expliquerSilence(-7, { moteurs: "Google", horsLigne: false }), /télécharger une fois la voix française/);
  assert.match(expliquerSilence(-4, { moteurs: "Google", horsLigne: false }), /Télécharger la voix/);
  assert.match(expliquerSilence(-7, { moteurs: "Google", horsLigne: true }), /délai dépassé/);
});
