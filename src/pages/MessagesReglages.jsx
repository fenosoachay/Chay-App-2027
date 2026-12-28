// 1.4.33 — Messages › Réglages : les réglages utiles à la messagerie, au même endroit (notifications des messages,
// son, aperçu, statut en ligne, photo de profil). Mêmes préférences que les Paramètres de l'appli (compte).
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, ImageIcon, Maximize2, Settings } from "lucide-react";
import { audioNatif, ouvrirReglageSuperposition, superpositionAutorisee } from "@/lib/appelAudio";
import { App as CapacitorApp } from "@capacitor/app";
import { useAuth } from "@/lib/AuthContext";
import { usePreferences } from "@/lib/PreferencesContext";
import PrefSwitch from "@/components/settings/PrefSwitch";
import Avatar from "@/components/messages/Avatar";

function Bloc({ titre, children }) {
  return (
    <section className="mb-5 rounded-3xl border border-border bg-card p-4">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-foreground/50">{titre}</h2>
      <div className="space-y-1">{children}</div>
    </section>
  );
}

export default function MessagesReglages() {
  const { user } = useAuth();
  const { prefs, setPref } = usePreferences();
  // 1.4.33 : appels en plein écran même téléphone déverrouillé (« Afficher par-dessus les autres applis »).
  const [superposition, setSuperposition] = useState(true);
  useEffect(() => {
    if (!audioNatif()) return undefined;
    const lire = () => superpositionAutorisee().then(setSuperposition);
    lire();
    let h = null;
    CapacitorApp.addListener("resume", lire).then((x) => { h = x; }).catch(() => {});
    return () => h?.remove?.();
  }, []);
  return (
    <div className="mx-auto max-w-3xl px-4 py-4 md:px-6 md:py-8">
      <h1 className="mb-4 font-display text-3xl font-extrabold brand-gradient-text">Réglages</h1>

      <Bloc titre="Mon profil">
        <Link to="/settings?section=account" className="flex items-center gap-3 rounded-2xl px-1 py-2 hover:bg-muted/60">
          <Avatar name={user?.full_name || user?.display_name} src={user?.profile_photo_url} size={52} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold">{user?.full_name || user?.display_name || "Mon compte"}</div>
            <div className="flex items-center gap-1 text-xs text-foreground/60"><ImageIcon className="h-3.5 w-3.5" /> Changer ma photo de profil</div>
          </div>
          <ChevronRight className="h-4 w-4 text-foreground/40" />
        </Link>
      </Bloc>

      <Bloc titre="Notifications">
        <PrefSwitch label="Nouveaux messages" checked={prefs.notif_messages} onChange={(v) => setPref("notif_messages", v)} />
        <PrefSwitch label="Mentions et réponses" checked={prefs.notif_mentions} onChange={(v) => setPref("notif_mentions", v)} />
        <PrefSwitch label="Son" checked={prefs.notif_sound} onChange={(v) => setPref("notif_sound", v)} />
        <PrefSwitch label="Aperçu sur écran verrouillé" description="Montrer le début du message sur l'écran verrouillé." checked={prefs.notif_lock_preview} onChange={(v) => setPref("notif_lock_preview", v)} />
      </Bloc>

      {audioNatif() && (
        <Bloc titre="Appels">
          <button type="button" onClick={ouvrirReglageSuperposition} className="flex w-full items-center gap-3 rounded-2xl px-1 py-2 text-left hover:bg-muted/60">
            <Maximize2 className="h-5 w-5 text-foreground/60" />
            <div className="min-w-0 flex-1">
              <div className="font-bold">Appels en plein écran</div>
              <div className="text-xs text-foreground/60">
                {superposition ? "Activé : les appels s'affichent en grand, même quand vous utilisez le téléphone." : "Touchez pour autoriser « Afficher par-dessus les autres applis »."}
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-foreground/40" />
          </button>
        </Bloc>
      )}

      <Bloc titre="Confidentialité">
        <PrefSwitch
          label="Afficher mon statut en ligne"
          description="Si désactivé, vous êtes invisible et ne voyez pas le statut des autres."
          checked={prefs.presence_visible !== false}
          onChange={(v) => setPref("presence_visible", v)}
        />
      </Bloc>

      <Link to="/settings" className="flex items-center gap-3 rounded-3xl border border-border bg-card p-4 hover:bg-muted/60">
        <Settings className="h-5 w-5 text-foreground/60" />
        <span className="flex-1 font-bold">Tous les paramètres de l'appli</span>
        <ChevronRight className="h-4 w-4 text-foreground/40" />
      </Link>
    </div>
  );
}
