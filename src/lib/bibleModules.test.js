import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const lire = (f) => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

test("Bible : ordre des modules (1.4.16 : Conseils de lecture en premier, Cartes bibliques avant l'Assistant)", () => {
  const page = lire("src/pages/Bible.jsx");
  const ordre = [...page.matchAll(/\{ view: "(\w+)", titre: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ordre, ["conseils", "reader", "sagesse", "dictionary", "concordance", "notes", "cartes", "assistant"]);
  assert.match(page, /titre: "Lire la Bible"/);
  assert.match(page, /titre: "Conseils de lecture"/);
});

