// Liseuse des livres (src/lib/liseuse.js). Lancement : node --test src/lib/liseuse.test.js
import assert from "node:assert/strict";
import test from "node:test";
import { formatLivre, texteEnHtml, docxEnHtml, odtEnHtml, cheminOpf, lireOpf, resoudre, LISIBLE_DANS_APP } from "./liseuse.js";

test("format d'après le nom ou l'adresse", () => {
  assert.equal(formatLivre("Le Pèlerin.EPUB"), "epub");
  assert.equal(formatLivre("https://x/y/livre.pdf?v=2"), "pdf");
  assert.equal(formatLivre("a.docx"), "docx");
  assert.equal(formatLivre("a.md"), "txt");
  assert.equal(formatLivre("a.mobi"), "autre");
  assert.ok(LISIBLE_DANS_APP.has("odt") && !LISIBLE_DANS_APP.has("pdf"));
});

test("texte : paragraphes et retours à la ligne, HTML échappé", () => {
  assert.equal(texteEnHtml("Un\ndeux\n\n<b>trois</b>"), "<p>Un<br>deux</p><p>&lt;b&gt;trois&lt;/b&gt;</p>");
});

test("Word : titres, gras, italique, entités", () => {
  const xml = '<w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Chapitre 1</w:t></w:r></w:p>'
    + '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Grâce</w:t></w:r><w:r><w:t xml:space="preserve"> &amp; paix</w:t></w:r></w:p>'
    + '<w:p><w:r><w:rPr><w:i/></w:rPr><w:t>Amen</w:t></w:r></w:p><w:p></w:p></w:body>';
  assert.equal(docxEnHtml(xml), "<h2>Chapitre 1</h2><p><strong>Grâce</strong> &amp; paix</p><p><em>Amen</em></p>");
});

test("ODT : titres et paragraphes", () => {
  const xml = '<office:text><text:h text:outline-level="1">Titre</text:h><text:p>Ligne<text:line-break/>suite</text:p><text:p/></office:text>';
  assert.equal(odtEnHtml(xml), "<h2>Titre</h2><p>Ligne<br>suite</p>");
});

test("EPUB : fichier OPF, ordre de lecture, chemins relatifs", () => {
  assert.equal(cheminOpf('<container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'), "OEBPS/content.opf");
  const opf = '<package><metadata><dc:title>Le Voyage du pèlerin</dc:title></metadata><manifest>'
    + '<item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml"/>'
    + '<item id="c2" href="text/ch%202.xhtml" media-type="application/xhtml+xml"/><item id="img" href="img/a.jpg" media-type="image/jpeg"/></manifest>'
    + '<spine><itemref idref="nav" linear="no"/><itemref idref="c1"/><itemref idref="c2"/></spine></package>';
  const r = lireOpf(opf, "OEBPS/content.opf");
  assert.equal(r.titre, "Le Voyage du pèlerin");
  assert.deepEqual(r.chapitres.map((c) => c.chemin), ["OEBPS/text/ch1.xhtml", "OEBPS/text/ch 2.xhtml"]);
  assert.equal(resoudre("OEBPS/text/ch1.xhtml", "../img/a.jpg#x"), "OEBPS/img/a.jpg");
});
