import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, Wand2, Timer, Save } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { depuisMinutes, enMinutes, lireSynchro, proposerTemps } from "@/lib/karaoke";
import { lignesParole } from "@/lib/texteHtml";

// 1.4.15 : Admin › Multimédia › Karaoké. Pour chaque parole liée à un chant : le temps (minutes:secondes) où
// commence chaque ligne. « Proposer » répartit les lignes sur la durée du chant, puis on corrige ligne par ligne
// en écoutant (▶ depuis une ligne, « Maintenant » prend le moment de l'écoute). Enregistré dans Paroles.synchro.
export default function AdminKaraoke() {
  const { toast } = useToast();
  const [paroles, setParoles] = useState(null);
  const [choisie, setChoisie] = useState(null);
  const [piste, setPiste] = useState(null);
  const [duree, setDuree] = useState(0);
  const [champs, setChamps] = useState([]);
  const [joue, setJoue] = useState(false);
  const [maintenant, setMaintenant] = useState(0);
  const [enregistre, setEnregistre] = useState(false);
  const audio = useRef(null);

  useEffect(() => {
    base44.entities.Paroles.list("title", 500)
      .then((l) => setParoles((l || []).filter((p) => p.musique_id && p.body)))
      .catch(() => setParoles([]));
  }, []);

  const lignes = useMemo(() => lignesParole(choisie?.body), [choisie]);

  const choisir = async (id) => {
    const p = paroles.find((x) => x.id === id) || null;
    audio.current?.pause();
    setChoisie(p);
    setPiste(null);
    setDuree(0);
    setChamps(lireSynchro(p?.synchro).map(enMinutes));
    if (!p) return;
    try {
      const rows = await base44.entities.MusicTrack.filter({ id: p.musique_id }, "-created_date", 1);
      setPiste(rows?.[0] || null);
      if (rows?.[0]?.duration_seconds) setDuree(Number(rows[0].duration_seconds));
    } catch { setPiste(null); }
  };

  const proposer = () => {
    if (!duree) { toast({ title: "Durée du chant inconnue", description: "Lancez l'écoute une seconde, puis réessayez." }); return; }
    setChamps(proposerTemps(lignes, duree).map(enMinutes));
  };
  const ecouter = (sec) => {
    const a = audio.current;
    if (!a) return;
    if (sec !== undefined) a.currentTime = sec;
    if (a.paused || sec !== undefined) a.play().catch(() => {}); else a.pause();
  };
  const changer = (i, v) => setChamps((c) => { const n = [...c]; n[i] = v; return n; });

  const secondes = champs.slice(0, lignes.length).map(depuisMinutes);
  const premiereErreur = secondes.findIndex((s, i) => s === null || (i > 0 && secondes[i - 1] !== null && s < secondes[i - 1]));
  const complet = secondes.length === lignes.length && premiereErreur === -1;

  const enregistrer = async () => {
    if (!complet) return;
    setEnregistre(true);
    try {
      const synchro = JSON.stringify(secondes);
      await base44.entities.Paroles.update(choisie.id, { synchro });
      setParoles((l) => l.map((x) => (x.id === choisie.id ? { ...x, synchro } : x)));
      toast({ title: "Karaoké enregistré", description: choisie.title });
    } catch {
      toast({ title: "Échec de l'enregistrement", variant: "destructive" });
    } finally {
      setEnregistre(false);
    }
  };

  if (paroles === null) return <p className="text-sm text-foreground/60">Chargement…</p>;
  if (!paroles.length) return <p className="text-sm text-foreground/60">Aucune parole liée à un chant. Liez d'abord une musique dans Admin › Parole.</p>;

  return (
    <div className="space-y-4">
      <select value={choisie?.id || ""} onChange={(e) => choisir(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm font-semibold">
        <option value="">Choisir une parole…</option>
        {paroles.map((p) => <option key={p.id} value={p.id}>{p.title}{lireSynchro(p.synchro).length ? " ✓" : ""}</option>)}
      </select>

      {choisie && (
        <>
          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-background/95 p-3 backdrop-blur">
            <button type="button" onClick={() => ecouter()} disabled={!piste?.audio_url} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-bold text-primary-foreground disabled:opacity-40">
              {joue ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} {enMinutes(maintenant)}{duree ? ` / ${enMinutes(Math.round(duree))}` : ""}
            </button>
            <button type="button" onClick={proposer} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm font-bold">
              <Wand2 className="h-4 w-4" /> Proposer les temps
            </button>
            <button type="button" onClick={enregistrer} disabled={!complet || enregistre} className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#f5b93a] px-3 py-1.5 text-sm font-bold text-[#1a1206] disabled:opacity-40">
              <Save className="h-4 w-4" /> Enregistrer
            </button>
            {piste?.audio_url && (
              <audio
                ref={audio}
                src={piste.audio_url}
                preload="metadata"
                onLoadedMetadata={(e) => { if (!duree && e.currentTarget.duration) setDuree(e.currentTarget.duration); }}
                onTimeUpdate={(e) => setMaintenant(Math.round(e.currentTarget.currentTime * 10) / 10)}
                onPlay={() => setJoue(true)}
                onPause={() => setJoue(false)}
                className="hidden"
              />
            )}
          </div>
          <p className="text-xs text-foreground/60">
            Temps en minutes:secondes (ex. 1:05). « Proposer » répartit les lignes sur la durée du chant ; corrigez ensuite en écoutant.
            {premiereErreur >= 0 && champs.length ? ` Ligne ${premiereErreur + 1} : temps manquant ou avant la ligne précédente.` : ""}
          </p>
          <ol className="space-y-1.5">
            {lignes.map((l, i) => {
              const s = depuisMinutes(champs[i]);
              const enCours = s !== null && maintenant >= s && (secondes[i + 1] == null || maintenant < secondes[i + 1]);
              return (
                <li key={i} className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 ${enCours ? "border-primary bg-primary/10" : "border-border"} ${i === premiereErreur ? "border-destructive" : ""}`}>
                  <input
                    value={champs[i] ?? ""}
                    onChange={(e) => changer(i, e.target.value)}
                    inputMode="decimal"
                    placeholder="0:00"
                    aria-label={`Début de la ligne ${i + 1}`}
                    className="w-20 shrink-0 rounded-lg border border-border bg-background px-2 py-1 text-center font-mono text-sm"
                  />
                  <button type="button" onClick={() => changer(i, enMinutes(maintenant))} title="Prendre le moment de l'écoute" aria-label="Maintenant" className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted"><Timer className="h-4 w-4" /></button>
                  <button type="button" onClick={() => s !== null && ecouter(s)} disabled={s === null || !piste?.audio_url} title="Écouter depuis cette ligne" aria-label="Écouter depuis cette ligne" className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted disabled:opacity-30"><Play className="h-4 w-4" /></button>
                  <span className="min-w-0 flex-1 text-sm">{l}</span>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
