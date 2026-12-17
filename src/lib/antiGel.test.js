// 1.4.27 : protections contre l'écran figé.
import test from "node:test";
import assert from "node:assert/strict";
import { doitDebloquer, dureeGel, SEUIL_GEL_MS } from "./antiGel.js";

test("page débloquée seulement quand aucune fenêtre n'est ouverte", () => {
  assert.equal(doitDebloquer({ pointerEventsBody: "none", defilementVerrouille: false, modalOuvert: false }), true);
  assert.equal(doitDebloquer({ pointerEventsBody: "", defilementVerrouille: true, modalOuvert: false }), true);
  assert.equal(doitDebloquer({ pointerEventsBody: "none", defilementVerrouille: true, modalOuvert: true }), false);
  assert.equal(doitDebloquer({ pointerEventsBody: "", defilementVerrouille: false, modalOuvert: false }), false);
});

test("gel compté à partir de 4 s de retard", () => {
  assert.equal(dureeGel(1000, 1000 + SEUIL_GEL_MS - 1), 0);
  assert.equal(dureeGel(1000, 1000 + 6500), 6500);
});

test("rendu allégé sur les téléphones modestes", async () => {
  const { appareilModeste } = await import("./renduLeger.js");
  assert.equal(appareilModeste({ deviceMemory: 4, hardwareConcurrency: 8 }), true);
  assert.equal(appareilModeste({ deviceMemory: 8, hardwareConcurrency: 4 }), true);
  assert.equal(appareilModeste({ deviceMemory: 8, hardwareConcurrency: 8 }), false);
  assert.equal(appareilModeste({}), false);
  assert.equal(appareilModeste(undefined), false);
  // 1.4.31 : Android 9 ou plus ancien, Huawei / Honor -> rendu allégé, même avec beaucoup de mémoire.
  const fort = { deviceMemory: 8, hardwareConcurrency: 8 };
  assert.equal(appareilModeste({ ...fort, userAgent: "Mozilla/5.0 (Linux; Android 9; ELE-L29 Build/HUAWEIELE-L29; wv)" }), true);
  assert.equal(appareilModeste({ ...fort, userAgent: "Mozilla/5.0 (Linux; Android 12; ANY-LX1 Build/HONORANY-L01; wv)" }), true);
  assert.equal(appareilModeste({ ...fort, userAgent: "Mozilla/5.0 (Linux; Android 8.1.0; SM-J530F; wv)" }), true);
  assert.equal(appareilModeste({ ...fort, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv)" }), false);
});

test("1.4.31 : décorations coupées seulement sur les écrans qui clignotaient", async () => {
  const { ecranFragile } = await import("./renduLeger.js");
  assert.equal(ecranFragile({ userAgent: "Mozilla/5.0 (Linux; Android 9; ELE-L29 Build/HUAWEIELE-L29; wv)" }), true);
  assert.equal(ecranFragile({ userAgent: "Mozilla/5.0 (Linux; Android 8.1.0; SM-J530F; wv)" }), true);
  // Un PC ou un téléphone récent modeste (4 cœurs) garde les décorations.
  assert.equal(ecranFragile({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", hardwareConcurrency: 4 }), false);
  assert.equal(ecranFragile({ userAgent: "Mozilla/5.0 (Linux; Android 13; SM-A135F; wv)" }), false);
});
