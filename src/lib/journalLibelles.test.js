// 1.4.26 : journal du profil — choix de confidentialité et dates.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// journal.js importe le client de l'API (alias @) : on évalue seulement ses fonctions pures.
const src = readFileSync(new URL("./journal.js", import.meta.url), "utf8").replace(/^import .*$/m, "");
const mod = await import(`data:text/javascript,${encodeURIComponent(src.replace(/^const fn = [\s\S]*$/m, ""))}`);

test("choix de confidentialité selon le niveau", () => {
  assert.deepEqual(mod.choixPour({ niveau: "tous" }), ["moi", "tous"]);
  assert.deepEqual(mod.choixPour({ niveau: "membre" }), ["moi", "tous", "membre"]);
  assert.deepEqual(mod.choixPour({ niveau: "vip" }), ["moi", "tous", "membre", "vip"]);
  assert.deepEqual(mod.choixPour({ role: "admin" }), ["moi", "tous", "membre", "vip"]);
  assert.equal(mod.VISIBILITES.moi.label, "Moi uniquement");
});

test("dates du journal", () => {
  const T = new Date("2026-12-16T15:00:00").getTime();
  assert.match(mod.dateJournal("2026-12-16 10:05:00", T), /^Aujourd'hui à 10:05$/);
  assert.match(mod.dateJournal("2026-12-15T09:30:00", T), /^Hier à 09:30$/);
  assert.match(mod.dateJournal("2026-12-01T09:30:00", T), /1 déc\. 2026/);
  assert.equal(mod.dateJournal("", T), "");
});

test("notification du journal : ouvre le profil de l'auteur sur la publication", async () => {
  const { cibleCloche, routeNotification } = await import("./routesNotification.js");
  const c = cibleCloche({ type: "journal", actor_id: "u1", content_id: "p1" });
  assert.equal(c.route, "/profile/u1?publication=p1");
  assert.equal(await routeNotification(c), "/profile/u1?publication=p1");
  assert.equal(await routeNotification({ target_type: "journal", target_id: "u1" }), "/profile/u1");
});
