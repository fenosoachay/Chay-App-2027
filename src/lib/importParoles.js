// 1.4.16 : importer les paroles d'un karaoké depuis un fichier (Admin › Multimédia › Karaoké).
// Une ligne du fichier = une ligne du karaoké ; les lignes vides (entre couplets) sont ignorées et
// les accords entre crochets ([C], [Am7]) sont retirés. L'admin n'a plus qu'à mettre les temps.
// Formats : .txt (UTF-8 ou Windows-1252), .docx (Word), .odt (LibreOffice). Les .pdf et les anciens
// .doc ne sont pas lus : copier le texte dans un .txt ou enregistrer en .docx.
import { unzipSync, strFromU8 } from "fflate";

export const FORMATS_PAROLES = ".txt,.docx,.odt";

const ENTITES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function decoderXml(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITES[e.toLowerCase()] ?? m;
  });
}

/** Texte brut -> lignes du karaoké. */
export function lignesDepuisTexte(texte) {
  return String(texte || "")
    .replace(/^\uFEFF/, "")
    .split(/\r\n|\r|\n|\u2028|\u2029/)
    .map((l) => l.replace(/\[[^\]\n]{1,12}\]/g, "").replace(/[ \t\u00a0]+/g, " ").trim())
    .filter(Boolean);
}

/** word/document.xml -> texte, un paragraphe par ligne (les retours à la ligne manuels comptent aussi). */
export function texteDepuisDocxXml(xml) {
  const corps = String(xml || "").replace(/<w:del\b[\s\S]*?<\/w:del>/g, "");
  return corps
    .split(/<\/w:p>/)
    .map((p) => p
      .replace(/<w:(br|cr)\b[^>]*\/>/g, "\n")
      .replace(/<w:tab\b[^>]*\/>/g, " ")
      .replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<[^>]+>/g, (m, t) => (t !== undefined ? decoderXml(t) : "")))
    .join("\n");
}

/** content.xml (ODT) -> texte. */
export function texteDepuisOdtXml(xml) {
  const corps = String(xml || "").replace(/^[\s\S]*?<office:text\b[^>]*>/, "");
  return corps
    .replace(/<text:line-break\s*\/>/g, "\n")
    .replace(/<text:tab\s*\/>/g, " ")
    .replace(/<text:s(?:\s+text:c="(\d+)")?\s*\/>/g, (m, n) => " ".repeat(Number(n) || 1))
    .replace(/<\/text:(p|h)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .split("\n").map(decoderXml).join("\n");
}

function decoderTexte(octets) {
  try { return new globalThis.TextDecoder("utf-8", { fatal: true }).decode(octets); } catch { return new globalThis.TextDecoder("windows-1252").decode(octets); }
}

/** Octets + nom de fichier -> lignes. Lève une Error au message lisible si le format n'est pas lu. */
export function lignesDepuisFichier(nom, octets) {
  const ext = String(nom || "").toLowerCase().split(".").pop();
  const u8 = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
  if (ext === "txt" || ext === "lrc") return lignesDepuisTexte(decoderTexte(u8).replace(/^\[\d+:\d+(?:\.\d+)?\]/gm, ""));
  if (ext === "docx" || ext === "odt") {
    let zip;
    try { zip = unzipSync(u8, { filter: (f) => f.name === "word/document.xml" || f.name === "content.xml" }); } catch {
      throw new Error("Fichier illisible : est-ce bien un document Word ou LibreOffice ?");
    }
    if (zip["word/document.xml"]) return lignesDepuisTexte(texteDepuisDocxXml(strFromU8(zip["word/document.xml"])));
    if (zip["content.xml"]) return lignesDepuisTexte(texteDepuisOdtXml(strFromU8(zip["content.xml"])));
    throw new Error("Aucun texte trouvé dans ce document.");
  }
  if (ext === "pdf") throw new Error("Les PDF ne sont pas lus : copiez le texte dans un fichier .txt, ou enregistrez-le en Word (.docx).");
  if (ext === "doc") throw new Error("Ancien format Word (.doc) : ouvrez-le dans Word et enregistrez-le en .docx.");
  throw new Error("Format non pris en charge. Utilisez un fichier .txt, .docx ou .odt.");
}

/** Recherche d'un chant : insensible aux accents et à la casse, sur le titre et l'artiste. */
export function normaliser(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
export function chercherPistes(pistes, requete, max = 30) {
  const mots = normaliser(requete).split(/\s+/).filter(Boolean);
  const liste = pistes || [];
  if (!mots.length) return liste.slice(0, max);
  return liste.filter((p) => { const h = normaliser(`${p.title || ""} ${p.artist || ""}`); return mots.every((m) => h.includes(m)); }).slice(0, max);
}
