import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { lireSynchro } from "@/lib/karaoke";
import { lignesParole } from "@/lib/texteHtml";
import { useTempsLisse } from "@/components/media/KaraokeParoles";

// 1.4.15 (admins) : synchronisation du karaoké au doigt. On lance le chant lié (▶), puis on touche « Ligne
// suivante » au moment où chaque ligne commence. Les temps sont enregistrés dans Paroles.synchro.
export default function SynchroKaraoke({ parole, onEnregistre }) {
  const { currentTrack, seek, isPlaying } = useAudioPlayer();
  const lignes = useMemo(() => lignesParole(parole.body), [parole.body]);
  const [temps, setTemps] = useState(() => lireSynchro(parole.synchro));
  const [etat, setEtat] = useState("");
  const actuel = currentTrack?.id === parole.musique_id;
  const t = useTempsLisse(actuel);
  const fini = temps.length >= lignes.length;

  const suivante = () => { if (!fini) setTemps((x) => [...x, Math.max(x[x.length - 1] || 0, Math.round(t * 100) / 100)]); };
  const recommencer = () => { setTemps([]); seek(0); };
  const enregistrer = async () => {
    setEtat("Enregistrement…");
    try {
      const synchro = JSON.stringify(temps);
      await base44.entities.Paroles.update(parole.id, { synchro });
      setEtat("Enregistré ✓");
      onEnregistre?.(synchro);
    } catch {
      setEtat("Échec de l'enregistrement");
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#f5b93a]/60 bg-[#fff6e0] p-3 text-sm text-[#1a1206] dark:bg-[#2a1f12] dark:text-[#FFD66E]">
      <p className="font-bold">Synchroniser le karaoké</p>
      {!actuel ? (
        <p>Lancez d'abord le chant avec ▶ (en haut), puis revenez ici.</p>
      ) : (
        <>
          <p>Touchez « Ligne suivante » au moment où chaque ligne commence. {temps.length}/{lignes.length}</p>
          <div className="max-h-40 overflow-y-auto rounded-xl bg-background/70 p-2 text-foreground">
            {lignes.map((l, i) => (
              <p key={i} className={i === temps.length ? "font-extrabold text-primary" : i < temps.length ? "text-foreground/50" : ""}>
                {temps[i] !== undefined ? `${temps[i].toFixed(1)} s · ` : ""}{l}
              </p>
            ))}
          </div>
          <button type="button" onClick={suivante} disabled={fini || !isPlaying} className="w-full rounded-full bg-primary py-3 text-base font-extrabold text-primary-foreground disabled:opacity-40">
            {fini ? "Toutes les lignes sont placées" : "Ligne suivante"}
          </button>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setTemps((x) => x.slice(0, -1))} disabled={!temps.length} className="rounded-full border border-border bg-background px-3 py-1.5 font-bold text-foreground disabled:opacity-40">Annuler la dernière</button>
            <button type="button" onClick={recommencer} className="rounded-full border border-border bg-background px-3 py-1.5 font-bold text-foreground">Recommencer</button>
            <button type="button" onClick={enregistrer} disabled={!temps.length} className="rounded-full bg-[#f5b93a] px-3 py-1.5 font-bold text-[#1a1206] disabled:opacity-40">Enregistrer</button>
          </div>
        </>
      )}
      {etat && <p className="font-bold">{etat}</p>}
    </div>
  );
}
