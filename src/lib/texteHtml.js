// 1.4.15 : texte de l'éditeur riche (HTML) → texte simple, une ligne par paragraphe ou retour à la ligne.
// Utilisé par les accords des musiciens et le karaoké. Sans DOM : fonctionne aussi dans les tests.
const ENTITES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", hellip: "…", laquo: "«", raquo: "»" };

export function texteDeHtml(html) {
  return String(html || "")
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-6]|blockquote|pre)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTITES[e.toLowerCase()] ?? m;
    })
    .replace(/ /g, " ")
    .replace(/\n$/, "");
}

/** Lignes non vides d'une parole (HTML ou texte), pour le karaoké. */
export function lignesParole(html) {
  return texteDeHtml(html).split("\n").map((l) => l.trim()).filter(Boolean);
}
