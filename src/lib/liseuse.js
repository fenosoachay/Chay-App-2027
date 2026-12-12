// 1.4.17 : Multimédia › Article › Livres : liseuse « façon Wattpad » (texte en continu, on fait défiler).
// Lus dans l'app : EPUB, Word (.docx), LibreOffice (.odt), texte (.txt, .md). Les PDF s'ouvrent dans la liseuse PDF
// du téléphone (ou un onglet du navigateur) ; tout livre reste téléchargeable.
// Fonctions pures ici (testées) ; la mise en page et les images de l'EPUB sont dans LiseuseLivre.jsx.

const ENTITES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
export function decoderXml(s) {
  return String(s || "").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITES[e.toLowerCase()] ?? m;
  });
}
export function echapper(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Format d'un livre d'après le nom (ou l'adresse) du fichier. */
export function formatLivre(nom) {
  const ext = String(nom || "").split(/[?#]/)[0].toLowerCase().split(".").pop();
  if (ext === "epub") return "epub";
  if (ext === "docx") return "docx";
  if (ext === "odt") return "odt";
  if (ext === "txt" || ext === "md") return "txt";
  if (ext === "pdf") return "pdf";
  return "autre";
}
export const LISIBLE_DANS_APP = new Set(["epub", "docx", "odt", "txt"]);

/** Texte brut -> paragraphes HTML (ligne vide = nouveau paragraphe ; ligne simple = retour à la ligne). */
export function texteEnHtml(texte) {
  return String(texte || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
    .split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean)
    .map((b) => `<p>${echapper(b).replace(/\n/g, "<br>")}</p>`).join("");
}

/** word/document.xml -> HTML : titres (styles Titre / Heading) en <h2>, gras et italique gardés. */
export function docxEnHtml(xml) {
  const corps = String(xml || "").replace(/<w:del\b[\s\S]*?<\/w:del>/g, "");
  const blocs = [];
  for (const p of corps.split(/<\/w:p>/)) {
    const style = (p.match(/<w:pStyle\s+w:val="([^"]+)"/) || [])[1] || "";
    let html = "";
    for (const r of p.split(/<\/w:r>/)) {
      const morceaux = [];
      r.replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:(br|cr)\b[^>]*\/>|<w:tab\b[^>]*\/>/g, (m, t, br) => {
        morceaux.push(t !== undefined ? echapper(decoderXml(t)) : br ? "<br>" : " ");
        return m;
      });
      let txt = morceaux.join("");
      if (!txt) continue;
      if (/<w:b(\s|\/|>)(?![^>]*w:val="(0|false)")/.test(r)) txt = `<strong>${txt}</strong>`;
      if (/<w:i(\s|\/|>)(?![^>]*w:val="(0|false)")/.test(r)) txt = `<em>${txt}</em>`;
      html += txt;
    }
    if (!html.replace(/<[^>]+>/g, "").trim()) continue;
    blocs.push(/^(Heading|Titre|Title)\d*$/i.test(style) ? `<h2>${html}</h2>` : `<p>${html}</p>`);
  }
  return blocs.join("");
}

/** content.xml (ODT) -> HTML (titres <text:h> en <h2>). */
export function odtEnHtml(xml) {
  const corps = String(xml || "").replace(/^[\s\S]*?<office:text\b[^>]*>/, "");
  const blocs = [];
  corps.replace(/<text:(p|h)\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:\1>)/g, (m, balise, inner) => {
    const t = decoderXml(String(inner || "").replace(/<text:line-break\s*\/>/g, "\n").replace(/<text:tab\s*\/>/g, " ")
      .replace(/<text:s(?:\s+text:c="(\d+)")?\s*\/>/g, (x, n) => " ".repeat(Number(n) || 1)).replace(/<[^>]+>/g, "")).trim();
    if (t) blocs.push(balise === "h" ? `<h2>${echapper(t)}</h2>` : `<p>${echapper(t).replace(/\n/g, "<br>")}</p>`);
    return m;
  });
  return blocs.join("");
}

/** EPUB : chemin du fichier OPF (META-INF/container.xml). */
export function cheminOpf(containerXml) {
  return (String(containerXml || "").match(/<rootfile\b[^>]*full-path="([^"]+)"/) || [])[1] || "";
}

/** Chemin relatif résolu depuis le dossier d'un fichier (« OEBPS/text/ch1.xhtml » + « ../img/a.jpg »). */
export function resoudre(depuis, rel) {
  const propre = decodeURIComponent(String(rel || "").split("#")[0]);
  if (!propre) return "";
  const base = String(depuis || "").split("/").slice(0, -1);
  for (const part of propre.split("/")) {
    if (part === "..") base.pop();
    else if (part && part !== ".") base.push(part);
  }
  return base.join("/");
}

/** EPUB : chapitres dans l'ordre de lecture (spine) : [{ chemin, id }] ; titre du livre. */
export function lireOpf(opfXml, cheminDuOpf) {
  const s = String(opfXml || "");
  const manifeste = {};
  s.replace(/<item\b([^>]*)\/?>/g, (m, attrs) => {
    const id = (attrs.match(/\bid="([^"]+)"/) || [])[1];
    const href = (attrs.match(/\bhref="([^"]+)"/) || [])[1];
    const type = (attrs.match(/\bmedia-type="([^"]+)"/) || [])[1] || "";
    if (id && href) manifeste[id] = { href, type };
    return m;
  });
  const chapitres = [];
  s.replace(/<itemref\b([^>]*)\/?>/g, (m, attrs) => {
    const idref = (attrs.match(/\bidref="([^"]+)"/) || [])[1];
    const lineaire = (attrs.match(/\blinear="([^"]+)"/) || [])[1];
    const item = manifeste[idref];
    if (item && lineaire !== "no" && /html|xml/.test(item.type || "xhtml")) chapitres.push({ id: idref, chemin: resoudre(cheminDuOpf, item.href) });
    return m;
  });
  const titre = decoderXml((s.match(/<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/) || [])[1] || "").trim();
  return { titre, chapitres };
}

/** Position de lecture gardée sur ce téléphone (fraction 0 à 1 de la page). */
export function clePosition(id) {
  return `chay_livre_position:${id}`;
}
