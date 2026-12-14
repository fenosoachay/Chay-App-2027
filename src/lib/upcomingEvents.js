import { isISODate, toISODate } from "./localDate.js";

export function meetingDateOf(event) {
  return event.event_date || event.date;
}

export const HEURE_RE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** Heure de la réunion (HH:MM) ou "" (réunion créée avant 1.3.6). */
export const heureReunion = (event) => (HEURE_RE.test(String(event?.event_time || "")) ? event.event_time : "");

/** « à 18:30 » -> « 18 h 30 » (affichage). */
export const formatHeure = (hhmm) => (HEURE_RE.test(hhmm || "") ? hhmm.replace(":", " h ") : "");

/**
 * Réunions à venir : non archivées, et dont l'heure n'est pas encore passée aujourd'hui (la tâche serveur
 * les archive ensuite ; ici elles disparaissent tout de suite). `now` = heure locale de l'appareil.
 */
/** « 13:00 » -> « 13:10 » (au plus « 23:59 », la réunion reste alors jusqu'à minuit). */
export function plusDix(heure) {
  const [h, m] = String(heure).split(":").map(Number);
  const total = Math.min(h * 60 + m + 10, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function upcomingEvents(events, today = toISODate(), now = new Date()) {
  const maintenant = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return events
    .filter((event) => {
      if (event.archived === true) return false;
      if (!isISODate(event.date)) return false;
      // 1.4.18 : avec programme, la réunion (et ses chants) reste jusqu'à minuit ; sans programme, elle disparaît
      // 10 minutes après l'heure de début.
      const heure = heureReunion(event);
      if (heure && !event.programme && meetingDateOf(event) === today && plusDix(heure) <= maintenant) return false;
      const meetingDate = meetingDateOf(event);
      return isISODate(meetingDate) &&
        meetingDate >= today &&
        (!event.event_date || event.date <= today);
    })
    .sort((a, b) => {
      const meetingDateDiff = meetingDateOf(a).localeCompare(meetingDateOf(b));
      if (meetingDateDiff !== 0) return meetingDateDiff;
      // Même jour : par heure (réunions sans heure en dernier).
      const heureDiff = (heureReunion(a) || "99:99").localeCompare(heureReunion(b) || "99:99");
      if (heureDiff !== 0) return heureDiff;
      const publicationDateDiff = a.date.localeCompare(b.date);
      if (publicationDateDiff !== 0) return publicationDateDiff;
      return String(a.id || "").localeCompare(String(b.id || ""));
    });
}
