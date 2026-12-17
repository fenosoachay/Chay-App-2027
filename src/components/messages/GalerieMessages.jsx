import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Loader2, Send, X } from "lucide-react";
import { useBackHandler } from "@/hooks/useBackHandler";
import { listerMedias, preparerEnvoi } from "@/lib/galerieMessages";

// 1.4.30 — Grille des photos et vidéos du téléphone, dans les messages (aux couleurs de Chay).
// Sélection multiple, durée sur les vidéos, bascule HD, bouton « Envoyer (n) ». Si la galerie native n'est pas
// disponible ou que l'autorisation est refusée, on bascule sur le sélecteur de fichiers du système (onReplier).
const PAGE = 60;

function dureeTexte(ms) {
  const s = Math.round((Number(ms) || 0) / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export default function GalerieMessages({ onFermer, onEnvoyer, onReplier }) {
  const [medias, setMedias] = useState([]);
  const [choisis, setChoisis] = useState([]); // uris, dans l'ordre de sélection
  const [hd, setHd] = useState(false);
  const [chargement, setChargement] = useState(true);
  const [refuse, setRefuse] = useState(false);
  const [fin, setFin] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const enCours = useRef(false);
  useBackHandler(true, onFermer);

  const charger = useCallback(async (decalage) => {
    if (enCours.current) return;
    enCours.current = true;
    if (decalage === 0) setChargement(true);
    try {
      const r = await listerMedias({ limite: PAGE, decalage });
      if (!r.disponible) { onReplier?.(); return; }
      if (r.refuse) { setRefuse(true); return; }
      setRefuse(false);
      if (r.medias.length < PAGE) setFin(true);
      setMedias((prev) => (decalage === 0 ? r.medias : [...prev, ...r.medias]));
    } catch {
      onReplier?.();
    } finally {
      setChargement(false);
      enCours.current = false;
    }
  }, [onReplier]);

  useEffect(() => { charger(0); }, [charger]);

  const basculer = (uri) =>
    setChoisis((l) => (l.includes(uri) ? l.filter((x) => x !== uri) : [...l, uri]));

  const surDefilement = (e) => {
    const el = e.currentTarget;
    if (!fin && !chargement && el.scrollTop + el.clientHeight >= el.scrollHeight - 300) charger(medias.length);
  };

  const envoyer = async () => {
    if (!choisis.length || envoi) return;
    setEnvoi(true);
    try {
      const fichiers = await preparerEnvoi(choisis, hd);
      if (fichiers.length) onEnvoyer(fichiers);
      onFermer();
    } catch {
      setEnvoi(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50" onClick={onFermer}>
      <div
        role="dialog"
        aria-label="Galerie"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[80dvh] w-full max-w-md flex-col rounded-t-[1.75rem] bg-card pb-[max(0.75rem,var(--sa-bottom))] shadow-2xl"
      >
        <div className="flex items-center gap-2 px-4 pb-2 pt-3">
          <button type="button" className="flex items-center gap-1 text-sm font-bold" onClick={() => {}}>
            Toutes les photos <ChevronDown className="h-4 w-4 text-foreground/50" />
          </button>
          <button
            type="button"
            onClick={() => setHd((v) => !v)}
            aria-pressed={hd}
            className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${hd ? "border-primary/50 bg-primary/10 text-primary" : "border-border text-foreground/60"}`}
          >
            <b>HD</b> {hd ? "Activé" : "Désactivé"}
          </button>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>

        {refuse ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-foreground/70">Pour afficher vos photos ici, autorisez l'accès aux photos et vidéos dans les réglages du téléphone.</p>
            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={() => { setRefuse(false); charger(0); }} className="rounded-full bg-primary py-2.5 text-sm font-bold text-primary-foreground">Réessayer</button>
              <button type="button" onClick={() => onReplier?.()} className="rounded-full py-2.5 text-sm font-semibold text-foreground/70 hover:bg-muted">Choisir autrement</button>
            </div>
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto px-2" onScroll={surDefilement}>
            {chargement && !medias.length ? (
              <div className="grid place-items-center py-16 text-foreground/50"><Loader2 className="h-6 w-6 animate-spin" /></div>
            ) : (
              <div className="grid grid-cols-3 gap-1 pb-2">
                {medias.map((m) => {
                  const rang = choisis.indexOf(m.uri);
                  const pris = rang !== -1;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => basculer(m.uri)}
                      aria-pressed={pris}
                      className="relative aspect-square overflow-hidden rounded-[8px] bg-muted"
                    >
                      {m.apercu
                        ? <img src={m.apercu} alt="" loading="lazy" className="h-full w-full object-cover" />
                        : <span className="block h-full w-full bg-muted" />}
                      {m.type === "video" && m.duree > 0 && (
                        <span className="absolute bottom-1 right-1 rounded bg-black/55 px-1 text-[10px] font-semibold text-white">{dureeTexte(m.duree)}</span>
                      )}
                      <span className={`absolute right-1 top-1 grid h-[18px] w-[18px] place-items-center rounded-full ${pris ? "bg-primary text-primary-foreground" : "border-[1.5px] border-white/90 bg-black/15"}`}>
                        {pris ? <span className="text-[11px] font-bold">{rang + 1}</span> : null}
                      </span>
                      {pris && <span className="pointer-events-none absolute inset-0 rounded-[8px] ring-2 ring-primary" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {!refuse && (
          <div className="px-4 pt-2">
            <button
              type="button"
              disabled={!choisis.length || envoi}
              onClick={envoyer}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3 text-sm font-bold text-primary-foreground transition active:scale-[0.99] disabled:opacity-40"
            >
              {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {envoi ? "Préparation…" : `Envoyer${choisis.length ? ` (${choisis.length})` : ""}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
