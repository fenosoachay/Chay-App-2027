import test from "node:test";
import assert from "node:assert/strict";
import { apercuMedia } from "./apercuAdmin.js";

test("aperçu admin : vidéo, audio, YouTube, image, fichier", () => {
  assert.deepEqual(apercuMedia({ video_url: "https://x/v.mp4", cover_url: "https://x/c.jpg" }), { genre: "video", src: "https://x/v.mp4", affiche: "https://x/c.jpg" });
  assert.equal(apercuMedia({ audio_url: "https://x/a.mp3" }).genre, "audio");
  const yt = apercuMedia({ youtube_id: "https://youtu.be/dQw4w9WgXcQ" });
  assert.equal(yt.genre, "youtube");
  assert.equal(yt.src, "dQw4w9WgXcQ");
  assert.ok(yt.affiche.includes("dQw4w9WgXcQ"));
  assert.equal(apercuMedia({ image_url: "https://x/i.jpg" }, [{ name: "image_url", type: "file", accept: "image/*" }]).genre, "image");
  const livre = apercuMedia({ fichier_url: "https://x/l.pdf", fichier_nom: "l.pdf" }, [{ name: "fichier_url", type: "file", accept: ".pdf", nomField: "fichier_nom" }]);
  assert.equal(livre.genre, "fichier");
  assert.equal(apercuMedia({ title: "texte seul" }), null);
  assert.equal(apercuMedia({ video_url: "javascript:alert(1)" }), null);
});
