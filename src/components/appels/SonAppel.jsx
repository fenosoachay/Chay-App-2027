import React, { useEffect, useState } from "react";
import { Room } from "livekit-client";
import { Bluetooth, Check, Ear, Headphones, Mic, Speaker, Volume1, Volume2, X } from "lucide-react";
import { audioNatif, choisirSortieAppel, ecouterAppelNatif, sortiesAppel, volumeAppel } from "@/lib/appelAudio";

// 1.4.29 : panneau « Son » de l'écran d'appel, pour téléphone, tablette et ordinateur.
//  - Volume de l'appel : app Android -> volume d'appel ET média (sur certaines tablettes la voix passe par le
//    volume média : avant, il fallait aller dans les paramètres) ; navigateur -> volume des voix (0 à 100 %).
//  - Sortie du son : haut-parleur, téléphone à l'oreille, casque, Bluetooth (app) ; haut-parleurs / casques de
//    l'ordinateur (navigateur qui le permet : Chrome, Edge, Firefox récents).
//  - Micro (ordinateur, tablette) : choix du micro quand il y en a plusieurs.
const ICONES = { hautparleur: Speaker, ecouteur: Ear, casque: Headphones, bluetooth: Bluetooth };

/** Volume des voix dans le navigateur (lecteurs de useVoixDistantes, boîte [data-chay-voix]). */
export function volumeVoixWeb(v) {
  const boite = document.querySelector("[data-chay-voix]");
  if (!boite) return;
  if (typeof v === "number") boite.dataset.volume = String(Math.max(0, Math.min(1, v)));
  const niveau = Number(boite.dataset.volume ?? 1);
  boite.querySelectorAll("audio").forEach((el) => { el.volume = Number.isFinite(niveau) ? niveau : 1; });
}

const choixSortieWeb = () => typeof HTMLMediaElement !== "undefined" && "setSinkId" in HTMLMediaElement.prototype;

export default function SonAppel({ room, onFermer, onSortie }) {
  const natif = audioNatif();
  const [volume, setVolume] = useState(() => {
    const v = Number(document.querySelector("[data-chay-voix]")?.dataset.volume ?? 1);
    return Number.isFinite(v) ? v : 1;
  });
  const [sorties, setSorties] = useState([]);
  const [sortie, setSortie] = useState(null);
  const [micros, setMicros] = useState([]);
  const [micro, setMicro] = useState(null);

  useEffect(() => {
    let vivant = true;
    if (natif) {
      volumeAppel().then((n) => { if (vivant && n != null) setVolume(n); });
      sortiesAppel().then((r) => { if (!vivant) return; setSorties(r.sorties); setSortie(r.actuelle); });
    } else {
      if (choixSortieWeb()) {
        Room.getLocalDevices("audiooutput", false).then((l) => {
          if (!vivant) return;
          setSorties(l.filter((d) => d.deviceId).map((d) => ({ type: d.deviceId, nom: d.label || "Sortie audio" })));
          setSortie(room.getActiveDevice("audiooutput") || "default");
        }).catch(() => {});
      }
      Room.getLocalDevices("audioinput", false).then((l) => {
        if (!vivant) return;
        setMicros(l.filter((d) => d.deviceId).map((d) => ({ id: d.deviceId, nom: d.label || "Micro" })));
        setMicro(room.getActiveDevice("audioinput") || "default");
      }).catch(() => {});
    }
    const arret = ecouterAppelNatif("volume", (d) => { if (typeof d?.niveau === "number") setVolume(d.niveau); });
    return () => { vivant = false; arret(); };
  }, [natif, room]);

  const changerVolume = (v) => {
    setVolume(v);
    if (natif) volumeAppel(v);
    else volumeVoixWeb(v);
  };

  const choisirSortie = async (type) => {
    setSortie(type);
    if (natif) {
      await choisirSortieAppel(type);
      onSortie?.(type);
    } else {
      try { await room.switchActiveDevice("audiooutput", type); } catch { /* sortie indisponible */ }
    }
  };

  const choisirMicro = async (id) => {
    setMicro(id);
    try { await room.switchActiveDevice("audioinput", id); } catch { /* micro indisponible */ }
  };

  const pourcent = Math.round(volume * 100);
  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/50" onClick={onFermer}>
      <div
        role="dialog"
        aria-label="Son de l'appel"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-[1.75rem] bg-[#1d1b24] px-5 pt-4 pb-[max(1.25rem,var(--sa-bottom))] text-white shadow-2xl"
      >
        <div className="mb-4 flex items-center">
          <p className="flex-1 font-display text-lg font-extrabold">Son de l'appel</p>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>

        <label className="block text-xs font-bold uppercase tracking-wide text-white/55" htmlFor="chay-volume-appel">Volume</label>
        <div className="mt-2 flex items-center gap-3">
          <Volume1 className="h-5 w-5 shrink-0 text-white/70" aria-hidden="true" />
          <input
            id="chay-volume-appel"
            type="range"
            min="0"
            max="100"
            step="1"
            value={pourcent}
            onChange={(e) => changerVolume(Number(e.target.value) / 100)}
            className="h-2 flex-1 cursor-pointer accent-[#22c55e]"
            aria-valuetext={`${pourcent} %`}
          />
          <Volume2 className="h-5 w-5 shrink-0 text-white/70" aria-hidden="true" />
          <span className="w-10 text-right text-sm font-bold tabular-nums">{pourcent}%</span>
        </div>
        {!natif && <p className="mt-1.5 text-xs text-white/50">Pour plus fort, montez aussi le volume de l'ordinateur ou de la tablette.</p>}

        {sorties.length > 0 && (
          <>
            <p className="mt-5 text-xs font-bold uppercase tracking-wide text-white/55">Sortie du son</p>
            <div className="mt-2 space-y-1">
              {sorties.map((s) => {
                const Icone = ICONES[s.type] || Speaker;
                const choisi = sortie === s.type;
                return (
                  <button key={s.type} type="button" onClick={() => choisirSortie(s.type)} aria-pressed={choisi}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition ${choisi ? "bg-white/15" : "hover:bg-white/10"}`}>
                    <Icone className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{s.nom}</span>
                    {choisi && <Check className="h-4 w-4 shrink-0 text-[#22c55e]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {micros.length > 1 && (
          <>
            <p className="mt-5 text-xs font-bold uppercase tracking-wide text-white/55">Micro</p>
            <div className="mt-2 space-y-1">
              {micros.map((m) => {
                const choisi = micro === m.id;
                return (
                  <button key={m.id} type="button" onClick={() => choisirMicro(m.id)} aria-pressed={choisi}
                    className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-sm font-semibold transition ${choisi ? "bg-white/15" : "hover:bg-white/10"}`}>
                    <Mic className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{m.nom}</span>
                    {choisi && <Check className="h-4 w-4 shrink-0 text-[#22c55e]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
