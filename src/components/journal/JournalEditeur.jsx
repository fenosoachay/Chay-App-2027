// 1.4.26 — Écrire ou modifier une publication du journal (maquette B) : texte, jusqu'à 10 photos OU une vidéo,
// « Qui peut voir ? » selon le niveau du compte. Les fichiers partent vers R2 au moment de publier.
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Globe, ImagePlus, Loader2, Lock, Star, Users, Video, X } from "lucide-react";
import { useBackHandler } from "@/hooks/useBackHandler";
import { envoyerPieceJointe } from "@/lib/upload";
import { VISIBILITES, modifierJournal, publierJournal } from "@/lib/journal";

const ICONES = { moi: Lock, tous: Globe, membre: Users, vip: Star };
const PHOTOS_MAX = 10;

export default function JournalEditeur({ choix, publication = null, onFermer, onPublie }) {
  const [texte, setTexte] = useState(publication?.texte || "");
  // Médias : déjà publiés { url, genre } ou nouveaux { file, genre, apercu }
  const [medias, setMedias] = useState(() => (publication?.medias || []).map((m) => ({ url: m.url, genre: m.genre })));
  const [visibilite, setVisibilite] = useState(publication?.visibilite || (choix.includes("membre") ? "membre" : "tous"));
  const [envoi, setEnvoi] = useState(null); // null | { progres }
  const [erreur, setErreur] = useState("");
  const photos = useRef(null);
  const videoRef = useRef(null);
  useBackHandler(true, () => { if (!envoi) onFermer(); });

  // Aperçus locaux (photos et vidéo choisies) libérés à la fermeture.
  const urlsLocales = useRef([]);
  useEffect(() => () => urlsLocales.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const aVideo = medias.some((m) => m.genre === "video");
  const ajouter = (files, genre) => {
    setErreur("");
    const nouveaux = Array.from(files || []).filter((f) => f.type.startsWith(genre === "video" ? "video/" : "image/"))
      .map((file) => {
        const apercu = URL.createObjectURL(file);
        urlsLocales.current.push(apercu);
        return { file, genre, apercu };
      });
    if (!nouveaux.length) return;
    if (genre === "video") {
      if (medias.length) { setErreur("Une vidéo se publie seule : retirez d'abord les photos."); return; }
      setMedias([nouveaux[0]]);
    } else {
      if (aVideo) { setErreur("Une vidéo se publie seule : retirez-la pour ajouter des photos."); return; }
      const total = medias.length + nouveaux.length;
      if (total > PHOTOS_MAX) setErreur(`${PHOTOS_MAX} photos au plus : les suivantes ne sont pas ajoutées.`);
      setMedias((l) => [...l, ...nouveaux].slice(0, PHOTOS_MAX));
    }
  };
  const retirer = (i) => setMedias((l) => l.filter((_, j) => j !== i));

  const pret = (texte.trim() || medias.length) && !envoi;
  const publier = async () => {
    if (!pret) return;
    setErreur("");
    const aEnvoyer = medias.filter((m) => m.file);
    const total = aEnvoyer.reduce((s, m) => s + m.file.size, 0) || 1;
    let fait = 0;
    setEnvoi({ progres: 0 });
    try {
      const urls = [];
      for (const m of medias) {
        if (!m.file) { urls.push(m.url); continue; }
        const url = await envoyerPieceJointe(m.file, { onProgress: (p) => setEnvoi({ progres: Math.round(((fait + (m.file.size * p) / 100) / total) * 100) }) });
        fait += m.file.size;
        urls.push(url);
      }
      const r = publication
        ? await modifierJournal(publication.id, texte, urls, visibilite)
        : await publierJournal(texte, urls, visibilite);
      onPublie?.(r?.publication, Boolean(publication));
      onFermer();
    } catch (e) {
      setErreur(e?.message || "Publication impossible.");
      setEnvoi(null);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 sm:items-center" onClick={() => !envoi && onFermer()}>
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-card shadow-2xl sm:rounded-3xl"
        style={{ paddingBottom: "var(--sa-bottom, 0px)" }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={publication ? "Modifier la publication" : "Nouvelle publication"}
      >
        <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
          <button type="button" onClick={onFermer} disabled={Boolean(envoi)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted disabled:opacity-40" aria-label="Fermer"><X className="h-5 w-5" /></button>
          <h2 className="flex-1 text-base font-bold">{publication ? "Modifier la publication" : "Nouvelle publication"}</h2>
          <button type="button" onClick={publier} disabled={!pret} className="rounded-full brand-gradient px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            {envoi ? `${envoi.progres} %` : publication ? "Enregistrer" : "Publier"}
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <textarea
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            maxLength={5000}
            rows={5}
            autoFocus
            placeholder="Partagez une pensée, un verset, une nouvelle…"
            aria-label="Texte de la publication"
            className="w-full resize-none rounded-xl border border-border bg-background p-3 text-[0.9375rem] leading-relaxed outline-none focus:border-primary selectable"
          />

          {medias.length > 0 && (
            <div className="mt-3 grid grid-cols-3 gap-1.5">
              {medias.map((m, i) => (
                <div key={m.url || m.apercu} className="relative overflow-hidden rounded-lg bg-muted">
                  {m.genre === "video"
                    ? <video src={m.url || m.apercu} muted playsInline preload="metadata" className="aspect-square w-full object-cover" />
                    : <img src={m.url || m.apercu} alt="" className="aspect-square w-full object-cover" />}
                  <button type="button" onClick={() => retirer(i)} disabled={Boolean(envoi)} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white" aria-label="Retirer">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => photos.current?.click()} disabled={Boolean(envoi) || aVideo || medias.length >= PHOTOS_MAX} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-40">
              <ImagePlus className="h-4 w-4" /> Photos
            </button>
            <button type="button" onClick={() => videoRef.current?.click()} disabled={Boolean(envoi) || medias.length > 0} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-40">
              <Video className="h-4 w-4" /> Vidéo
            </button>
            <input ref={photos} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { ajouter(e.target.files, "image"); e.target.value = ""; }} />
            <input ref={videoRef} type="file" accept="video/*" className="hidden" onChange={(e) => { ajouter(e.target.files, "video"); e.target.value = ""; }} />
          </div>

          <div className="mt-4 text-xs font-semibold text-foreground/60">Qui peut voir ?</div>
          <div className="mt-1.5 grid gap-1.5" role="radiogroup" aria-label="Qui peut voir ?">
            {choix.map((v) => {
              const I = ICONES[v];
              const actif = visibilite === v;
              return (
                <button key={v} type="button" role="radio" aria-checked={actif} onClick={() => setVisibilite(v)}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left ${actif ? "border-primary bg-primary/10" : "border-border hover:bg-muted"}`}>
                  <I className={`h-4 w-4 shrink-0 ${actif ? "text-primary" : "text-foreground/60"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{VISIBILITES[v].label}</span>
                    <span className="block text-xs text-foreground/55">{VISIBILITES[v].aide}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {!publication && visibilite !== "moi" && (
            <p className="mt-2 text-xs text-foreground/50">Ceux qui peuvent la voir reçoivent « … a publié dans son journal ».</p>
          )}
          {erreur && <p role="alert" className="mt-3 rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600">{erreur}</p>}
          {envoi && <p className="mt-3 inline-flex items-center gap-2 text-sm text-foreground/60"><Loader2 className="h-4 w-4 animate-spin" /> Envoi… {envoi.progres} %</p>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
