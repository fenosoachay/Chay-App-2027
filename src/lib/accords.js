// 1.4.15 : notes pour les musiciens (Multimédia › Paroles). Lecture des paroles avec accords « [Do]Ta grâce »,
// transposition, notation (Do Ré Mi / C D E / solfa) et doigtés guitare / notes piano. Tout est calculé ici,
// sans réseau : fonctionne hors connexion.

const LATIN = ["Do", "Do#", "Ré", "Mib", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "Sib", "Si"];
const LATIN_B = ["Do", "Réb", "Ré", "Mib", "Mi", "Fa", "Solb", "Sol", "Lab", "La", "Sib", "Si"];
const ANGLO = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
const ANGLO_B = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const SOLFA = ["d", "di", "r", "ri", "m", "f", "fi", "s", "si", "l", "ta", "t"];
const BASES = { do: 0, re: 2, ré: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11, c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

export const NOTATIONS = [
  { id: "fr", label: "Do Ré Mi" },
  { id: "en", label: "C D E" },
  { id: "solfa", label: "Solfa" },
];

const mod12 = (n) => ((n % 12) + 12) % 12;

/** Lit une note (« Ré », « re », « F# », « Sib », « Bb ») au début du texte → { pc, alt, reste } ou null. */
function lireNote(t) {
  const m = /^(do|ré|re|mi|fa|sol|la|si|[a-g])(#|♯|b|♭)?/i.exec(String(t || "").trim());
  if (!m) return null;
  const base = BASES[m[1].toLowerCase()];
  if (base === undefined) return null;
  const alt = m[2] === "#" || m[2] === "♯" ? 1 : m[2] === "b" || m[2] === "♭" ? -1 : 0;
  return { pc: mod12(base + alt), bemol: alt < 0, reste: String(t).trim().slice(m[0].length) };
}

/** Accord écrit → { pc, qualite, basse, bemol } (qualite : « m », « 7 », « m7 », « maj7 », « sus4 »…), ou null. */
export function lireAccord(nom) {
  const n = lireNote(nom);
  if (!n) return null;
  const [q, b] = n.reste.split("/");
  const basse = b ? lireNote(b) : null;
  const qualite = q.trim().replace(/^min(?!or)/i, "m").replace(/^M(?=7)/, "maj");
  if (qualite && !/^(m|maj|min|dim|aug|sus|add|\+|°|ø|[0-9(])/i.test(qualite)) return null;
  return { pc: n.pc, qualite, basse: basse ? basse.pc : null, bemol: n.bemol || Boolean(basse?.bemol) };
}

const nomNote = (pc, notation, bemol, tonique) => {
  if (notation === "solfa") return SOLFA[mod12(pc - (tonique ?? 0))];
  if (notation === "en") return (bemol ? ANGLO_B : ANGLO)[mod12(pc)];
  return (bemol ? LATIN_B : LATIN)[mod12(pc)];
};

/** Accord écrit → texte affiché, transposé de `demi` demi-tons, dans la notation choisie. */
export function ecrireAccord(nom, { demi = 0, notation = "fr", tonique = 0 } = {}) {
  const a = lireAccord(nom);
  if (!a) return String(nom || "");
  const racine = nomNote(a.pc + demi, notation, a.bemol, tonique);
  const basse = a.basse === null ? "" : `/${nomNote(a.basse + demi, notation, a.bemol, tonique)}`;
  return `${racine}${a.qualite}${basse}`;
}

/** Tonalité écrite (« Sol », « Lam », « Em ») → { pc, mineur } ou null. */
export function lireTonalite(t) {
  const a = lireAccord(String(t || "").replace(/\s+/g, "").replace(/mineur$/i, "m").replace(/majeur$/i, ""));
  return a ? { pc: a.pc, mineur: /^m(?!aj)/.test(a.qualite), bemol: a.bemol } : null;
}

/**
 * Texte avec accords → lignes : { type: "titre", texte } | { type: "vide" } | { type: "ligne", morceaux: [{ accord, texte }] }.
 * « {c: Refrain} », « {comment: …} », « {title: …} » donnent un titre de partie ; les autres directives sont ignorées.
 */
export function lireChordPro(source) {
  return String(source || "").replace(/\r\n?/g, "\n").split("\n").map((ligne) => {
    const dir = /^\s*\{\s*(c|comment|title|t|soc|start_of_chorus|eoc|end_of_chorus)\s*:?\s*([^}]*)\}\s*$/i.exec(ligne);
    if (dir) {
      const cle = dir[1].toLowerCase();
      if (cle === "eoc" || cle === "end_of_chorus") return { type: "vide" };
      return { type: "titre", texte: dir[2].trim() || "Refrain" };
    }
    if (/^\s*\{[^}]*\}\s*$/.test(ligne)) return null;
    if (!ligne.trim()) return { type: "vide" };
    const morceaux = [];
    const re = /\[([^\]]{1,16})\]/g;
    let dernier = 0;
    let accord = null;
    let m;
    while ((m = re.exec(ligne))) {
      if (m.index > dernier || accord !== null) morceaux.push({ accord, texte: ligne.slice(dernier, m.index) });
      accord = m[1].trim();
      dernier = re.lastIndex;
    }
    morceaux.push({ accord, texte: ligne.slice(dernier) });
    return { type: "ligne", morceaux: morceaux.filter((x) => x.accord !== null || x.texte) };
  }).filter(Boolean);
}

// Intervalles (demi-tons depuis la fondamentale) des qualités courantes, pour le clavier.
const INTERVALLES = [
  [/^(m7b5|ø)/, [0, 3, 6, 10]], [/^(dim7|°7)/, [0, 3, 6, 9]], [/^(dim|°)/, [0, 3, 6]], [/^(aug|\+)/, [0, 4, 8]],
  [/^maj7/, [0, 4, 7, 11]], [/^m7/, [0, 3, 7, 10]], [/^m6/, [0, 3, 7, 9]], [/^m(?!aj)/, [0, 3, 7]],
  [/^sus2/, [0, 2, 7]], [/^sus4?/, [0, 5, 7]], [/^7sus4/, [0, 5, 7, 10]], [/^9/, [0, 4, 7, 10, 14]], [/^7/, [0, 4, 7, 10]],
  [/^6/, [0, 4, 7, 9]], [/^add9/, [0, 4, 7, 14]], [/^5/, [0, 7]],
];

/** Notes (classes de hauteur 0-11) d'un accord, pour le dessin du clavier. */
export function notesAccord(nom, demi = 0) {
  const a = lireAccord(nom);
  if (!a) return [];
  const iv = (INTERVALLES.find(([re]) => re.test(a.qualite)) || [null, [0, 4, 7]])[1];
  const notes = iv.map((i) => mod12(a.pc + demi + i));
  return a.basse === null ? notes : [mod12(a.basse + demi), ...notes.filter((n) => n !== mod12(a.basse + demi))];
}

// Guitare (cordes Mi grave → Mi aigu, -1 = corde non jouée). Positions ouvertes connues, sinon barré.
const OUVERTS = {
  "0:": [-1, 3, 2, 0, 1, 0], "2:": [-1, -1, 0, 2, 3, 2], "4:": [0, 2, 2, 1, 0, 0], "7:": [3, 2, 0, 0, 0, 3], "9:": [-1, 0, 2, 2, 2, 0],
  "2:m": [-1, -1, 0, 2, 3, 1], "4:m": [0, 2, 2, 0, 0, 0], "9:m": [-1, 0, 2, 2, 1, 0],
  "0:7": [-1, 3, 2, 3, 1, 0], "2:7": [-1, -1, 0, 2, 1, 2], "4:7": [0, 2, 0, 1, 0, 0], "7:7": [3, 2, 0, 0, 0, 1], "9:7": [-1, 0, 2, 0, 2, 0], "11:7": [-1, 2, 1, 2, 0, 2],
  "4:m7": [0, 2, 0, 0, 0, 0], "9:m7": [-1, 0, 2, 0, 1, 0], "2:m7": [-1, -1, 0, 2, 1, 1],
};
const FORMES = { // forme de Mi (fondamentale corde 6) et forme de La (corde 5), à décaler.
  "": [[0, 2, 2, 1, 0, 0], [-1, 0, 2, 2, 2, 0]], m: [[0, 2, 2, 0, 0, 0], [-1, 0, 2, 2, 1, 0]],
  7: [[0, 2, 0, 1, 0, 0], [-1, 0, 2, 0, 2, 0]], m7: [[0, 2, 0, 0, 0, 0], [-1, 0, 2, 0, 1, 0]],
};
const famille = (q) => (/^m7/.test(q) ? "m7" : /^m(?!aj)/.test(q) ? "m" : /^7|^9/.test(q) ? "7" : "");

/** Doigté guitare : { cordes: [6 cases], barre: case | 0 }. Simplifié en accord de base (majeur, mineur, 7, m7). */
export function doigteGuitare(nom, demi = 0) {
  const a = lireAccord(nom);
  if (!a) return null;
  const pc = mod12(a.pc + demi);
  const f = famille(a.qualite);
  const ouvert = OUVERTS[`${pc}:${f}`];
  if (ouvert) return { cordes: ouvert, barre: 0 };
  const caseMi = mod12(pc - 4) || 12;
  const caseLa = mod12(pc - 9) || 12;
  const [formeMi, formeLa] = FORMES[f];
  const [forme, decal] = caseLa < caseMi ? [formeLa, caseLa] : [formeMi, caseMi];
  return { cordes: forme.map((c) => (c < 0 ? -1 : c + decal)), barre: decal };
}
