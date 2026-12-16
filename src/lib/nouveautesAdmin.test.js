// 1.4.24 : les nouveautés réservées aux admins ne sont jamais montrées aux membres.
import test from "node:test";
import assert from "node:assert/strict";
import { historique, nouveautesDepuis } from "./nouveautes.js";

const liste = [
  { version: "2.0.1", items: [{ cat: "application", titre: "Admin seul", admin: true }] },
  { version: "2.0.0", items: [{ cat: "messages", titre: "Pour tous" }, { cat: "application", titre: "Équipe", admin: true }] },
];

test("membre : sans les nouveautés admin (et sans les versions qui n'ont que ça)", () => {
  const h = historique(liste);
  assert.deepEqual(h.map((v) => v.version), ["2.0.0"]);
  assert.deepEqual(h[0].items.map((i) => i.titre), ["Pour tous"]);
  assert.deepEqual(nouveautesDepuis("1.9.0", "2.0.1", liste).map((v) => v.version), ["2.0.0"]);
});

test("admin : tout", () => {
  assert.deepEqual(historique(liste, true).map((v) => v.version), ["2.0.1", "2.0.0"]);
  assert.equal(nouveautesDepuis("1.9.0", "2.0.1", liste, true)[1].items.length, 2);
});
