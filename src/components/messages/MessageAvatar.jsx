import React from "react";
import Avatar from "@/components/messages/Avatar";

// Petit avatar affiché à côté d'un message reçu : photo de profil si elle existe,
// sinon l'initiale du prénom. `visible=false` garde la place (messages groupés).
export default function MessageAvatar({ profile, fallbackName, visible = true, size = 32, onClick }) {
  if (!visible) return <div className="shrink-0" style={{ width: size }} />;
  const name = profile?.display_name || fallbackName || "Membre";
  const avatar = <Avatar name={name} src={profile?.avatar_url} size={size} />;
  // 1.4.30 : toucher la photo d'un membre ouvre son profil (avant : rien / la photo en grand).
  if (!onClick) return avatar;
  return (
    <button type="button" onClick={onClick} aria-label={`Voir le profil de ${name}`} className="shrink-0 rounded-full transition active:scale-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
      {avatar}
    </button>
  );
}