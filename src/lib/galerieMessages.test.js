import test from "node:test";
import assert from "node:assert/strict";
import { copierPhoto, enregistrerPhotoGalerie } from "./galerieMessages.js";

test("1.4.36 photo d'un message : copier (image, sinon lien) et télécharger (navigateur)", async () => {
  await assert.rejects(copierPhoto("pas-une-adresse", { natif: false }));
  // Navigateur sans copie d'image : le lien est copié.
  let texte = "";
  const nav = { clipboard: { writeText: async (t) => { texte = t; } } };
  assert.equal(await copierPhoto("https://x/p.jpg", { natif: false, nav, ClipItem: undefined }), "lien");
  assert.equal(texte, "https://x/p.jpg");
  // Téléchargement dans un navigateur : un lien « download » est cliqué.
  const clics = [];
  const doc = { body: { appendChild() {} }, createElement: () => ({ click() { clics.push(this.href + "|" + this.download); }, remove() {} }) };
  assert.equal(await enregistrerPhotoGalerie("https://x/p.jpg", "p.jpg", { natif: false, doc }), "telechargement");
  assert.deepEqual(clics, ["https://x/p.jpg|p.jpg"]);
  await assert.rejects(enregistrerPhotoGalerie("", "p", { natif: false, doc }));
});
