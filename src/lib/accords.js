// 1.4.15 : notes pour les musiciens (Multimédia › Paroles). Lecture des paroles avec accords « [Do]Ta grâce »
// (ou accords sur la ligne du dessus), transposition, notation (Do Ré Mi / C D E) et doigtés guitare / notes piano.
// Le texte peut venir de l'éditeur riche (HTML). Tout est calculé ici, sans réseau : fonctionne hors connexion.
import { texteDeHtml, texteEtCouleursDeHtml } from "./texteHtml.js";

const LATIN = ["Do", "Do#", "Ré", "Mib", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "Sib", "Si"];
const LATIN_B = ["Do", "Réb", "Ré", "Mib", "Mi", "Fa", "Solb", "Sol", "Lab", "La", "Sib", "Si"];
const ANGLO = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
const ANGLO_B = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const BASES = { do: 0, re: 2, ré: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11, c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

export const NOTATIONS = [
  { id: "fr", label: "Do Ré Mi" },
  { id: "en", label: "C D E" },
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

/** Nom d'une note (classe de hauteur) dans la notation choisie. */
export const nomNote = (pc, notation = "fr", bemol = false) =>
  (notation === "en" ? (bemol ? ANGLO_B : ANGLO) : (bemol ? LATIN_B : LATIN))[mod12(pc)];

/** Accord écrit → texte affiché, transposé de `demi` demi-tons, dans la notation choisie. */
export function ecrireAccord(nom, { demi = 0, notation = "fr", bemol } = {}) {
  const a = lireAccord(nom);
  if (!a) return String(nom || "");
  const b = bemol ?? a.bemol;
  const racine = nomNote(a.pc + demi, notation, b);
  const basse = a.basse === null ? "" : `/${nomNote(a.basse + demi, notation, b)}`;
  return `${racine}${a.qualite}${basse}`;
}

/** Tonalités qui s'écrivent avec des bémols (pour afficher Sib plutôt que La#). */
export const tonaliteEnBemols = (pc, mineur = false) => (mineur ? [2, 5, 7, 0, 10] : [5, 10, 3, 8, 1]).includes(mod12(pc));

/** Tonalité écrite (« Sol », « Lam », « Em ») → { pc, mineur } ou null. */
export function lireTonalite(t) {
  const a = lireAccord(String(t || "").replace(/\s+/g, "").replace(/mineur$/i, "m").replace(/majeur$/i, ""));
  return a ? { pc: a.pc, mineur: /^m(?!aj)/.test(a.qualite), bemol: a.bemol } : null;
}

// Une ligne faite seulement d'accords (« Do      Sol      Lam ») : mots qui sont tous des accords, avec une
// majuscule, et séparés par au moins deux espaces s'il y en a plusieurs (« La la la » reste une parole).
function ligneAccords(ligne) {
  if (/[[\]{}]/.test(ligne) || !ligne.trim()) return null;
  const mots = [...ligne.matchAll(/\S+/g)];
  if (!mots.every((m) => /^[A-GDRMFSL]/.test(m[0]) && lireAccord(m[0]))) return null;
  if (mots.length > 1 && !/\S\s{2,}\S/.test(ligne)) return null;
  return mots.map((m) => ({ col: m.index, accord: m[0] }));
}

// `coul` (1.4.31) : couleurs des caractères de la ligne (éditeur riche) ; chaque morceau garde alors ses couleurs.
function morceauxDe(ligne, coul) {
  const morceaux = [];
  const re = /\[([^\]]{1,16})\]/g;
  let dernier = 0;
  let accord = null;
  let couleurAccord = null;
  let m;
  const pousser = (fin) => {
    const x = { accord, texte: ligne.slice(dernier, fin) };
    if (coul) { x.couleurs = coul.slice(dernier, fin); if (accord !== null && couleurAccord) x.couleurAccord = couleurAccord; }
    morceaux.push(x);
  };
  while ((m = re.exec(ligne))) {
    if (m.index > dernier || accord !== null) pousser(m.index);
    accord = m[1].trim();
    couleurAccord = coul ? coul[m.index + 1] || null : null;
    dernier = re.lastIndex;
  }
  pousser(ligne.length);
  return morceaux.filter((x) => x.accord !== null || x.texte);
}

/**
 * Texte avec accords (texte simple ou HTML de l'éditeur) → lignes :
 * { type: "titre", texte } | { type: "vide" } | { type: "ligne", morceaux: [{ accord, texte }] }.
 * Accords entre crochets dans la parole, ou sur une ligne d'accords au-dessus de la parole (placés à la même colonne).
 * « {c: Refrain} », « {comment: …} », « {title: …} » donnent un titre de partie ; les autres directives sont ignorées.
 */
export function lireChordPro(source) {
  const html = /<[a-z][^>]*>/i.test(String(source || ""));
  const brut = html ? texteDeHtml(source) : String(source || "");
  const lignes = brut.replace(/\r\n?/g, "\n").split("\n");
  // 1.4.31 : couleurs choisies dans l'éditeur, caractère par caractère (seulement si le texte correspond exactement).
  let couleursLignes = null;
  if (html) {
    const tc = texteEtCouleursDeHtml(source);
    if (tc.texte === lignes.join("\n") && tc.couleurs.some(Boolean)) {
      couleursLignes = [];
      let k = 0;
      for (const l of lignes) { couleursLignes.push(tc.couleurs.slice(k, k + l.length)); k += l.length + 1; }
    }
  }
  const res = [];
  for (let i = 0; i < lignes.length; i++) {
    const ligne = lignes[i];
    const coul = couleursLignes ? couleursLignes[i] : null;
    const dir = /^\s*\{\s*(c|comment|title|t|soc|start_of_chorus|eoc|end_of_chorus)\s*:?\s*([^}]*)\}\s*$/i.exec(ligne);
    if (dir) {
      const cle = dir[1].toLowerCase();
      if (cle === "eoc" || cle === "end_of_chorus") res.push({ type: "vide" });
      else {
        const titre = { type: "titre", texte: dir[2].trim() || "Refrain" };
        const c = coul && coul.find(Boolean);
        if (c) titre.couleur = c;
        res.push(titre);
      }
      continue;
    }
    if (/^\s*\{[^}]*\}\s*$/.test(ligne)) continue;
    if (!ligne.trim()) { res.push({ type: "vide" }); continue; }
    const accords = ligneAccords(ligne);
    if (accords) {
      const suite = lignes[i + 1];
      const parole = suite !== undefined && suite.trim() && !ligneAccords(suite) && !/^\s*\{/.test(suite) && !/\[/.test(suite) ? suite : null;
      const avecCouleurAccord = (x, a) => { const c = coul && coul[a.col]; if (c) x.couleurAccord = c; return x; };
      if (parole === null) {
        res.push({ type: "ligne", morceaux: accords.map((a) => avecCouleurAccord({ accord: a.accord, texte: " " }, a)) });
        continue;
      }
      // Chaque accord se place à sa colonne dans la parole (au bout si la parole est plus courte).
      const coulP = couleursLignes ? couleursLignes[i + 1] : null;
      const morceau = (accord, debut, fin) => {
        const x = { accord, texte: parole.slice(debut, fin) };
        if (coulP) x.couleurs = coulP.slice(debut, fin);
        return x;
      };
      const morceaux = [];
      if (accords[0].col > 0) morceaux.push(morceau(null, 0, Math.min(accords[0].col, parole.length)));
      accords.forEach((a, k) => {
        const debut = Math.min(a.col, parole.length);
        const fin = k + 1 < accords.length ? Math.min(accords[k + 1].col, parole.length) : parole.length;
        morceaux.push(avecCouleurAccord(morceau(a.accord, debut, Math.max(debut, fin)), a));
      });
      res.push({ type: "ligne", morceaux: morceaux.filter((x) => x.accord !== null || x.texte) });
      i++;
      continue;
    }
    res.push({ type: "ligne", morceaux: morceauxDe(ligne, coul) });
  }
  return res;
}

/**
 * 1.4.21 — Disposition « partition » (police à chasse fixe) : une ligne de lireChordPro devient
 * { accords: [{ col, accord, nom }], paroles }. Chaque accord est au-dessus de la lettre où il tombe ; si deux
 * accords se toucheraient, la parole est complétée par des espaces pour qu'ils restent lisibles.
 * `nom(accord)` : nom affiché (notation, transposition).
 */
export function lignePartition(morceaux, nom = (a) => a) {
  let paroles = "";
  let libre = 0; // première colonne libre après l'accord précédent
  const accords = [];
  const couleurs = []; // 1.4.31 : couleur de chaque caractère de la parole (éditeur riche), sinon null
  let colore = false;
  for (const m of morceaux || []) {
    const texte = String(m.texte ?? "").replace(/\t/g, " ");
    if (m.accord) {
      const etiquette = String(nom(m.accord));
      if (paroles.length < libre) { couleurs.push(...new Array(libre - paroles.length).fill(null)); paroles += " ".repeat(libre - paroles.length); }
      const a = { col: paroles.length, accord: m.accord, nom: etiquette };
      if (m.couleurAccord) { a.couleur = m.couleurAccord; colore = true; }
      accords.push(a);
      libre = paroles.length + etiquette.length + 1;
    }
    for (let k = 0; k < texte.length; k++) couleurs.push(m.couleurs ? m.couleurs[k] || null : null);
    if (m.couleurs && m.couleurs.some(Boolean)) colore = true;
    paroles += texte;
  }
  const finale = paroles.replace(/\s+$/, "");
  const res = { accords, paroles: finale };
  if (colore) res.couleurs = couleurs.slice(0, finale.length);
  return res;
}

/** 1.4.31 : parole + couleurs -> morceaux de même couleur [{ texte, couleur }], pour l'affichage. */
export function segmentsColores(paroles, couleurs) {
  const texte = String(paroles || "");
  if (!couleurs) return texte ? [{ texte, couleur: null }] : [];
  const res = [];
  for (let k = 0; k < texte.length; k++) {
    const c = couleurs[k] || null;
    const dernier = res[res.length - 1];
    if (dernier && dernier.couleur === c) dernier.texte += texte[k];
    else res.push({ texte: texte[k], couleur: c });
  }
  return res;
}

/** Ligne d'accords (texte) à partir des colonnes : « Em   D ». */
export function ligneAccordsTexte(accords) {
  let l = "";
  for (const a of accords) {
    if (l.length < a.col) l += " ".repeat(a.col - l.length);
    l += a.nom;
  }
  return l;
}

/** Tonalité de départ : celle écrite par l'admin, sinon le premier accord du chant. */
export function tonaliteDepart(tonalite, lignes) {
  const t = lireTonalite(tonalite);
  if (t) return t;
  for (const l of lignes || []) {
    for (const m of l.morceaux || []) {
      const a = m.accord && lireAccord(m.accord);
      if (a) return { pc: a.pc, mineur: /^m(?!aj)/.test(a.qualite), bemol: a.bemol };
    }
  }
  return null;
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

// ── 1.4.34 : notes accrochées à une lettre (éditeur « Placer les notes » de l'admin) ──────────────────────────
// Avant, une ligne de notes au-dessus de la parole était placée avec des espaces dans l'éditeur riche (police
// proportionnelle) : à l'affichage (chasse fixe), la note tombait ailleurs. Désormais chaque note est accrochée à
// une lettre précise et enregistrée entre crochets juste avant elle : « [G#]lieu ».

/**
 * Texte avec accords (HTML de l'éditeur ou texte simple, crochets ou lignes de notes) → modèle d'édition :
 * [{ type: "vide" } | { type: "titre", texte, couleur } | { type: "ligne", texte, couleurs|null, accords: { index: { accord, couleur } } }].
 * Les lignes de notes au-dessus de la parole sont converties : chaque note est accrochée à la lettre de sa colonne.
 */
export function modeleAccords(source) {
  const lignes = [];
  for (const l of lireChordPro(source)) {
    if (l.type === "vide") {
      if (lignes.length && lignes[lignes.length - 1].type !== "vide") lignes.push({ type: "vide" });
      continue;
    }
    if (l.type === "titre") { lignes.push({ type: "titre", texte: l.texte, couleur: l.couleur || null }); continue; }
    let texte = "";
    const couleurs = [];
    const accords = {};
    let colore = false;
    for (const m of l.morceaux) {
      if (m.accord) {
        if (accords[texte.length]) { texte += " "; couleurs.push(null); } // deux notes collées : une espace entre elles
        accords[texte.length] = { accord: m.accord, couleur: m.couleurAccord || null };
      }
      const t = String(m.texte ?? "").replace(/\t/g, " ");
      for (let k = 0; k < t.length; k++) {
        const c = m.couleurs ? m.couleurs[k] || null : null;
        if (c) colore = true;
        couleurs.push(c);
      }
      texte += t;
    }
    lignes.push({ type: "ligne", texte, couleurs: colore ? couleurs : null, accords });
  }
  while (lignes.length && lignes[lignes.length - 1].type === "vide") lignes.pop();
  while (lignes.length && lignes[0].type === "vide") lignes.shift();
  return lignes;
}

const echapperHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const enCouleur = (t, c) => (c ? `<span style="color: ${c};">${echapperHtml(t)}</span>` : echapperHtml(t));

/** Modèle d'édition → HTML de l'éditeur riche (une ligne = un paragraphe), notes entre crochets, couleurs gardées. */
export function htmlDepuisModele(lignes) {
  return (lignes || []).map((l) => {
    if (l.type === "vide") return "<p><br></p>";
    if (l.type === "titre") return `<p>${enCouleur(`{c: ${l.texte}}`, l.couleur)}</p>`;
    const texte = String(l.texte || "");
    let html = "";
    let morceau = "";
    let couleurMorceau = null;
    const vider = () => { if (morceau) html += enCouleur(morceau, couleurMorceau); morceau = ""; };
    for (let i = 0; i <= texte.length; i++) {
      const a = l.accords?.[i];
      if (a) { vider(); html += enCouleur(`[${a.accord}]`, a.couleur); }
      if (i === texte.length) break;
      const c = l.couleurs ? l.couleurs[i] || null : null;
      if (morceau && c !== couleurMorceau) vider();
      if (!morceau) couleurMorceau = c;
      morceau += texte[i];
    }
    vider();
    return `<p>${html || "<br>"}</p>`;
  }).join("");
}

/**
 * Mots d'une ligne du modèle, pour les toucher dans l'éditeur : [{ debut, fin, texte }]. Une note posée sur une
 * espace (ou en fin de ligne) devient un petit « mot » à elle, pour pouvoir la retirer ou la changer.
 */
export function motsLigne(ligne) {
  const texte = String(ligne?.texte || "");
  const res = [];
  let i = 0;
  while (i < texte.length) {
    if (texte[i] === " ") { if (ligne.accords?.[i]) res.push({ debut: i, fin: i + 1, texte: " " }); i++; continue; }
    const debut = i;
    while (i < texte.length && texte[i] !== " ") i++;
    res.push({ debut, fin: i, texte: texte.slice(debut, i) });
  }
  if (ligne?.accords?.[texte.length]) res.push({ debut: texte.length, fin: texte.length, texte: "" });
  return res;
}

/** Note valide pour l'éditeur (« G# », « Lam7 », « Ré/Fa# ») : texte nettoyé, ou "" si ce n'est pas une note. */
export function noteValide(t) {
  const s = String(t || "").trim().replace(/\s+/g, "");
  return s && s.length <= 16 && !/[[\]]/.test(s) && lireAccord(s) ? s : "";
}

/**
 * 1.4.34 : une ligne de lignePartition découpée en blocs (mot + espaces qui le suivent, avec ses notes au-dessus).
 * Sur un écran étroit, la ligne passe à la ligne ENTRE deux blocs : une note reste toujours au-dessus de sa lettre.
 * On ne coupe pas tant qu'une note déborde encore sur la suite. Colonnes des notes relatives au bloc.
 */
export function blocsPartition({ accords = [], paroles = "", couleurs = null } = {}) {
  const p = String(paroles || "");
  const tries = [...accords].sort((a, b) => a.col - b.col);
  const coupes = [];
  let finNotes = 0;
  let k = 0;
  for (let i = 1; i < p.length; i++) {
    while (k < tries.length && tries[k].col < i) { finNotes = Math.max(finNotes, tries[k].col + String(tries[k].nom).length); k++; }
    if (p[i - 1] === " " && p[i] !== " " && i >= finNotes) coupes.push(i);
  }
  const bornes = [0, ...coupes, Infinity];
  const blocs = [];
  for (let b = 0; b < bornes.length - 1; b++) {
    const debut = bornes[b];
    const fin = bornes[b + 1];
    const bloc = {
      texte: p.slice(debut, fin === Infinity ? undefined : fin),
      accords: tries.filter((a) => a.col >= debut && a.col < fin).map((a) => ({ ...a, col: a.col - debut })),
    };
    if (couleurs) bloc.couleurs = couleurs.slice(debut, fin === Infinity ? undefined : fin);
    blocs.push(bloc);
  }
  return blocs;
}

// ── 1.4.34 : lignes instrumentales (notes sans paroles) dans l'éditeur ────────────────────────────────────────
/** Ligne du modèle faite seulement de notes (intro, pont, solo…). */
export const estInstrumentale = (l) => l?.type === "ligne" && !String(l.texte || "").trim() && Object.keys(l.accords || {}).length > 0;

/** Notes d'une ligne, dans l'ordre : ["C", "G", …]. */
export const notesDeLigne = (l) => Object.keys(l?.accords || {}).map(Number).sort((a, b) => a - b).map((k) => l.accords[k].accord);

/** Ligne instrumentale à partir d'une suite de notes : écart régulier (4 espaces après chaque note). */
export function ligneInstrumentale(notes = []) {
  let texte = "";
  const accords = {};
  for (const n of notes) {
    accords[texte.length] = { accord: n, couleur: null };
    texte += " ".repeat(String(n).length + 4);
  }
  return { type: "ligne", texte, couleurs: null, accords };
}
