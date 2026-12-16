import test from "node:test";
import assert from "node:assert/strict";
import { estDistribue, libelleJour, memeJour } from "./joursMessages.js";

const maintenant = Date.parse("2026-12-16T15:00:00");

test("libellés de jour", () => {
  assert.equal(libelleJour(Date.parse("2026-12-16T08:00:00"), maintenant), "Aujourd'hui");
  assert.equal(libelleJour(Date.parse("2026-12-15T23:59:00"), maintenant), "Hier");
  assert.match(libelleJour(Date.parse("2026-12-14T10:00:00"), maintenant), /lundi 14 décembre/);
  assert.match(libelleJour(Date.parse("2025-03-03T10:00:00"), maintenant), /3 mars 2025/);
  assert.equal(libelleJour("pas une date", maintenant), "");
});

test("memeJour", () => {
  assert.equal(memeJour("2026-12-16T01:00:00", "2026-12-16T23:00:00"), true);
  assert.equal(memeJour("2026-12-16T01:00:00", "2026-12-15T23:00:00"), false);
  assert.equal(memeJour(null, "2026-12-16"), false);
});

test("distribué : autre participant revenu dans l'app après l'envoi", () => {
  const m = { created_date: "2026-12-16T10:00:00Z" };
  assert.equal(estDistribue(m, [{ last_seen_at: "2026-12-16T10:05:00Z" }]), true);
  assert.equal(estDistribue(m, [{ last_seen_at: "2026-12-16T09:00:00Z" }]), false);
  assert.equal(estDistribue(m, []), false);
});
