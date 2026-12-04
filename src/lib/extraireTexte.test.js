import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { formatDe, texteZip, texteHtml, texteRtf, nettoyer, compterMots, titreDe, ACCEPT } from "./extraireTexte.js";

const W = (corps) => `<?xml version="1.0"?><w:document><w:body>${corps}</w:body></w:document>`;

test("formats acceptés ; .doc refusé", () => {
  assert.equal(formatDe("Guide.DOCX"), "docx");
  assert.equal(formatDe("a.pdf"), "pdf");
  assert.equal(formatDe("a.doc"), null);
  assert.equal(formatDe("sans-extension"), null);
  assert.match(ACCEPT, /\.docx/);
  assert.match(ACCEPT, /\.pdf/);
});

test("Word : un paragraphe par ligne, tabulations, accents et entités", () => {
  const xml = W('<w:p><w:r><w:t>Le baptême</w:t></w:r><w:r><w:t xml:space="preserve"> &amp; la foi</w:t></w:r></w:p><w:p><w:r><w:t>Ligne 2</w:t><w:tab/><w:t>suite</w:t></w:r></w:p>');
  assert.equal(nettoyer(texteZip("docx", zipSync({ "word/document.xml": strToU8(xml) }))), "Le baptême & la foi\nLigne 2 suite");
});

test("OpenDocument et PowerPoint (diapositives dans l'ordre)", () => {
  const odt = '<office:text><text:h>Titre</text:h><text:p>Un<text:s text:c="2"/>texte</text:p></office:text>';
  assert.equal(nettoyer(texteZip("odt", zipSync({ "content.xml": strToU8(odt) }))), "Titre\nUn texte");
  const d = (t) => strToU8(`<p:sld><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:sld>`);
  assert.equal(nettoyer(texteZip("pptx", zipSync({ "ppt/slides/slide10.xml": d("Dix"), "ppt/slides/slide2.xml": d("Deux") }))), "Deux\n\nDix");
});

test("page web et RTF", () => {
  assert.equal(nettoyer(texteHtml("<style>p{}</style><h1>Culte</h1><p>Dimanche &amp; mardi</p><script>x()</script>")), "Culte\nDimanche & mardi");
  assert.equal(nettoyer(texteRtf("{\\rtf1\\ansi{\\fonttbl\\f0 Arial;}\\f0 Le j\\'e9s\\'fbne\\par Fin.}")), "Le jésûne\nFin.");
});

test("mots et titre", () => {
  assert.equal(compterMots("L'Église a 2 cultes."), 5);
  assert.equal(titreDe("guide_du-baptême.docx"), "guide du baptême");
});
