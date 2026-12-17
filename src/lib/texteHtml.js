// 1.4.15 : texte de l'éditeur riche (HTML) → texte simple, une ligne par paragraphe ou retour à la ligne.
// Utilisé par les accords des musiciens et le karaoké. Sans DOM : fonctionne aussi dans les tests.
const ENTITES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rsquo: "’", lsquo: "‘", hellip: "…", laquo: "«", raquo: "»" };
// 1.4.21 : lettres accentuées écrites en entités (« &eacute; », « &Ccedil; »…).
for (const [l, accents] of Object.entries({ a: "grave:à,acute:á,circ:â,uml:ä", e: "grave:è,acute:é,circ:ê,uml:ë", i: "circ:î,uml:ï", o: "circ:ô,uml:ö", u: "grave:ù,circ:û,uml:ü", c: "cedil:ç", y: "uml:ÿ" })) {
  for (const paire of accents.split(",")) {
    const [nom, car] = paire.split(":");
    ENTITES[`${l}${nom}`] = car;
    ENTITES[`${l.toUpperCase()}${nom}`] = car.toUpperCase();
  }
}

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
      return ENTITES[e] ?? ENTITES[e.toLowerCase()] ?? m;
    })
    .replace(/ /g, " ")
    .replace(/\n$/, "");
}

// 1.4.31 : même texte que texteDeHtml (retours \r\n et \r changés en \n), avec la COULEUR de chaque caractère
// (couleur choisie dans l'éditeur : style="color: …" ou <font color>), pour les notes des musiciens.
// Seules les couleurs sûres sont gardées (#abc, rgb(…), rgba(…), nom de couleur) ; sans couleur : null.
const VIDES = new Set(["br", "img", "hr", "input", "meta", "link", "wbr", "col", "source"]);
const COULEUR_SURE = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.%]+\s*,\s*[\d.%]+\s*,\s*[\d.%]+\s*(,\s*[\d.%]+\s*)?\)|[a-z]{3,20})$/i;
function couleurDeBalise(balise) {
  const style = /\sstyle\s*=\s*("([^"]*)"|'([^']*)')/i.exec(balise);
  const decl = style ? /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(style[2] ?? style[3] ?? "") : null;
  const attr = /^<\s*font\b/i.test(balise) ? /\scolor\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(balise) : null;
  const brut = decl ? decl[1] : attr ? (attr[2] ?? attr[3] ?? attr[4]) : null;
  const c = brut ? brut.replace(/!important/i, "").trim() : null;
  return c && COULEUR_SURE.test(c) && !/^(inherit|initial|unset|currentcolor)$/i.test(c) ? c : null;
}
export function texteEtCouleursDeHtml(html) {
  const source = String(html || "");
  let texte = "";
  const couleurs = [];
  const pile = []; // { nom, couleur }
  const actuelle = () => (pile.length ? pile[pile.length - 1].couleur : null);
  const ajouter = (t, c) => { texte += t; for (let k = 0; k < t.length; k++) couleurs.push(c); };
  const re = /<\s*br\s*\/?>|<\/\s*([a-z0-9]+)\s*>|<[^>]+>|&(#x[0-9a-f]+|#\d+|[a-z]+);|[^<&]+|[<&]/gi;
  let m;
  while ((m = re.exec(source))) {
    const t = m[0];
    if (/^<\s*br\s*\/?>$/i.test(t)) { ajouter("\n", actuelle()); continue; }
    if (m[1] !== undefined) {
      const nom = m[1].toLowerCase();
      const c = actuelle();
      let i = pile.length - 1;
      while (i >= 0 && pile[i].nom !== nom) i--;
      if (i >= 0) pile.length = i;
      if (/^(p|div|li|h[1-6]|blockquote|pre)$/.test(nom)) ajouter("\n", c);
      continue;
    }
    if (t[0] === "<" && t.length > 1) {
      const nom = (/^<\s*([a-z0-9]+)/i.exec(t)?.[1] || "").toLowerCase();
      if (nom && !VIDES.has(nom) && !/\/\s*>$/.test(t)) pile.push({ nom, couleur: couleurDeBalise(t) || actuelle() });
      continue;
    }
    if (m[2] !== undefined) {
      const e = m[2];
      let car;
      if (e[0] === "#") {
        const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        car = Number.isFinite(n) ? String.fromCodePoint(n) : t;
      } else car = ENTITES[e] ?? ENTITES[e.toLowerCase()] ?? t;
      ajouter(car, actuelle());
      continue;
    }
    ajouter(t, actuelle());
  }
  // Mêmes finitions que texteDeHtml, puis retours à la ligne normalisés (caractère par caractère).
  let fin = "";
  const finCouleurs = [];
  for (let k = 0; k < texte.length; k++) {
    let car = texte[k] === "\u00a0" ? " " : texte[k];
    if (car === "\r") { if (texte[k + 1] === "\n") continue; car = "\n"; }
    fin += car;
    finCouleurs.push(couleurs[k]);
  }
  if (fin.endsWith("\n")) { fin = fin.slice(0, -1); finCouleurs.pop(); }
  return { texte: fin, couleurs: finCouleurs };
}

/** Lignes non vides d'une parole (HTML ou texte), pour le karaoké. */
export function lignesParole(html) {
  return texteDeHtml(html).split("\n").map((l) => l.trim()).filter(Boolean);
}
