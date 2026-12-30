// 1.4.35 : statut « en ligne » (sans dépendance : testé par presenceHorloge.test.js).
const ONLINE_WINDOW_MS = 2 * 60 * 1000;

// 1.4.35 : last_seen_at est l'heure du SERVEUR (hook presence.pb.js), plus celle du téléphone qui l'envoie (une
// horloge fausse de quelques minutes faisait paraître un membre hors ligne). Pour comparer, on corrige aussi l'horloge
// de CE téléphone : écart mesuré à chaque signal (heure serveur renvoyée − heure locale de la réponse).
// Date PocketBase « 2026-12-30 14:05:00.000Z » lue aussi par Safari (iPhone), qui refuse l'espace.
const lireDate = (d) => new Date(typeof d === "string" ? d.replace(" ", "T") : d).getTime();

let decalageHorloge = 0;
export const maintenantServeur = () => Date.now() + decalageHorloge;
/** Écart d'horloge (ms) d'après l'heure serveur renvoyée par un signal de présence ; ignoré s'il est aberrant. */
export function noterHeureServeur(heureServeur, maintenantLocal = Date.now()) {
  const t = lireDate(heureServeur);
  if (!Number.isFinite(t)) return decalageHorloge;
  const ecart = t - maintenantLocal;
  if (Math.abs(ecart) < 7 * 24 * 3600 * 1000) decalageHorloge = ecart;
  return decalageHorloge;
}

export function isOnline(lastSeenAt) {
  if (!lastSeenAt) return false;
  const t = lireDate(lastSeenAt);
  if (!Number.isFinite(t)) return false;
  return maintenantServeur() - t < ONLINE_WINDOW_MS;
}

export function lastSeenLabel(lastSeenAt) {
  if (!lastSeenAt) return "hors ligne";
  if (isOnline(lastSeenAt)) return "Actif maintenant";
  const diff = Math.max(0, maintenantServeur() - lireDate(lastSeenAt));
  if (diff < 60000) return "Actif à l'instant";
  const mins = Math.floor(diff / 60000);
  if (mins < 60) {
    if (mins <= 5) return "Actif il y a quelques minutes";
    return `Actif il y a ${mins} min`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return hours === 1 ? "Actif il y a 1 heure" : `Actif il y a ${hours} heures`;
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return days === 1 ? "Actif il y a 1 jour" : `Actif il y a ${days} jours`;
  }
  const d = new Date(lireDate(lastSeenAt));
  return `Vu le ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
}
