import React, { useState, useEffect, useRef } from "react";
import { Loader2, Upload, CheckCircle2, AlertCircle, RefreshCw, Ban } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { uploadToBase44, formatBytes } from "@/lib/upload";
import { creerApercu } from "@/lib/fondsEcran";
import RichTextEditor from "@/components/media/RichTextEditor";
import { ChampAccords } from "@/components/admin/EditeurAccords";
import ChampPlaylistCascade from "@/components/admin/ChampPlaylistCascade";
import ChoixPersonnes from "@/components/admin/ChoixPersonnes";
import ChampAudience from "@/components/admin/ChampAudience";
import ChoixCompte from "@/components/admin/ChoixCompte";
import ImageCrop from "@/components/media/ImageCrop";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FORMATS, ratioDe } from "@/lib/imagesDefilantes";
import { plier } from "@/lib/rechercheGlobale"; // 1.4.21 : recherche sans accents (ç, é, œ…)

// Seuil au-delà duquel un fichier est envoyé en mode morcelé (chunked) avec
// progression détaillée — même logique que src/lib/upload.js (SEUIL_UPLOAD_DIRECT).
const CHUNKED_UI_THRESHOLD = 15 * 1024 * 1024;

function PlaylistSelect({ field, value, onChange, cls }) {
  const [playlists, setPlaylists] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    base44.entities.Playlist.list({})
      .then((data) => setPlaylists(data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Chargement…
      </div>
    );
  }

  return (
    <select
      value={value || ""}
      onChange={(e) => onChange(e.target.value || null)}
      className={cls}
      required={field.required}
    >
      <option value="" disabled={field.required}>
        {field.required ? "— Choisir une playlist —" : "— Aucune playlist —"}
      </option>
      {playlists.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

/** Plusieurs photos (tableau d'URL, ex. « Histoire de l'église ») : ajout multiple, retrait, ordre conservé. */
function ImagesField({ value, onChange, onUploadingChange }) {
  const liste = Array.isArray(value) ? value : [];
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const ajouter = async (fichiers) => {
    const images = [...(fichiers || [])].filter((f) => f.type.startsWith("image/"));
    if (!images.length) return;
    setEnvoi(true);
    setErreur("");
    onUploadingChange?.(true);
    try {
      const urls = [];
      for (const f of images) urls.push(await uploadToBase44(f));
      onChange([...liste, ...urls]);
    } catch (e) {
      setErreur(`Envoi impossible : ${e?.message || e}`);
    } finally {
      setEnvoi(false);
      onUploadingChange?.(false);
    }
  };
  return (
    <div className="space-y-2">
      {liste.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {liste.map((url, i) => (
            <div key={`${url}-${i}`} className="relative aspect-square overflow-hidden rounded-xl bg-muted">
              <img src={url} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(liste.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold text-white"
                aria-label={`Retirer la photo ${i + 1}`}
              >
                Retirer
              </button>
            </div>
          ))}
        </div>
      )}
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-bold hover:bg-muted">
        {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {envoi ? "Envoi…" : "Ajouter des photos"}
        <input type="file" accept="image/*" multiple className="hidden" disabled={envoi} onChange={(e) => { ajouter(e.target.files); e.target.value = ""; }} />
      </label>
      {erreur && <p className="text-xs font-semibold text-destructive">{erreur}</p>}
    </div>
  );
}

/**
 * Image qui défile (1.3.34) : photos d'un même format (champ `formatField` du formulaire). Chaque photo choisie
 * est rognée au format avant l'envoi ; plusieurs photos se rognent l'une après l'autre.
 */
function ImagesFormatField({ value, onChange, onUploadingChange, format }) {
  const liste = Array.isArray(value) ? value : [];
  const [file, setFile] = useState([]); // photos en attente de rognage
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const ratio = ratioDe(format);
  const nomFormat = (FORMATS.find((f) => f.value === format) || FORMATS[0]).label;
  const courante = file[0] || null;
  const suivante = () => setFile((f) => f.slice(1));
  const envoyer = async (blob) => {
    setEnvoi(true);
    setErreur("");
    onUploadingChange?.(true);
    try {
      const f = blob instanceof File ? blob : new File([blob], `image-${Date.now()}.jpg`, { type: blob.type || "image/jpeg" });
      const url = await uploadToBase44(f);
      onChange([...(Array.isArray(value) ? value : []), url]);
      suivante();
    } catch (e) {
      setErreur(`Envoi impossible : ${e?.message || e}`);
    } finally {
      setEnvoi(false);
      onUploadingChange?.(false);
    }
  };
  return (
    <div className="space-y-2">
      {!format && <p className="text-xs font-semibold text-amber-600">Choisissez d'abord le format.</p>}
      {liste.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {liste.map((url, i) => (
            <div key={`${url}-${i}`} className="relative overflow-hidden rounded-xl bg-black" style={{ aspectRatio: ratio }}>
              <img src={url} alt="" className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(liste.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 rounded-full bg-black/70 px-2 py-0.5 text-xs font-bold text-white"
                aria-label={`Retirer la photo ${i + 1}`}
              >
                Retirer
              </button>
            </div>
          ))}
        </div>
      )}
      <label className={`inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-bold ${format ? "cursor-pointer hover:bg-muted" : "pointer-events-none opacity-50"}`}>
        {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {envoi ? "Envoi…" : `Ajouter des photos (${nomFormat})`}
        <input
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          disabled={!format || envoi}
          onChange={(e) => { setFile([...(e.target.files || [])].filter((f) => f.type.startsWith("image/"))); e.target.value = ""; }}
        />
      </label>
      {erreur && <p className="text-xs font-semibold text-destructive">{erreur}</p>}
      <Dialog open={Boolean(courante)} onOpenChange={(o) => { if (!o) setFile([]); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Rogner la photo ({nomFormat})</DialogTitle>
            <DialogDescription>{file.length > 1 ? `Encore ${file.length - 1} photo(s) après celle-ci.` : "Ajustez le cadre, puis validez."}</DialogDescription>
          </DialogHeader>
          {courante && (
            <ImageCrop key={`${courante.name}-${file.length}`} file={courante} aspect={ratio} outW={1080} onCancel={suivante} onConfirm={(blob) => envoyer(blob)} />
          )}
          {envoi && (
            <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" /> Envoi…
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Texte qui défile (1.3.26) : choix facultatif d'une playlist (Musique ou Prédication, avec ses sous-playlists),
// ou d'un titre (musique ou prédication). Vide = partout.
function ChoixLecteur({ value, onChange, cls, mode }) {
  const [options, setOptions] = useState(null);
  const [filtre, setFiltre] = useState("");

  useEffect(() => {
    let vivant = true;
    (async () => {
      let liste = [];
      if (mode === "playlist") {
        const pl = await base44.entities.Playlist.list("-created_date", 2000).catch(() => []);
        const rows = (Array.isArray(pl) ? pl : []).filter((p) => ["music", "sermons"].includes(p.category || "music"));
        const noms = new Map(rows.map((p) => [p.id, p.name]));
        liste = rows.map((p) => ({
          value: p.id,
          label: `${p.category === "sermons" ? "Prédication" : "Musique"} › ${p.parent_id && noms.get(p.parent_id) ? `${noms.get(p.parent_id)} › ` : ""}${p.name || "Sans nom"}`,
        }));
      } else {
        const [m, s] = await Promise.all([
          base44.entities.MusicTrack.list("title", 2000).catch(() => []),
          base44.entities.Sermon.list("title", 2000).catch(() => []),
        ]);
        liste = [
          ...(Array.isArray(m) ? m : []).map((t) => ({ value: t.id, label: `Musique · ${t.title || "Sans titre"}${t.artist ? ` · ${t.artist}` : ""}` })),
          ...(Array.isArray(s) ? s : []).map((t) => ({ value: t.id, label: `Prédication · ${t.title || "Sans titre"}` })),
        ];
      }
      liste.sort((a, b) => a.label.localeCompare(b.label, "fr", { sensitivity: "base" }));
      if (vivant) setOptions(liste);
    })();
    return () => { vivant = false; };
  }, [mode]);

  if (options === null) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Chargement…
      </div>
    );
  }
  const f = plier(filtre.trim());
  const visibles = options.filter((o) => o.value === value || !f || plier(o.label).includes(f));
  return (
    <div className="space-y-2">
      <input type="search" value={filtre} onChange={(e) => setFiltre(e.target.value)} placeholder="Chercher…" className={cls} />
      <select value={value || ""} onChange={(e) => onChange(e.target.value)} className={cls}>
        <option value="">{mode === "playlist" ? "— Toutes les playlists —" : "— Tous les titres —"}</option>
        {visibles.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

// Parole › « Musique liée » (1.3.25, facultatif) : une musique de Multimédia › Musique, choisie par son titre.
function MusiqueSelect({ value, onChange, cls }) {
  const [musiques, setMusiques] = useState(null);
  const [filtre, setFiltre] = useState("");

  useEffect(() => {
    base44.entities.MusicTrack.list("title", 2000)
      .then((data) => setMusiques(Array.isArray(data) ? data : []))
      .catch(() => setMusiques([]));
  }, []);

  if (musiques === null) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> Chargement des musiques…
      </div>
    );
  }
  const f = plier(filtre.trim());
  const liste = musiques.filter((m) => m.id === value || !f || plier(`${m.title || ""} ${m.artist || ""}`).includes(f));
  return (
    <div className="space-y-2">
      <input
        type="search"
        value={filtre}
        onChange={(e) => setFiltre(e.target.value)}
        placeholder="Chercher une musique…"
        className={cls}
      />
      <select value={value || ""} onChange={(e) => onChange(e.target.value)} className={cls}>
        <option value="">— Aucune musique —</option>
        {liste.map((m) => (
          <option key={m.id} value={m.id}>
            {m.title || "Sans titre"}{m.artist ? ` · ${m.artist}` : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

function FileUploadField({ field, value, onChange, onUploadingChange, onChangeChamp }) {
  const [status, setStatus] = useState(() => value ? "done" : "idle");
  const [fileName, setFileName] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [fileToRetry, setFileToRetry] = useState(null);
  // ── PROBLÈME 2 : progression détaillée + Annuler pour les gros fichiers ──
  const [prog, setProg] = useState(null); // { pct, uploadedBytes, totalBytes, speedBps, etaSec }
  const abortRef = useRef(null);
  const speedRef = useRef({ lastBytes: 0, lastTs: 0, smoothBps: 0 });
  useEffect(() => () => abortRef.current?.abort(), []);

  const handleDetail = ({ uploadedBytes, totalBytes }) => {
    const now = performance.now();
    const s = speedRef.current;
    if (s.lastTs) {
      const dt = (now - s.lastTs) / 1000;
      if (dt > 0.2) {
        const inst = Math.max(0, (uploadedBytes - s.lastBytes) / dt);
        s.smoothBps = s.smoothBps ? s.smoothBps * 0.7 + inst * 0.3 : inst;
        s.lastBytes = uploadedBytes;
        s.lastTs = now;
      }
    } else {
      s.lastBytes = uploadedBytes;
      s.lastTs = now;
    }
    const etaSec = s.smoothBps > 0 ? Math.round((totalBytes - uploadedBytes) / s.smoothBps) : null;
    setProg((p) => ({ ...p, uploadedBytes, totalBytes, speedBps: s.smoothBps, etaSec }));
  };

  const doUpload = async (file) => {
    if (!file) return;
    setFileName(file.name);
    setStatus("uploading");
    setErrorMsg("");
    // Progression détaillée uniquement pour les gros fichiers (chunked).
    const big = file.size > CHUNKED_UI_THRESHOLD;
    setProg(big ? { pct: 0, uploadedBytes: 0, totalBytes: file.size, speedBps: 0, etaSec: null } : null);
    speedRef.current = { lastBytes: 0, lastTs: 0, smoothBps: 0 };
    const controller = new AbortController();
    abortRef.current = controller;
    onUploadingChange?.(true);
    try {
      // Gros fichiers (> 15 Mo) : upload S3 multipart DIRECT (forceChunked)
      // — les octets vont du navigateur au bucket R2, zéro assemblage serveur
      // (fin des 409 « assemblage déjà en cours » et des limites mémoire
      // serverless sur les films multi-Go). Le signal permet le bouton
      // "Annuler" ; "Réessayer" reprend la même session (parts déjà reçues
      // côté R2 sautées via ListParts).
      const url = await uploadToBase44(file, big ? {
        forceChunked: true,
        onProgress: (pct) => setProg((p) => ({ ...p, pct })),
        onDetail: handleDetail,
        signal: controller.signal,
      } : {});
      // Champ d'aperçu (ex. fonds d'écran) : petite vignette JPEG envoyée à part ; vide si l'image ne se décode pas.
      if (field.apercu) {
        const apercu = await creerApercu(file);
        onChangeChamp?.(field.apercu, apercu ? await uploadToBase44(new File([apercu], "apercu.jpg", { type: "image/jpeg" })) : "");
      }
      // 1.4.17 : nom d'origine du fichier gardé à côté (ex. livres : « Le Voyage du pèlerin.epub »).
      if (field.nomField) onChangeChamp?.(field.nomField, file.name);
      onChange(url);
      setStatus("done");
      setFileToRetry(null);
      setProg(null);
    } catch (err) {
      setStatus("error");
      setErrorMsg(err?.cancelled
        ? "Envoi annulé — « Réessayer » reprend là où il s'est arrêté."
        : (err?.message || "Erreur inconnue"));
      setFileToRetry(file);
      onChange(""); // reset pour ne pas soumettre une URL vide
    } finally {
      onUploadingChange?.(false);
      abortRef.current = null;
    }
  };

  const onFile = (e) => {
    const f = e.target.files?.[0];
    if (f) doUpload(f);
    e.target.value = "";
  };

  return (
    <div className="space-y-2">
      {/* Bouton choisir fichier — toujours visible sauf pendant upload */}
      {status !== "uploading" && (
        <label className="inline-flex items-center gap-2 rounded-xl border-2 border-dashed border-border bg-card px-4 py-3 text-sm font-semibold cursor-pointer hover:border-primary hover:bg-primary/5 transition w-full">
          <Upload className="h-4 w-4 text-primary shrink-0" />
          <span className="truncate text-foreground/70">
            {status === "done" ? `✓ ${fileName || "Fichier importé"} — Changer` : "Choisir un fichier…"}
          </span>
          <input
            type="file"
            className="hidden"
            onChange={onFile}
            accept={field.accept || "*/*"}
          />
        </label>
      )}

      {/* En cours */}
      {status === "uploading" && (
        <div className="flex items-start gap-3 rounded-xl bg-primary/10 border border-primary/20 px-4 py-3">
          <Loader2 className="h-5 w-5 animate-spin text-primary shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-primary">Envoi en cours…</div>
            <div className="text-xs text-foreground/60 truncate">{fileName}</div>
            {/* PROBLÈME 2 : progression détaillée pour les gros fichiers — % +
                taille envoyée/totale + vitesse + temps restant + Annuler. */}
            {prog && (
              <div className="mt-2 space-y-1.5">
                <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-primary transition-all duration-300" style={{ width: `${prog.pct}%` }} />
                </div>
                <div className="flex flex-wrap items-center gap-x-3 text-[0.75rem] font-medium text-foreground/70 tabular-nums">
                  <span>{prog.pct}% — {formatBytes(prog.uploadedBytes)} / {formatBytes(prog.totalBytes)}</span>
                  {prog.speedBps > 0 && <span>{formatBytes(prog.speedBps)}/s</span>}
                  {Number.isFinite(prog.etaSec) && prog.etaSec >= 0 && (
                    <span>restant ≈ {prog.etaSec >= 60 ? `${Math.ceil(prog.etaSec / 60)} min` : `${prog.etaSec} s`}</span>
                  )}
                </div>
              </div>
            )}
            <div className="text-xs text-foreground/55 mt-1">
              Vous pouvez remplir les autres champs : l'enregistrement se fera dès que le fichier sera arrivé.
            </div>
            {prog && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-destructive hover:underline"
              >
                <Ban className="h-3 w-3" /> Annuler l'envoi
              </button>
            )}
          </div>
        </div>
      )}

      {/* Succès */}
      {status === "done" && (
        <div className="flex items-center gap-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-4 py-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-emerald-600">Importé avec succès</div>
            <div className="text-xs text-foreground/60 truncate">{fileName}</div>
          </div>
        </div>
      )}

      {/* Erreur */}
      {status === "error" && (
        <div className="flex items-start gap-3 rounded-xl bg-destructive/10 border border-destructive/20 px-4 py-3">
          <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-destructive">Échec de l'import</div>
            <div className="text-xs text-foreground/60 mb-2">{errorMsg}</div>
            <button
              type="button"
              onClick={() => fileToRetry && doUpload(fileToRetry)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
            >
              <RefreshCw className="h-3 w-3" /> Réessayer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 1.3.35 : durée en secondes, réglée à la main : pastilles (5 s, 10 s, 20 s…) ou un nombre libre.
 * Vide : la vitesse d'avant (Lente / Normale / Rapide) reste appliquée.
 */
export const CHOIX_SECONDES = [3, 5, 10, 15, 20, 30, 45, 60];
function SecondesField({ value, onChange, cls, choix = CHOIX_SECONDES }) {
  const n = Number(value) > 0 ? Number(value) : null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {choix.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChange(n === s ? null : s)}
            aria-pressed={n === s}
            className={`rounded-full border px-3 py-1.5 text-sm font-semibold transition ${n === s ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary"}`}
          >
            {s} s
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span className="shrink-0 text-foreground/60">Autre :</span>
        <input
          type="number"
          min={1}
          max={600}
          step={0.5}
          inputMode="decimal"
          value={n ?? ""}
          placeholder="secondes"
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange(e.target.value === "" || !(v > 0) ? null : Math.min(600, v));
          }}
          className={`${cls} max-w-[8rem]`}
        />
        <span className="text-foreground/60">s</span>
      </label>
    </div>
  );
}

export default function FieldInput({ field, value, onChange, onUploadingChange, onChangeChamp, donnees }) {
  const cls =
    "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

  switch (field.type) {
    // Champ « Contenu » des articles : éditeur riche type Word (gras, italique,
    // souligné, titres H1-H3, listes, alignement, liens, taille de police).
    // Le champ produit reste un simple string HTML — aucune modification de
    // l'entité Article ni du stockage.
    case "rich-text":
      return <RichTextEditor value={value} onChange={onChange} />;
    // 1.4.34 : paroles avec accords : on place les notes en touchant les mots (EditeurAccords).
    case "accords":
      return <ChampAccords value={value} onChange={onChange} tonalite={donnees?.tonalite} />;
    case "boolean":
      return (
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
            className="h-4 w-4 accent-[hsl(var(--primary))]"
          />
          {field.label}
        </label>
      );
    case "textarea":
      return (
        <textarea
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          rows={field.rows || 4}
          className={`${cls} ${field.rows ? "resize-y font-mono text-sm" : "resize-none"}`}
          placeholder={field.placeholder || field.label}
        />
      );
    case "number":
      return (
        <input
          type="number"
          value={value ?? ""}
          onChange={(e) =>
            onChange(e.target.value === "" ? null : Number(e.target.value))
          }
          className={cls}
        />
      );
    case "secondes":
      return <SecondesField value={value} onChange={onChange} cls={cls} choix={field.choix} />;
    case "time":
      return (
        <input
          type="time"
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          className={cls}
        />
      );
    case "date":
      return (
        <input
          type="date"
          value={value ? String(value).split("T")[0] : ""}
          onChange={(e) => onChange(e.target.value)}
          className={cls}
        />
      );
    // 1.4.36 : « C'est pour » : Utilisateur / Membre / VIP / Spécialement pour (choix des personnes).
    case "audience-pour":
      return <ChampAudience value={value} onChange={onChange} donnees={donnees} onChangeChamp={onChangeChamp} />;
    // 1.4.35 : « Spécialement pour » : une ou plusieurs personnes choisies une par une.
    case "personnes":
      return <ChoixPersonnes value={value} onChange={onChange} />;
    // 1.4.35 : Playlist › Sous-playlist › Sous-sous-playlist (menus en cascade).
    case "playlist-cascade":
      return <ChampPlaylistCascade arbre={field.arbre} value={value} onChange={onChange} />;
    case "select":
      return (
        <select
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          className={cls}
          required={field.required}
        >
          <option value="" disabled={field.required}>
            {field.required ? "— Choisir une option —" : "—"}
          </option>
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
    case "compte":
      return <ChoixCompte value={value} onChange={onChange} onChangeChamp={onChangeChamp} donnees={donnees} cls={cls} />;
    case "musique":
      return <MusiqueSelect value={value} onChange={onChange} cls={cls} />;
    case "playlist_lecteur":
      return <ChoixLecteur mode="playlist" value={value} onChange={onChange} cls={cls} />;
    case "titre_lecteur":
      return <ChoixLecteur mode="titre" value={value} onChange={onChange} cls={cls} />;
    case "playlist":
      return (
        <PlaylistSelect
          field={field}
          value={value}
          onChange={onChange}
          cls={cls}
        />
      );
    case "images":
      return <ImagesField value={value} onChange={onChange} onUploadingChange={onUploadingChange} />;
    case "images_format":
      return <ImagesFormatField value={value} onChange={onChange} onUploadingChange={onUploadingChange} format={donnees?.[field.formatField]} />;
    case "file":
      return (
        <FileUploadField
          field={field}
          value={value}
          onChange={onChange}
          onChangeChamp={onChangeChamp}
          onUploadingChange={onUploadingChange}
        />
      );
    default:
      return (
        <input
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          className={cls}
          placeholder={field.label}
        />
      );
  }
}
