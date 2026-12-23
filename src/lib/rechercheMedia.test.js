import test from "node:test";
import assert from "node:assert/strict";
import { chercherMedia } from "./rechercheMedia.js";

const playlists = [{ id: "p1", name: "Louange Noël", cover_url: "https://x/p1.jpg" }, { id: "p2", name: "Prédications du dimanche" }];
const pistes = [
  { id: "a", track_id: "t1", playlist_id: "p1", title: "Grâce infinie", artist: "Chorale Chay" },
  { id: "b", track_id: "t1", playlist_id: "p2", title: "Grâce infinie", artist: "Chorale Chay" },
  { id: "c", track_id: "t2", playlist_id: "p2", title: "La foi", artist: "Pasteur Rakoto" },
  { id: "d", track_id: "t3", playlist_id: "cachee", title: "Grâce cachée" },
];

test("accents et majuscules ignorés, titre en double une seule fois, playlist invisible exclue", () => {
  const r = chercherMedia("GRACE", playlists, pistes);
  assert.deepEqual(r.pistes.map((t) => t.id), ["a"]);
  assert.equal(r.pistes[0].playlist_name, "Louange Noël");
  assert.equal(r.pistes[0].cover_url, "https://x/p1.jpg", "sans miniature : celle de la playlist");
});

test("artiste, prédicateur et nom de playlist ; tous les mots", () => {
  assert.deepEqual(chercherMedia("rakoto", playlists, pistes).pistes.map((t) => t.id), ["c"]);
  assert.deepEqual(chercherMedia("noel", playlists, pistes).playlists.map((p) => p.id), ["p1"]);
  assert.deepEqual(chercherMedia("foi dimanche", playlists, pistes).pistes.map((t) => t.id), ["c"]);
  assert.deepEqual(chercherMedia("   ", playlists, pistes), { playlists: [], pistes: [] });
});
