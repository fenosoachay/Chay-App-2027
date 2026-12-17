import React from "react";
import { useInRouterContext, useNavigate } from "react-router-dom";
import { Image } from "@/components/ui/image";

// 1.4.31 : `userId` -> toucher la photo ouvre le profil de la personne (partout dans l'app).
function Contenu({ name, src, size, online }) {
  const initial = (name || "?")[0]?.toUpperCase();
  return (
    <>
      {src ? (
        <Image
          src={src}
          fittingType="fill"
          className="rounded-full overflow-hidden w-full h-full"
        />
      ) : (
        <div
          className="rounded-full w-full h-full brand-gradient grid place-items-center text-white font-bold"
          style={{ fontSize: size * 0.4 }}
        >
          {initial}
        </div>
      )}
      {online && (
        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-green-500 border-2 border-background" />
      )}
    </>
  );
}

function AvatarLien({ userId, name, ...props }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigate(`/profile/${userId}`); }}
      onPointerDown={(e) => e.stopPropagation()}
      className="relative shrink-0 rounded-full"
      style={{ width: props.size, height: props.size }}
      aria-label={`Voir le profil de ${name || "ce membre"}`}
      data-photo-profil
    >
      <Contenu name={name} {...props} />
    </button>
  );
}

export default function Avatar({ name, src, size = 44, online, userId }) {
  const routeur = useInRouterContext();
  if (userId && routeur) return <AvatarLien userId={userId} name={name} src={src} size={size} online={online} />;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} data-photo-profil>
      <Contenu name={name} src={src} size={size} online={online} />
    </div>
  );
}