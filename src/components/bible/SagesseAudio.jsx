import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ChevronRight, Headphones, Loader2, Pause, Play, Settings2, Upload } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { useToast } from "@/components/ui/use-toast";
import { confirmFr } from "@/lib/confirmFr";
import { hasNavigationOrigin } from "@/lib/backNavigation";
import { envoyerAudioBible } from "@/lib/upload";
import { LIVRES_SAGESSE, audiosParChapitre, fileSagesse, livreSagesse } from "@/lib/sagesseAudio";
import { BarreNuit, CadreNuit, LISERE, OR_PALE, TitreNuit } from "@/components/bible/NuitDoree";
import { Etincelles, Reflet, TEINTES } from "@/components/jeux/BarreJeux";
import useSombre from "@/hooks/useSombre";

// 1.3.34 : style « Nuit dorée » de Chay Game ; une teinte par livre.
const TEINTES_LIVRES = [TEINTES.classement, TEINTES.game, TEINTES.playmobile];
// 1.4.9 : en mode clair, cartes pastel (lavande, ciel, rose) avec texte foncé ; accent = couleur du livre.
const PASTELS_LIVRES = [
  { fond: "linear-gradient(100deg, #ece6ff 0%, #e2d9ff 55%, #fde9c8 100%)", accent: "#6b55b8" },
  { fond: "linear-gradient(100deg, #e3f1ff 0%, #d6ebfb 55%, #d4f3ee 100%)", accent: "#2f7ea8" },
  { fond: "linear-gradient(100deg, #f6e8ff 0%, #f3dcf4 55%, #ffe0e6 100%)", accent: "#a3488f" },
];

/** Durée (secondes) d'un fichier audio choisi par l'admin, ou null si le navigateur ne la lit pas. */
function lireDuree(file) {
  return new Promise((ok) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const fin = (v) => { clearTimeout(t); URL.revokeObjectURL(url); ok(v); };
    const t = setTimeout(() => fin(null), 10000);
    a.preload = "metadata";
    a.onloadedmetadata = () => fin(Number.isFinite(a.duration) ? Math.round(a.duration) : null);
    a.onerror = () => fin(null);
    a.src = url;
  });
}

/** Petites barres animées : chapitre en cours de lecture. */
function Egaliseur() {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-[3px] origin-bottom rounded-full bg-current"
          style={{ height: "100%", animation: `radio-bar ${0.6 + i * 0.18}s ease-in-out ${i * 0.12}s infinite` }}
        />
      ))}
    </span>
  );
}

// Bible › « Sagesse en audio » : Proverbes et Ecclésiaste ; chaque chapitre est un carré numéroté. Toucher un carré
// lit l'audio du chapitre dans le lecteur global (lecture, pause, chapitre suivant, notification média).
// Membres : écoute seulement. Admins : « Gérer les audios » puis toucher un carré pour ajouter ou remplacer
// l'audio (envoyé sur R2, rangé par livre et chapitre).
export default function SagesseAudio({ onBack }) {
  const sombre = useSombre();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const { toast } = useToast();
  const { currentTrack, isPlaying, playQueue, toggle } = useAudioPlayer();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const livre = livreSagesse(searchParams.get("livre"));
  const chapitreCible = Number(searchParams.get("chapitre")) || null;
  const [rows, setRows] = useState(null);
  const [gestion, setGestion] = useState(false);
  const [envoi, setEnvoi] = useState(null); // { chapitre, pct }
  const fichierRef = useRef(null);
  const chapitreEnvoiRef = useRef(null);
  const carres = useRef(new Map());

  const charger = () => base44.entities.BibleAudio.list("chapter", 500)
    .then((r) => setRows(Array.isArray(r) ? r : []))
    .catch(() => setRows([]));
  useEffect(() => { charger(); }, []);

  // Lien direct ou notification de lecture : le carré du chapitre est montré.
  useEffect(() => {
    if (!livre || !chapitreCible || !rows) return;
    carres.current.get(chapitreCible)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [livre, chapitreCible, rows]);

  const audios = useMemo(() => (livre ? audiosParChapitre(rows, livre.id) : new Map()), [rows, livre]);
  const file = useMemo(() => (livre ? fileSagesse(livre.id, rows) : []), [rows, livre]);
  const enCours = currentTrack?.mediaType === "bible" && currentTrack?.livre === livre?.id ? currentTrack.chapitre : null;

  // Livre ouvert depuis la liste : nouvelle entrée d'historique (le retour du téléphone revient à la liste).
  const ouvrirLivre = (id) => setSearchParams({ view: "sagesse", livre: id }, { state: { chayBibleLivre: true } });
  const retour = () => {
    if (!livre) onBack?.();
    else if (hasNavigationOrigin(window.history.state, "chayBibleLivre")) navigate(-1);
    else setSearchParams({ view: "sagesse" }, { replace: true });
  };

  const ecouter = (chapitre) => {
    if (enCours === chapitre) { toggle(); return; }
    const i = file.findIndex((t) => t.chapitre === chapitre);
    if (i >= 0) playQueue(file, i);
  };

  const choisirFichier = (chapitre) => {
    chapitreEnvoiRef.current = chapitre;
    fichierRef.current?.click();
  };

  const envoyer = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    const chapitre = chapitreEnvoiRef.current;
    if (!f || !livre || !chapitre) return;
    const existant = audios.get(chapitre);
    if (existant && !(await confirmFr({
      title: `Remplacer ${livre.nom} ${chapitre} ?`,
      message: "L'audio actuel de ce chapitre sera remplacé pour tous les membres.",
      confirmLabel: "Remplacer",
    }))) return;
    setEnvoi({ chapitre, pct: 0 });
    try {
      const [audio_url, duration] = await Promise.all([
        envoyerAudioBible(f, { livre: livre.id, chapitre, onProgress: (pct) => setEnvoi({ chapitre, pct }) }),
        lireDuree(f),
      ]);
      const data = { book: livre.id, chapter: chapitre, audio_url, duration: duration ?? null, size: f.size };
      if (existant) await base44.entities.BibleAudio.update(existant.id, data);
      else await base44.entities.BibleAudio.create(data);
      toast({ title: `${livre.nom} ${chapitre} : audio ${existant ? "remplacé" : "ajouté"}` });
      await charger();
    } catch (err) {
      toast({ title: "Envoi impossible", description: err?.message || String(err), variant: "destructive" });
    } finally {
      setEnvoi(null);
    }
  };

  const enTete = (titre, sousTitre) => (
    <BarreNuit onBack={retour}><TitreNuit sousTitre={sousTitre}>{titre}</TitreNuit></BarreNuit>
  );

  // ── Choix du livre ──
  if (!livre) {
    return (
      <CadreNuit>
        {enTete("Sagesse en audio", "Proverbes, Ecclésiaste et Hébreux")}
        <div className="grid grid-cols-1 gap-3 px-3 pb-8 pt-4 sm:grid-cols-2">
          {LIVRES_SAGESSE.map((l, i) => {
            const n = rows ? audiosParChapitre(rows, l.id).size : null;
            return (
              <motion.button
                key={l.id}
                type="button"
                onClick={() => ouvrirLivre(l.id)}
                initial={{ opacity: 0, x: -40, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 24, delay: 0.1 + i * 0.12 }}
                whileTap={{ scale: 0.98 }}
                className={`relative flex items-center gap-4 overflow-hidden rounded-[1.4rem] border p-4 text-left ${sombre ? "shadow-[0_10px_30px_-12px_rgba(0,0,0,0.7)]" : "shadow-[0_8px_22px_rgba(120,100,180,0.14)]"}`}
                style={sombre
                  ? { borderColor: LISERE, background: TEINTES_LIVRES[i % TEINTES_LIVRES.length] }
                  : { borderColor: "rgba(255,255,255,0.9)", background: PASTELS_LIVRES[i % PASTELS_LIVRES.length].fond }}
              >
                {sombre && <Reflet delai={i * 0.8} />}
                {sombre && <Etincelles graine={i + 3} />}
                <span
                  className={`relative grid h-14 w-14 shrink-0 place-items-center rounded-full border ${sombre ? "bg-white/10 text-[#FFD66E] shadow-[0_0_16px_rgba(255,184,0,0.3)]" : "bg-white/75"}`}
                  style={sombre ? { borderColor: LISERE } : { borderColor: "rgba(255,255,255,0.9)", color: PASTELS_LIVRES[i % PASTELS_LIVRES.length].accent }}
                >
                  <Headphones className="h-7 w-7" aria-hidden="true" />
                </span>
                <span className="relative min-w-0 flex-1">
                  <span className="block font-display text-xl font-extrabold" style={{ color: sombre ? OR_PALE : "#2c2250" }}>{l.nom}</span>
                  {/* 1.4.9 : le compte (31 / 31…) plus petit que le titre, dans une pastille. */}
                  <span className={`mt-1 flex items-center gap-1.5 text-[11.5px] tracking-[0.01em] ${sombre ? "text-white/65" : "text-[#5f5680]"}`}>
                    {n === null ? (
                      `${l.chapitres} chapitres`
                    ) : (
                      <>
                        <span
                          className={`rounded-full px-2 py-0.5 font-extrabold tabular-nums ${sombre ? "bg-[#FFD66E]/15 text-[#FFD66E]" : "bg-white/80"}`}
                          style={sombre ? undefined : { color: PASTELS_LIVRES[i % PASTELS_LIVRES.length].accent }}
                        >
                          {n} / {l.chapitres}
                        </span>
                        chapitres en audio
                      </>
                    )}
                  </span>
                </span>
                <ChevronRight className="relative h-5 w-5 shrink-0" style={{ color: sombre ? "rgba(243,226,181,0.7)" : PASTELS_LIVRES[i % PASTELS_LIVRES.length].accent }} aria-hidden="true" />
              </motion.button>
            );
          })}
        </div>
      </CadreNuit>
    );
  }

  // ── Grille des chapitres ──
  const chapitres = Array.from({ length: livre.chapitres }, (_, i) => i + 1);
  return (
    <CadreNuit>
      {enTete(livre.nom, rows ? `${audios.size} / ${livre.chapitres} chapitres en audio` : null)}
      <div className="px-4 pb-8 pt-4">

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {file.length > 0 && (
          <button
            type="button"
            onClick={() => playQueue(file, 0)}
            className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-extrabold text-[#1a1030] shadow-[0_0_18px_rgba(255,184,0,0.35)]"
            style={{ background: "linear-gradient(100deg, #FFD66E, #C9A052)" }}
          >
            <Play className="h-4 w-4" aria-hidden="true" /> Tout écouter
          </button>
        )}
        {isAdmin && (
          <button
            type="button"
            aria-pressed={gestion}
            onClick={() => setGestion((g) => !g)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-bold ${gestion ? "border-[#FFD66E] bg-[#FFD66E]/15 text-[#FFD66E]" : "border-[#C9A052]/45 bg-white/5 text-white/85"}`}
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" /> {gestion ? "Terminer" : "Gérer les audios"}
          </button>
        )}
      </div>
      {gestion && (
        <p role="status" className="mb-4 rounded-2xl border border-[#C9A052]/40 bg-white/5 p-3 text-sm text-white/85">
          Touchez un chapitre pour ajouter ou remplacer son audio (mp3, envoyé sur le stockage R2).
        </p>
      )}

      {rows === null ? (
        <Loader2 className="h-6 w-6 animate-spin text-[#FFD66E]" />
      ) : (
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(3.5rem,calc((100%-1.5rem)/4)),1fr))] gap-2" aria-label={`Chapitres de ${livre.nom}`}>
          {chapitres.map((c) => {
            const dispo = audios.has(c);
            const actif = enCours === c;
            const joue = actif && isPlaying;
            const enEnvoi = envoi?.chapitre === c;
            const cible = chapitreCible === c && !actif;
            const etat = joue ? "en lecture" : actif ? "en pause" : dispo ? "écouter" : "audio pas encore disponible";
            const cls = actif
              ? "text-[#1a1030] shadow-[0_0_22px_rgba(255,184,0,0.5)] scale-[1.06]"
              : dispo
                ? "border border-[#C9A052]/45 text-[#F3E2B5] hover:shadow-[0_0_16px_rgba(255,214,110,0.3)]"
                : "border border-dashed border-white/15 bg-transparent text-white/25";
            const fond = actif
              ? { background: "linear-gradient(135deg, #FFE7A3, #FFD66E 45%, #C9A052)" }
              : dispo ? { background: "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.14), rgba(255,255,255,0.03) 45%, rgba(46,26,92,0.55))" } : undefined;
            return (
              <motion.li
                key={c}
                ref={(n) => { if (n) carres.current.set(c, n); else carres.current.delete(c); }}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 420, damping: 22, delay: Math.min(c, 40) * 0.012 }}
              >
                <button
                  type="button"
                  disabled={(!dispo && !gestion) || Boolean(envoi)}
                  onClick={() => (gestion ? choisirFichier(c) : ecouter(c))}
                  aria-label={`${livre.nom} ${c}, ${gestion ? (dispo ? "remplacer l'audio" : "ajouter l'audio") : etat}`}
                  aria-current={actif ? "true" : undefined}
                  style={fond}
                  className={`relative flex aspect-square w-full flex-col items-center justify-center rounded-[22%] text-lg font-extrabold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD66E] disabled:cursor-default ${cls} ${cible ? "ring-2 ring-[#FFD66E] ring-offset-2 ring-offset-[#0C0E2C]" : ""}`}
                >
                  {enEnvoi ? (
                    <span className="text-xs font-bold">{envoi.pct}%</span>
                  ) : (
                    <>
                      <span>{c}</span>
                      {actif && (joue ? <Egaliseur /> : <Pause className="h-3 w-3" aria-hidden="true" />)}
                      {gestion && <Upload className="absolute right-1 top-1 h-3 w-3 opacity-60" aria-hidden="true" />}
                    </>
                  )}
                </button>
              </motion.li>
            );
          })}
        </ol>
      )}

      <input ref={fichierRef} type="file" accept="audio/mpeg,audio/*,.mp3" className="hidden" onChange={envoyer} aria-hidden="true" tabIndex={-1} />
      </div>
    </CadreNuit>
  );
}
