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
