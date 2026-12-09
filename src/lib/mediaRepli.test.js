import test from "node:test";
import assert from "node:assert/strict";
import { chargerAvecRepli } from "./mediaRepli.js";

test("1.4.15 Multimédia : une erreur réseau rend la dernière copie, jamais une liste vide", async () => {
  const stock = new Map();
  const opts = { lire: async (k) => stock.get(k), ecrire: async (k, v) => { stock.set(k, v); }, pause: 0 };
  assert.deepEqual(await chargerAvecRepli("Playlist", "u1", async () => [{ id: "a" }], opts), [{ id: "a" }]);
  assert.deepEqual(await chargerAvecRepli("Playlist", "u1", async () => { throw new Error("hors ligne"); }, opts), [{ id: "a" }]);
  let n = 0;
  assert.deepEqual(await chargerAvecRepli("Playlist", "u1", async () => { if (!n++) throw new Error("lent"); return [{ id: "b" }]; }, opts), [{ id: "b" }]);
  assert.deepEqual(await chargerAvecRepli("Playlist", "u2", async () => { throw new Error("x"); }, opts), []);
});
