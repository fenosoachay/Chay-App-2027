// 1.4.25 : geste « glisser pour répondre » et couleurs de conversation.
import test from "node:test";
import assert from "node:assert/strict";
import { SEUIL_REPONSE, decalage, sensDuGeste } from "./glisser.js";
import { COULEURS, cleCouleur, styleBulle } from "./couleursConversation.js";

test("glisser : suit le doigt, résiste après le seuil, jamais vers la gauche", () => {
  assert.equal(decalage(-30), 0);
  assert.equal(decalage(30), 30);
  assert.equal(decalage(SEUIL_REPONSE), SEUIL_REPONSE);
  assert.ok(decalage(200) <= 84);
  assert.equal(sensDuGeste(5, 3), null);
  assert.equal(sensDuGeste(30, 5), "h");
  assert.equal(sensDuGeste(-30, 5), "autre");
  assert.equal(sensDuGeste(14, 13), "v");
  assert.equal(sensDuGeste(2, 40), "v");
});

test("couleurs : clés du serveur, défaut Chay", () => {
  assert.deepEqual(COULEURS.map((c) => c.cle), ["chay", "bleu", "vert", "rouge", "violet", "orange", "rose"]);
  assert.equal(styleBulle(""), undefined);
  assert.equal(styleBulle("chay"), undefined);
  assert.match(styleBulle("bleu").backgroundImage, /gradient/);
  assert.equal(cleCouleur("inconnue"), "chay");
});
