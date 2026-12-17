import React, { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, FileText, Images, MapPin, Music, Paperclip, Video } from "lucide-react";

// Bouton « + » de la barre d'envoi (1.3.35) : photos et vidéos, documents (PDF, Word, Excel…), audio,
// n'importe quel fichier (500 Mo au plus). Les options apparaissent en éventail, l'une après l'autre.

const DOCUMENTS = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.csv,.epub,application/pdf";
export const OPTIONS_PLUS = [
  { id: "medias", label: "Photos et vidéos", icone: Images, accept: "image/*,video/*", teinte: "from-fuchsia-500 to-violet-600" },
  { id: "documents", label: "Document", sousTitre: "PDF, Word, Excel…", icone: FileText, accept: DOCUMENTS, teinte: "from-sky-500 to-blue-600" },
  { id: "audio", label: "Audio", icone: Music, accept: "audio/*", teinte: "from-amber-400 to-orange-500" },
  { id: "fichiers", label: "Tous les fichiers", sousTitre: "jusqu'à 500 Mo", icone: Paperclip, accept: "", teinte: "from-emerald-500 to-teal-600" },
];

/** Entrée supplémentaire du menu (position, vidéo filmée, sondage). */
function Entree({ i, teinte, Icone, label, sousTitre, onClick }) {
  return (
    <motion.button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-muted"
      initial={{ opacity: 0, x: -14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.03 + i * 0.045, type: "spring", stiffness: 500, damping: 32 }}
    >
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br ${teinte} text-white shadow-md`}>
        <Icone className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{label}</span>
        {sousTitre && <span className="block text-xs text-foreground/50">{sousTitre}</span>}
      </span>
    </motion.button>
  );
}

// 1.4.25 (lot D) : « Filmer une vidéo » (caméra du téléphone, envoyée comme une vidéo) et « Sondage » (groupes).
export default function MenuPlus({ ouvert, onFermer, onFichiers, onGalerie, onPosition, onSondage }) {
  const entrees = useRef({});
  const filmer = useRef(null);
  const boite = useRef(null);
  useEffect(() => {
    if (!ouvert) return undefined;
    // Le bouton « + » lui-même referme le menu par son clic : on l'ignore ici (sinon il se rouvrirait aussitôt).
    const dehors = (e) => {
      if (e.target.closest?.("[data-bouton-plus]")) return;
      if (boite.current && !boite.current.contains(e.target)) onFermer();
    };
    const t = setTimeout(() => document.addEventListener("pointerdown", dehors), 0);
    return () => { clearTimeout(t); document.removeEventListener("pointerdown", dehors); };
  }, [ouvert, onFermer]);
  return (
    <>
      {OPTIONS_PLUS.map((o) => (
        <input
          key={o.id}
          ref={(n) => { entrees.current[o.id] = n; }}
          type="file"
          multiple
          accept={o.accept || undefined}
          className="hidden"
          onChange={(e) => {
            const liste = Array.from(e.target.files || []);
            e.target.value = "";
            if (liste.length) onFichiers(liste, o.id);
          }}
        />
      ))}
      <input
        ref={filmer}
        type="file"
        accept="video/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          const liste = Array.from(e.target.files || []);
          e.target.value = "";
          if (liste.length) onFichiers(liste, "medias");
        }}
      />
      <AnimatePresence>
        {ouvert && (
          <motion.div
            ref={boite}
            className="absolute bottom-full left-2 z-20 mb-2 w-60 overflow-hidden rounded-3xl border border-border bg-card/95 p-2 shadow-2xl backdrop-blur-md"
            initial={{ opacity: 0, scale: 0.7, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 10, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 460, damping: 30 }}
            style={{ transformOrigin: "12% 100%" }}
            role="menu"
            aria-label="Joindre"
          >
            {OPTIONS_PLUS.map((o, i) => {
              const Icone = o.icone;
              return (
                <motion.button
                  key={o.id}
                  type="button"
                  role="menuitem"
                  onClick={() => { onFermer(); if (o.id === "medias" && onGalerie) onGalerie(); else entrees.current[o.id]?.click(); }}
                  className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-left hover:bg-muted"
                  initial={{ opacity: 0, x: -14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.03 + i * 0.045, type: "spring", stiffness: 500, damping: 32 }}
                >
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br ${o.teinte} text-white shadow-md`}>
                    <Icone className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{o.label}</span>
                    {o.sousTitre && <span className="block text-xs text-foreground/50">{o.sousTitre}</span>}
                  </span>
                </motion.button>
              );
            })}
            <Entree i={OPTIONS_PLUS.length} teinte="from-red-500 to-rose-600" Icone={Video} label="Filmer une vidéo" sousTitre="Avec la caméra" onClick={() => { onFermer(); filmer.current?.click(); }} />
            {/* 1.4.22 (lot 4) : partager sa position (seulement si l'utilisateur l'autorise) */}
            {onPosition && (
              <Entree i={OPTIONS_PLUS.length + 1} teinte="from-rose-500 to-pink-600" Icone={MapPin} label="Ma position" sousTitre="Envoyer où je suis maintenant" onClick={() => { onFermer(); onPosition(); }} />
            )}
            {onSondage && (
              <Entree i={OPTIONS_PLUS.length + 2} teinte="from-indigo-500 to-blue-600" Icone={BarChart3} label="Sondage" sousTitre="Poser une question au groupe" onClick={() => { onFermer(); onSondage(); }} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
