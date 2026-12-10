// 1.4.16 : Bible › Conseils de lecture. L'admin écrit un texte libre (Admin › Bible › Conseils de lecture) ;
// il est découpé en fiches colorées :
//   - chaque titre (Titre 1, 2 ou 3 de l'éditeur) commence une nouvelle fiche ;
//   - chaque citation (bouton « citation » de l'éditeur) devient une fiche verset, dorée ;
//     si sa dernière ligne ressemble à une référence (« Psaume 119.105 »), elle est affichée à part ;
//   - le texte avant le premier titre sert d'introduction.

/** Couleurs des fiches, dans l'ordre (rgb pour les fonds transparents). */
export const COULEURS_FICHES = [
  { nom: "violet", rgb: "138, 86, 226", titre: "#7c4ddb", titreSombre: "#c9b6ff" },
  { nom: "vert d'eau", rgb: "29, 158, 117", titre: "#0f7a5a", titreSombre: "#8ee3c4" },
  { nom: "corail", rgb: "216, 90, 48", titre: "#b4481f", titreSombre: "#ffb59a" },
  { nom: "bleu", rgb: "55, 138, 221", titre: "#1f68b3", titreSombre: "#a9cdf5" },
  { nom: "rose", rgb: "212, 83, 126", titre: "#b03a63", titreSombre: "#f6a9c3" },
];
export const COULEUR_VERSET = { nom: "or", rgb: "245, 185, 58", titre: "#9a6a05", titreSombre: "#ffd27a" };

const REFERENCE = /^[1-3]?\s?[A-ZÉÈÂÎÔ][a-zA-Zéèêëàâîïôûüç'’ -]{1,30}\s\d{1,3}(\s?[.:,]\s?\d{1,3}([-–]\d{1,3})?)?\s*\.?$/;

/** Sépare une éventuelle référence (dernière ligne) du texte d'une citation. */
export function separerReference(texte) {
  const lignes = String(texte || "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (lignes.length > 1 && REFERENCE.test(lignes[lignes.length - 1])) {
    return { texte: lignes.slice(0, -1).join("\n"), reference: lignes[lignes.length - 1].replace(/\.$/, "") };
  }
  const m = lignes.join("\n").match(/^([\s\S]*?[»"”.!?])\s*[-–—(]?\s*([1-3]?\s?[A-ZÉ][^()«»]{1,30}\d{1,3}[.:,]\d{1,3}(?:[-–]\d{1,3})?)\)?\s*$/);
  if (m && REFERENCE.test(m[2].trim())) return { texte: m[1].trim(), reference: m[2].trim() };
  return { texte: lignes.join("\n"), reference: "" };
}

/**
 * Éléments de premier niveau du texte -> { intro: [html], fiches: [{ type, titre, html, texte, reference, couleur }] }.
 * `elements` : [{ tag: "h2" | "p" | "blockquote" | "ul" | …, html, texte }] (texte brut avec \n entre les lignes).
 */
export function decouperConseils(elements) {
  const intro = [];
  const fiches = [];
  let courante = null;
  let n = 0;
  for (const el of elements || []) {
    const tag = String(el.tag || "").toLowerCase();
    const vide = !String(el.texte || "").trim();
    if (/^h[1-6]$/.test(tag)) {
      if (vide) continue;
      courante = { type: "conseil", titre: el.texte.trim(), html: [], couleur: COULEURS_FICHES[n % COULEURS_FICHES.length] };
      n += 1;
      fiches.push(courante);
    } else if (tag === "blockquote") {
      if (vide) continue;
      const precedente = fiches[fiches.length - 1];
      if (precedente && precedente.type === "verset" && precedente.suite) {
        precedente.brut += `\n${el.texte}`;
        Object.assign(precedente, separerReference(precedente.brut));
      } else {
        fiches.push({ type: "verset", brut: el.texte, ...separerReference(el.texte), couleur: COULEUR_VERSET, suite: true });
      }
      courante = null;
      continue;
    } else if (vide && tag === "p") {
      // ligne vide : ne coupe pas une fiche
    } else if (courante) {
      courante.html.push(el.html);
    } else if (fiches.length) {
      // Texte après une citation, sans nouveau titre : fiche sans titre, à sa place dans la page.
      courante = { type: "conseil", titre: "", html: [el.html], couleur: COULEURS_FICHES[n % COULEURS_FICHES.length] };
      n += 1;
      fiches.push(courante);
    } else {
      intro.push(el.html);
    }
    const derniere = fiches[fiches.length - 1];
    if (derniere && derniere.type === "verset") derniere.suite = false;
  }
  return { intro, fiches: fiches.map(({ brut, suite, ...f }) => f) };
}
