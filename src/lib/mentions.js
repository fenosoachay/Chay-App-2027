// 1.4.35 : mentions « @Prénom Nom » (messages de groupe et commentaires). Le texte garde « @Prénom Nom » en clair :
// le serveur y reconnaît les membres (messagerieSecurite.mentionnes) ; les anciennes versions de l'app l'affichent tel
// quel. À l'écran : le nom en couleur ; avec « @ » dans les messages, sans « @ » dans les commentaires.

export const plierNom = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Morceaux d'un texte : [{ texte, mention: false } | { texte: "@Nom", nom: "Nom", mention: true }]. Les noms les plus
 * longs d'abord (« @Feno Rakoto » avant « @Feno ») ; un nom n'est reconnu que suivi d'une fin de mot.
 */
export function decouperMentions(texte, noms = []) {
  const t = String(texte || "");
  const liste = [...new Set((noms || []).map((n) => String(n || "").trim()).filter((n) => n.length >= 2))].sort((a, b) => b.length - a.length);
  if (!t.includes("@") || !liste.length) return [{ texte: t, mention: false }];
  const re = new RegExp(`@(${liste.map(echapper).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  const out = [];
  let i = 0;
  for (const m of t.matchAll(re)) {
    if (m.index > i) out.push({ texte: t.slice(i, m.index), mention: false });
    out.push({ texte: m[0], nom: m[1], mention: true });
    i = m.index + m[0].length;
  }
  if (i < t.length) out.push({ texte: t.slice(i), mention: false });
  return out.length ? out : [{ texte: t, mention: false }];
}

/** Mention en cours de frappe juste avant le curseur : { debut, q } (q = ce qui suit « @ »), sinon null. */
export function requeteMention(texteAvant) {
  const m = /(^|[\s(])@([\p{L}\p{N}'’-]{0,30}(?: [\p{L}\p{N}'’-]{0,30})?)$/u.exec(String(texteAvant || ""));
  if (!m) return null;
  return { debut: m.index + m[1].length, q: m[2] };
}

/** Suggestions : membres dont le nom (ou un de ses mots) commence par la recherche, sans accents ; 6 au plus. */
export function suggestionsMention(q, candidats = [], max = 6) {
  const r = plierNom(q).trim();
  const ok = (c) => {
    const n = plierNom(c.nom);
    if (!r) return true;
    return n.startsWith(r) || n.split(/\s+/).some((mot) => mot.startsWith(r));
  };
  return (candidats || []).filter((c) => c && c.nom && ok(c)).slice(0, max);
}

/** Texte après le choix d'un membre : « @recherche » remplacé par « @Prénom Nom  » ; nouvelle position du curseur. */
export function insererMention(valeur, curseur, debut, nom) {
  const v = String(valeur || "");
  const avant = v.slice(0, debut);
  const apres = v.slice(curseur);
  const ajout = `@${nom}${apres.startsWith(" ") ? "" : " "}`;
  return { valeur: avant + ajout + apres, curseur: avant.length + ajout.length };
}
