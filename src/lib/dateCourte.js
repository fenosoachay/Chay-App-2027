// 1.4.37 : date de publication des vidéos, au format court « 01.01.27 », placée avant le titre
// (« Publié le 01.01.27 · Titre »).

/** « 01.01.27 » (jour.mois.année sur 2 chiffres, heure de Paris) ; "" si la date est absente ou invalide. */
export function dateCourte(valeur) {
  if (!valeur) return "";
  const d = new Date(String(valeur).replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return "";
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "2-digit" })
      .formatToParts(d).map((x) => [x.type, x.value])
  );
  return `${p.day}.${p.month}.${p.year}`;
}

/** « Publié le 01.01.27 » ; "" si pas de date (sous le titre, dans la vidéo ouverte). */
export function publieLe(date) {
  const d = dateCourte(date);
  return d ? `Publié le ${d}` : "";
}

/** « Publié le 01.01.27 · Titre » ; le titre seul si pas de date. */
export function titreDate(titre, date) {
  const d = dateCourte(date);
  const t = String(titre || "").trim();
  if (!d) return t;
  return t ? `Publié le ${d} · ${t}` : `Publié le ${d}`;
}
