import test from "node:test";
import assert from "node:assert/strict";
import { decouperMentions, requeteMention, suggestionsMention, insererMention } from "./mentions.js";

test("1.4.35 mentions : découpage (noms longs d'abord, fin de mot, accents)", () => {
  const noms = ["Feno Andry", "Fenosoa Ramarozato", "Mialy"];
  const m = decouperMentions("Merci @Fenosoa Ramarozato et @mialy !", noms);
  assert.deepEqual(m.map((x) => [x.texte, x.mention]), [["Merci ", false], ["@Fenosoa Ramarozato", true], [" et ", false], ["@mialy", true], [" !", false]]);
  assert.equal(decouperMentions("@Mialyx", noms).length, 1); // pas une fin de mot
  assert.equal(decouperMentions("courriel a@b.fr", noms)[0].mention, false);
  assert.deepEqual(decouperMentions("", noms), [{ texte: "", mention: false }]);
});

test("1.4.35 mentions : frappe en cours, suggestions, insertion", () => {
  assert.deepEqual(requeteMention("Bonjour @Fe"), { debut: 8, q: "Fe" });
  assert.deepEqual(requeteMention("@"), { debut: 0, q: "" });
  assert.deepEqual(requeteMention("Merci @Fenosoa Ra"), { debut: 6, q: "Fenosoa Ra" });
  assert.equal(requeteMention("a@b"), null);
  assert.equal(requeteMention("Bonjour"), null);
  const c = [{ id: "1", nom: "Fenosoa Ramarozato" }, { id: "2", nom: "Élodie Rakoto" }, { id: "3", nom: "Feno Andry" }];
  assert.deepEqual(suggestionsMention("fe", c).map((x) => x.id), ["1", "3"]);
  assert.deepEqual(suggestionsMention("rak", c).map((x) => x.id), ["2"]);
  assert.deepEqual(suggestionsMention("elo", c).map((x) => x.id), ["2"]);
  const r = insererMention("Bonjour @Fe merci", 11, 8, "Fenosoa Ramarozato");
  assert.equal(r.valeur, "Bonjour @Fenosoa Ramarozato merci");
  assert.equal(r.curseur, "Bonjour @Fenosoa Ramarozato".length);
  assert.equal(insererMention("@Fe", 3, 0, "Feno Andry").valeur, "@Feno Andry ");
});
