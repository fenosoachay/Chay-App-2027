import React from "react";
import { Music } from "lucide-react";
import { filePlaylist } from "@/lib/fileLecture";
import { requestOpenAudioPlayer } from "@/lib/playerUi";
import { texteEcoutes } from "@/lib/classementMusique";

// 1.4.1 : Multimédia › Musique : « Les musiques les plus écoutées », directement sous toutes les playlists.
// Décembre 2026 : les 12 premières, en 3 rangées de 4 ; grand titre centré dans un cadre aux couleurs de l'app ;
// noms des titres plus grands (lisibles, sur deux lignes au plus). Médailles or, argent, bronze sur les 3 premières.
// Toucher un titre : lecture du classement à partir de ce titre (lecteur habituel, écoutes comptées).

const MEDAILLES = {
  1: "bg-gradient-to-br from-[#FFE08A] to-[#E0A526] text-[#3a2600] border-0",
  2: "bg-gradient-to-br from-[#F2F2F7] to-[#A9AFBF] text-[#222] border-0",
  3: "bg-gradient-to-br from-[#F3C08F] to-[#B36B2C] text-[#2b1500] border-0",
};

function Rang({ rang }) {
  return (
    <span
      className={`absolute -left-1.5 -top-1.5 z-[2] grid h-6 min-w-[1.5rem] place-items-center rounded-full border border-white/35 bg-[#1b1830] px-1 text-[0.75rem] font-extrabold text-white ${MEDAILLES[rang] || ""}`}
    >
      {rang}
    </span>
  );
}

function Pochette({ piste, enCours }) {
  return (
    <div className={`relative aspect-square w-full overflow-hidden rounded-xl bg-muted ${enCours ? "ring-[2.5px] ring-[#FF52B4] ring-offset-2 ring-offset-background" : ""}`}>
      {piste.cover_url ? (
        <img src={piste.cover_url} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full w-full place-items-center brand-gradient"><Music className="h-1/3 w-1/3 text-white/90" /></div>
      )}
    </div>
  );
}

export const NB_CLASSEMENT = 12;

export default function ClassementMusique({ pistes: toutes, currentTrack, isPlaying, playQueue, toggle }) {
  const pistes = (toutes || []).slice(0, NB_CLASSEMENT);
  const file = filePlaylist(pistes, "music");
  const jouer = (piste) => {
    // Décembre 2026 : toucher le titre en cours rouvre toujours le lecteur (avant : rien ne se passait).
    if (currentTrack?.id === piste.track_id) { if (!isPlaying) toggle(); requestOpenAudioPlayer(); return; }
    const i = file.findIndex((f) => f.id === piste.track_id);
    if (i >= 0) playQueue(file, i);
  };
  const enCours = (p) => currentTrack?.id === p.track_id;
  if (!pistes.length) return null;
  return (
    <section className="mt-10" aria-label="Les musiques les plus écoutées">
      <div className="chay-cadre-titre mx-auto mb-6 w-fit max-w-full rounded-[1.25rem] p-[2px]">
        <h2 className="flex items-center justify-center gap-2 rounded-[calc(1.25rem-2px)] bg-background/85 px-5 py-3 text-center font-display text-xl font-extrabold leading-tight backdrop-blur md:text-2xl">
          <Music className="h-5 w-5 shrink-0 text-[#FF52B4]" aria-hidden="true" />
          <span>Les musiques les plus écoutées</span>
          <Music className="h-5 w-5 shrink-0 text-[#4A6CFE]" aria-hidden="true" />
        </h2>
      </div>
      <div className="mx-auto grid max-w-3xl grid-cols-4 gap-x-3 gap-y-5 md:gap-x-5">
        {pistes.map((p) => (
          <button key={p.track_id} type="button" onClick={() => jouer(p)} className="min-w-0 text-left" aria-label={`${p.rang}. ${p.title}, ${texteEcoutes(p.ecoutes)}`}>
            <div className="relative"><Pochette piste={p} enCours={enCours(p)} /><Rang rang={p.rang} /></div>
            <p className="mt-1.5 text-[0.8125rem] font-bold leading-tight line-clamp-2 break-words">{p.title}</p>
            <p className="mt-0.5 text-[0.75rem] text-foreground/55">{texteEcoutes(p.ecoutes)}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
