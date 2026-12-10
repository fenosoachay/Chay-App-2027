// Import des paroles d'un karaoké (src/lib/importParoles.js). Lancement : node --test src/lib/importParoles.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { zipSync, strToU8 } from "fflate";
import { lignesDepuisTexte, lignesDepuisFichier, chercherPistes } from "./importParoles.js";

test("texte : lignes vides ignorées, accords retirés, espaces nettoyés", () => {
  assert.deepEqual(lignesDepuisTexte("\uFEFF[C]Gloire à  Dieu\r\n\r\n  au plus [G7]haut  \n\nAmen"), ["Gloire à Dieu", "au plus haut", "Amen"]);
});

test("txt en Windows-1252 (accents)", () => {
  const octets = new Uint8Array([0x45, 0x6c, 0x6f, 0x68, 0x69, 0x6d, 0x20, 0xe9, 0x0a, 0xe0, 0x20, 0x74, 0x6f, 0x69]);
  assert.deepEqual(lignesDepuisFichier("chant.txt", octets), ["Elohim é", "à toi"]);
});

test("docx : un paragraphe par ligne, sauts de ligne manuels, entités", () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t xml:space="preserve">Tu es </w:t></w:r><w:r><w:t>saint</w:t></w:r></w:p>'
    + '<w:p></w:p><w:p><w:r><w:t>Jésus &amp; moi</w:t><w:br/><w:t>Alléluia</w:t></w:r></w:p>'
    + '<w:p><w:del><w:r><w:delText>effacé</w:delText></w:r></w:del></w:p></w:body></w:document>';
  const docx = zipSync({ "word/document.xml": strToU8(xml), "[Content_Types].xml": strToU8("<x/>") });
  assert.deepEqual(lignesDepuisFichier("Chant.DOCX", docx), ["Tu es saint", "Jésus & moi", "Alléluia"]);
});

test("odt : paragraphes et retours à la ligne", () => {
  const xml = '<office:document-content><office:body><office:text><text:p>Ligne<text:s/>un</text:p><text:p/><text:p>Deux<text:line-break/>Trois</text:p></office:text></office:body></office:document-content>';
  const odt = zipSync({ "content.xml": strToU8(xml) });
  assert.deepEqual(lignesDepuisFichier("a.odt", odt), ["Ligne un", "Deux", "Trois"]);
});

test("pdf et .doc : message clair", () => {
  assert.throws(() => lignesDepuisFichier("a.pdf", new Uint8Array()), /PDF/);
  assert.throws(() => lignesDepuisFichier("a.doc", new Uint8Array()), /\.docx/);
  assert.throws(() => lignesDepuisFichier("a.docx", new Uint8Array([1, 2, 3])), /illisible/);
});

test("recherche de chant : accents, casse, titre + artiste", () => {
  const p = [{ title: "Éternel tu es bon", artist: "Chorale" }, { title: "Amazing grace", artist: "" }, { title: "Tompo ô", artist: "Chay" }];
  assert.deepEqual(chercherPistes(p, "eternel").map((x) => x.title), ["Éternel tu es bon"]);
  assert.deepEqual(chercherPistes(p, "CHAY tompo").map((x) => x.title), ["Tompo ô"]);
  assert.equal(chercherPistes(p, "").length, 3);
});
