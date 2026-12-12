// 1.4.13 : texte d'un document déposé par un admin pour entraîner l'assistant biblique (Admin › Assistant ›
// Documents) : Word (.docx), OpenDocument (.odt), PowerPoint (.pptx), PDF (pdf.js, chargé seulement ici),
// texte (.txt, .md, .csv), page web (.html) et RTF. Un document Word ancien (.doc) doit être réenregistré en .docx.
import { unzipSync, strFromU8 } from "fflate";

export const FORMATS = {
  docx: "Word", odt: "OpenDocument", pptx: "PowerPoint", pdf: "PDF", txt: "Texte", md: "Texte", csv: "Texte",
  html: "Page web", htm: "Page web", rtf: "RTF",
};
export const ACCEPT = Object.keys(FORMATS).map((x) => `.${x}`).join(",");
export const MAX_OCTETS = 30 * 1024 * 1024;
export const MAX_SIGNES = 2_000_000;

export function formatDe(nom) {
  const m = String(nom || "").toLowerCase().match(/\.([a-z0-9]+)$/);
  return m && FORMATS[m[1]] ? m[1] : null;
}

const ENTITES = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };
export const decoderEntites = (s) => String(s || "")
  .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e) => ENTITES[e])
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&[a-z]+[0-9]*;/gi, (e) => autreEntite(e));
// Entités nommées (&agrave;, &eacute;…) : décodées par le navigateur ; hors navigateur, laissées telles quelles.
function autreEntite(e) {
  const doc = globalThis.document;
  if (!doc) return e;
  const t = doc.createElement("textarea");
  t.innerHTML = e;
  return t.value;
}

/** Espaces et lignes vides en trop retirés ; un paragraphe par ligne. */
export function nettoyer(texte) {
  return String(texte || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .split("\n").map((l) => l.trim()).join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_SIGNES);
}

/** word/document.xml → texte (un paragraphe <w:p> par ligne ; tabulations et sauts de ligne gardés). */
export function texteDocx(xml) {
  return decoderEntites(String(xml || "")
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<w:t[^>]*>([^<]*)<\/w:t>/g, "\u0001$1\u0002")
    .replace(/<[^>]+>/g, "")
    .replace(/\u0001|\u0002/g, ""));
}

/** content.xml d'un .odt → texte (titres et paragraphes). */
export function texteOdt(xml) {
  return decoderEntites(String(xml || "")
    .replace(/<text:tab\/>/g, "\t")
    .replace(/<text:line-break\/>/g, "\n")
    .replace(/<text:s(?: text:c="(\d+)")?\/>/g, (_, n) => " ".repeat(Number(n) || 1))
    .replace(/<\/text:(p|h)>/g, "\n")
    .replace(/<[^>]+>/g, ""));
}

/** Diapositives d'un .pptx (dans l'ordre) → texte : un paragraphe <a:p> par ligne. */
export function textePptx(xmls) {
  return xmls.map((xml) => decoderEntites(String(xml || "")
    .replace(/<\/a:p>/g, "\n")
    .replace(/<a:br\/>/g, "\n")
    .replace(/<[^>]+>/g, ""))).join("\n\n");
}

/** Page web → texte visible (sans scripts ni styles). */
export function texteHtml(html) {
  return decoderEntites(String(html || "")
    .replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, ""));
}

/** RTF simple → texte (groupes de contrôle, police, couleurs et commandes retirés ; accents \'e9 décodés). */
export function texteRtf(rtf) {
  return String(rtf || "")
    .replace(/\{\\\*[^{}]*\}|\{\\(fonttbl|colortbl|stylesheet|info)[\s\S]*?\}\}?/g, "")
    .replace(/\\par[d]?\b ?/g, "\n")
    .replace(/\\line\b ?/g, "\n")
    .replace(/\\tab\b ?/g, "\t")
    .replace(/\\'([0-9a-f]{2})/gi, (_, h) => new globalThis.TextDecoder("windows-1252").decode(new Uint8Array([parseInt(h, 16)])))
    .replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode((Number(n) + 65536) % 65536))
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/[{}]/g, "");
}

const numero = (chemin) => Number((chemin.match(/(\d+)\.xml$/) || [])[1] || 0);

/** Texte d'un fichier zippé (docx, odt, pptx). */
export function texteZip(format, octets) {
  const zip = unzipSync(octets, { filter: (f) => /^(word\/document\.xml|content\.xml|ppt\/slides\/slide\d+\.xml)$/.test(f.name) });
  if (format === "docx") return texteDocx(strFromU8(zip["word/document.xml"] || new Uint8Array()));
  if (format === "odt") return texteOdt(strFromU8(zip["content.xml"] || new Uint8Array()));
  const diapos = Object.keys(zip).filter((k) => k.startsWith("ppt/slides/")).sort((a, b) => numero(a) - numero(b));
  return textePptx(diapos.map((k) => strFromU8(zip[k])));
}

/** Texte d'un PDF avec pdf.js (copie locale, /vendor/pdfjs) : lignes reconstituées à partir des positions. */
async function textePdf(octets) {
  const pdfjs = await import(/* @vite-ignore */ "/vendor/pdfjs/pdf.min.js");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.js";
  const doc = await pdfjs.getDocument({ data: octets, isEvalSupported: false, wasmUrl: "/vendor/pdfjs/wasm/", standardFontDataUrl: "/vendor/pdfjs/standard_fonts/" }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const contenu = await page.getTextContent();
    let ligne = "";
    let y = null;
    const lignes = [];
    for (const it of contenu.items) {
      if (!("str" in it)) continue;
      const yy = it.transform?.[5];
      if (y !== null && yy !== undefined && Math.abs(yy - y) > 2) { lignes.push(ligne); ligne = ""; }
      ligne += it.str + (it.hasEOL ? "\n" : "");
      if (yy !== undefined) y = yy;
    }
    lignes.push(ligne);
    pages.push(lignes.join("\n"));
  }
  await doc.destroy?.();
  return pages.join("\n\n");
}

/** Lit le fichier et renvoie { texte, format } ; lève une erreur lisible si c'est impossible. */
export async function extraireTexte(fichier) {
  const format = formatDe(fichier?.name);
  if (!format) {
    if (/\.doc$/i.test(fichier?.name || "")) throw new Error("Ancien format Word (.doc) : ouvrez-le dans Word et enregistrez-le en .docx.");
    throw new Error("Format non pris en charge. Formats acceptés : Word (.docx), PDF, texte, OpenDocument, PowerPoint, page web, RTF.");
  }
  if (fichier.size > MAX_OCTETS) throw new Error("Fichier trop lourd (30 Mo au plus).");
  const octets = new Uint8Array(await fichier.arrayBuffer());
  let brut;
  if (format === "pdf") brut = await textePdf(octets);
  else if (format === "docx" || format === "odt" || format === "pptx") brut = texteZip(format, octets);
  else {
    const t = new globalThis.TextDecoder("utf-8").decode(octets);
    brut = format === "html" || format === "htm" ? texteHtml(t) : format === "rtf" ? texteRtf(t) : t;
  }
  const texte = nettoyer(brut);
  if (texte.replace(/\s/g, "").length < 20) {
    throw new Error(format === "pdf" ? "Aucun texte trouvé : ce PDF est sans doute scanné (une image). Utilisez la version Word ou un PDF avec du texte." : "Aucun texte trouvé dans ce document.");
  }
  return { texte, format };
}

export const compterMots = (texte) => (String(texte || "").match(/[\p{L}\p{N}]+/gu) || []).length;
export const titreDe = (nom) => String(nom || "Document").replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 200) || "Document";
