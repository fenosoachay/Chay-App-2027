import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { formatTimestamp, parseTimestamp } from "@/lib/formatTimestamp";
import { noterHeureServeur } from "@/lib/presenceHorloge";

const pendingCreate = new Map();

// 1.4.35 : « en ligne » calculé à l'heure du serveur (src/lib/presenceHorloge.js, testé).
export { isOnline, lastSeenLabel, maintenantServeur, noterHeureServeur } from "@/lib/presenceHorloge";

// Heartbeat: ensure a MemberProfile exists for the user, then refresh last_seen_at periodically.
// 1.4.35 : appelé une seule fois (Layout), avec le réglage Confidentialité « statut en ligne visible » : un membre
// qui l'a masqué n'envoie plus rien (avant, un 2e signal partait de Layout sans tenir compte du réglage).
export function usePresenceHeartbeat(user, enabled = true) {
  useEffect(() => {
    if (!user?.id || !enabled) return;
    let profileId = null;
    let interval = null;
    let surVisibilite = null;
    let stopped = false;

    const ensure = async () => {
      const name =
        [user.first_name, user.last_name].filter(Boolean).join(" ") ||
        user.full_name ||
        (user.email ? user.email.split("@")[0] : "Membre");
      // Infos publiques copiées depuis le compte : lisibles par tous les membres
      // (l'entité User n'est pas lisible par les non-administrateurs).
      const publicInfo = {
        display_name: name,
        avatar_url: user.profile_photo_url || "",
        cover_url: user.cover_photo_url || "",
        bio: user.profile_bio || "",
      };
      // 1.4.35 : le PLUS ANCIEN profil, celui que dedupeProfiles() garde à l'affichage. Avant, le signal mettait à
      // jour le plus récent : avec un profil en double, le membre restait affiché « vu le 30 nov. » alors qu'il était
      // là. (Le serveur recopie aussi l'heure sur les doubles, pour les anciennes versions de l'app.)
      const existing = await base44.entities.MemberProfile
        .filter({ created_by_id: user.id }, "created_date", 1)
        .catch(() => []);
      if (existing && existing[0]) {
        profileId = existing[0].id;
        const p = existing[0];
        const changed = Object.keys(publicInfo).some((k) => (p[k] || "") !== publicInfo[k]);
        if (changed) {
          await base44.entities.MemberProfile.update(profileId, publicInfo).catch(() => {});
        }
        return;
      }
      // Une seule création à la fois par utilisateur (évite les profils en double).
      if (!pendingCreate.has(user.id)) {
        pendingCreate.set(
          user.id,
          base44.entities.MemberProfile
            .create({ ...publicInfo, last_seen_at: new Date().toISOString() })
            .catch(() => null)
            .finally(() => setTimeout(() => pendingCreate.delete(user.id), 5000))
        );
      }
      const created = await pendingCreate.get(user.id);
      profileId = created?.id || null;
    };

    const beat = () => {
      if (profileId) {
        base44.entities.MemberProfile
          .update(profileId, { last_seen_at: new Date().toISOString() })
          .then((r) => { if (r?.last_seen_at) noterHeureServeur(r.last_seen_at); })
          .catch(() => {});
      }
    };

    (async () => {
      await ensure();
      if (stopped) return;
      beat();
      // 1.3.35 : « en ligne » envoyé seulement quand l'appli est à l'écran (avant : aussi en arrière-plan,
      // retransmis à tous les membres connectés). Au retour : signal immédiat.
      interval = setInterval(() => { if (document.visibilityState !== "hidden") beat(); }, 30000);
      surVisibilite = () => { if (document.visibilityState !== "hidden") beat(); };
      document.addEventListener("visibilitychange", surVisibilite);
      const onUnload = () => beat();
      window.addEventListener("beforeunload", onUnload);
      window.__chayUnload = onUnload;
    })();

    return () => {
      stopped = true;
      if (interval) clearInterval(interval);
      if (surVisibilite) document.removeEventListener("visibilitychange", surVisibilite);
      if (window.__chayUnload) {
        window.removeEventListener("beforeunload", window.__chayUnload);
        delete window.__chayUnload;
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }, [user?.id, enabled, user?.profile_photo_url, user?.cover_photo_url, user?.profile_bio, user?.full_name, user?.first_name, user?.last_name]);
}

// Un seul profil par utilisateur (le plus ancien) : évite d'afficher un membre en double.
export function dedupeProfiles(list) {
  const byUser = new Map();
  list.forEach((p) => {
    const key = p.created_by_id || p.id;
    const kept = byUser.get(key);
    if (!kept || String(p.created_date) < String(kept.created_date)) byUser.set(key, p);
  });
  return list.filter((p) => byUser.get(p.created_by_id || p.id) === p);
}

// Loads all member profiles and live-updates them via realtime subscription.
export function useProfiles() {
  const [profiles, setProfiles] = useState([]);

  useEffect(() => {
    const load = async () => {
      const all = await base44.entities.MemberProfile
        .list("-last_seen_at", 1000) // 1.4.35 : 1000 (avant 200 : au-delà, un membre restait « hors ligne »)
        .catch(() => []);
      setProfiles(Array.isArray(all) ? all : []);
    };
    load();
    const unsub = base44.entities.MemberProfile.subscribe((event) => {
      setProfiles((prev) => {
        const map = new Map(prev.map((p) => [p.id, p]));
        if (event.type === "delete") map.delete(event.data.id);
        else map.set(event.data.id, event.data);
        return Array.from(map.values());
      });
    });
    return unsub;
  }, []);

  return dedupeProfiles(profiles);
}

export function relTime(d) {
  const date = parseTimestamp(d);
  if (!date) return "";
  const diff = Date.now() - date.getTime();
  if (diff < 60000) return "à l'instant";
  if (diff < 3600000) return `${Math.floor(diff / 60000)} min`;
  if (diff < 86400000) return formatTimestamp(date, { date: false });
  return formatTimestamp(date, { time: false });
}