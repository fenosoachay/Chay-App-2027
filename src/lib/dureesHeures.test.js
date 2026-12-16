// 1.4.28 : durées de plus d'une heure affichées en heures.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { formatDuree } from "./infosVideo.js";

const src = readFileSync(new URL("../components/player/SeekBar.jsx", import.meta.url), "utf8");
const corps = src.slice(src.indexOf("export function formatTime"), src.indexOf("export default"));
const { formatTime } = await import(`data:text/javascript,${encodeURIComponent(corps)}`);

test("lecteur : minutes:secondes, puis heures:minutes:secondes", () => {
  assert.equal(formatTime(0), "0:00");
  assert.equal(formatTime(65), "1:05");
  assert.equal(formatTime(3599), "59:59");
  assert.equal(formatTime(3600), "1:00:00");
  assert.equal(formatTime(5712), "1:35:12");
  assert.equal(formatTime(36000), "10:00:00");
});

test("fiches vidéo : 45m, puis 1h35", () => {
  assert.equal(formatDuree(45), "45s");
  assert.equal(formatDuree(45 * 60), "45m");
  assert.equal(formatDuree(5712), "1h35");
  assert.equal(formatDuree(3600), "1h00");
});
