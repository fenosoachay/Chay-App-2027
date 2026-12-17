import React, { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Send, X } from "lucide-react";
import { useBackHandler } from "@/hooks/useBackHandler";
import { listerMedias, preparerEnvoi } from "@/lib/galerieMessages";

// 1.4.30 — Grille des photos et vidéos du téléphone, dans les messages (aux couleurs de Chay, façon Messenger).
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

  // 1.4.31 : façon Messenger — panneau sous la barre de saisie (à la place du clavier), pas en plein écran.
  return (
    <div role="region" aria-label="Galerie" className="-mx-3 mt-2 flex h-[42dvh] flex-col border-t border-border bg-background">
      <div className="flex items-center gap-2 px-3 py-2">
        <span className="text-sm font-bold">Récents</span>
        <button
          type="button"
          onClick={() => setHd((v) => !v)}
          aria-pressed={hd}
          className={`ml-auto rounded-full border px-2.5 py-0.5 text-xs font-bold ${hd ? "border-primary/50 bg-primary/10 text-primary" : "border-border text-foreground/55"}`}
        >
          HD
        </button>
        <button type="button" onClick={onFermer} aria-label="Fermer la galerie" className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted"><X className="h-5 w-5" /></button>
      </div>

      {refuse ? (
        <div className="px-6 py-6 text-center">
          <p className="text-sm text-foreground/70">Pour afficher vos photos ici, autorisez l'accès aux photos et vidéos dans les réglages du téléphone.</p>
          <div className="mt-4 flex flex-col gap-2">
            <button type="button" onClick={() => { setRefuse(false); charger(0); }} className="rounded-full bg-primary py-2.5 text-sm font-bold text-primary-foreground">Réessayer</button>
            <button type="button" onClick={() => onReplier?.()} className="rounded-full py-2.5 text-sm font-semibold text-foreground/70 hover:bg-muted">Choisir autrement</button>
          </div>
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto" onScroll={surDefilement}>
          {chargement && !medias.length ? (
            <div className="grid place-items-center py-12 text-foreground/50"><Loader2 className="h-6 w-6 animate-spin" /></div>
          ) : (
            <div className="grid grid-cols-3 gap-[3px]">
              {medias.map((m) => {
                const rang = choisis.indexOf(m.uri);
                const pris = rang !== -1;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => basculer(m.uri)}
                    aria-pressed={pris}
                    aria-label={m.type === "video" ? "Vidéo" : "Photo"}
                    className="relative aspect-square overflow-hidden bg-muted"
                  >
                    {m.apercu
                      ? <img src={m.apercu} alt="" loading="lazy" className={`h-full w-full object-cover transition ${pris ? "scale-95" : ""}`} />
                      : <span className="block h-full w-full bg-muted" />}
                    {m.type === "video" && m.duree > 0 && (
                      <span className="absolute bottom-1 left-1.5 text-[11px] font-semibold text-white [text-shadow:0_1px_2px_rgba(0,0,0,.8)]">{dureeTexte(m.duree)}</span>
                    )}
                    <span className={`absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full ${pris ? "bg-primary text-primary-foreground" : "border-2 border-white/90 bg-black/20"}`}>
                      {pris ? <span className="text-[11px] font-bold">{rang + 1}</span> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {!refuse && choisis.length > 0 && (
        <div className="px-3 pt-2">
          <button
            type="button"
            disabled={envoi}
            onClick={envoyer}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-primary py-2.5 text-sm font-bold text-primary-foreground transition active:scale-[0.99] disabled:opacity-50"
          >
            {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {envoi ? "Préparation…" : `Envoyer (${choisis.length})`}
          </button>
        </div>
      )}
    </div>
  );
}
