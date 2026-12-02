import test from "node:test";
import assert from "node:assert/strict";
import { reunionPassee } from "./cibleAccueil.js";

const auj = new Date(2026, 11, 2, 2, 0); // 2 décembre 2026, 02:00

test("réunion passée : sa date est avant aujourd'hui", () => {
  assert.equal(reunionPassee({ type: "event", event_date: "2026-12-01 18:00:00.000Z" }, auj), true);
  assert.equal(reunionPassee({ type: "event", date: "2026-11-29" }, auj), true);
});

test("réunion du jour ou à venir, annonce simple, date absente : pas « passée »", () => {
  assert.equal(reunionPassee({ type: "event", event_date: "2026-12-02 18:00:00.000Z" }, auj), false);
  assert.equal(reunionPassee({ type: "event", event_date: "2026-12-06" }, auj), false);
  assert.equal(reunionPassee({ type: "info", date: "2026-11-01" }, auj), false);
  assert.equal(reunionPassee({ type: "event" }, auj), false);
});
