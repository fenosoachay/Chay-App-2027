// 1.4.25 : lecture non-stop par défaut (Votre Playlist + playlists de musique), plus d'interrupteur.
import test from "node:test";
import assert from "node:assert/strict";
import { doitFondre, estNonStop } from "./nonStop.js";
import { filePlaylist } from "./fileLecture.js";

test("non-stop : Votre Playlist et playlists de musique, pas les prédications ni le reste", () => {
  assert.equal(estNonStop("favoris"), true);
  assert.equal(estNonStop("playlist"), true);
  assert.equal(estNonStop(undefined), false);
  const piste = { track_id: "t1", title: "T", audio_url: "u", playlist_id: "p" };
  assert.equal(filePlaylist([piste], "music")[0].origine, "playlist");
  assert.equal(filePlaylist([piste], "sermons")[0].origine, undefined);
});

test("fondu dans les 5 dernières secondes, sans réglage à activer", () => {
  assert.equal(doitFondre({ origine: "playlist", temps: 196, duree: 200, fonduEnCours: false }), true);
  assert.equal(doitFondre({ origine: "playlist", temps: 100, duree: 200, fonduEnCours: false }), false);
  assert.equal(doitFondre({ origine: "playlist", temps: 196, duree: 200, fonduEnCours: true }), false);
  assert.equal(doitFondre({ origine: undefined, temps: 196, duree: 200, fonduEnCours: false }), false);
});

test("1.4.37 : interrupteur par playlist, désactivé par défaut, retenu sur l'appareil", async () => {
  const stock = new Map();
  globalThis.localStorage = { getItem: (k) => (stock.has(k) ? stock.get(k) : null), setItem: (k, v) => stock.set(k, String(v)) };
  const evenements = [];
  globalThis.window = { dispatchEvent: (e) => evenements.push(e.detail) };
  globalThis.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o?.detail; } };
  const { cleNonStop, lireNonStop, ecrireNonStop, nonStopActif } = await import("./nonStop.js");
  const piste = { origine: "playlist", playlist_id: "p1" };
  assert.equal(cleNonStop(piste), "playlist:p1");
  assert.equal(cleNonStop({ origine: "favoris" }), "favoris");
  assert.equal(cleNonStop({ origine: undefined, playlist_id: "p1" }), null); // prédications : jamais
  assert.equal(nonStopActif(piste), false); // désactivé par défaut
  ecrireNonStop("playlist:p1", true);
  assert.equal(lireNonStop("playlist:p1"), true);
  assert.equal(nonStopActif(piste), true);
  assert.equal(nonStopActif({ origine: "playlist", playlist_id: "p2" }), false); // autre playlist : inchangée
  ecrireNonStop("playlist:p1", false);
  assert.equal(nonStopActif(piste), false);
  assert.deepEqual(evenements.map((e) => e.actif), [true, false]);
});
