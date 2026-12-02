import React, { useEffect, useMemo, useRef, useState } from "react";
import { Heart, Pause, Play } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAudioPlayer } from "@/lib/AudioPlayerContext";
import { choisirCoupDeCoeur, minutes, pisteDe, titreDuMois } from "@/lib/coupDeCoeur";

// 1.4.1 : accueil › « Coup de cœur de ce mois », avant l'Accès rapide (version A, compacte).
// Lecture dans la carte : grand bouton, onde qui se remplit (toucher l'onde = avancer), temps écoulé / total.
// Novembre 2026 : barres de l'onde fines (4 px au plus) et réparties sur toute la largeur, aussi sur tablette.
// La musique passe par le lecteur global : elle continue en arrière-plan et dans la notification de lecture.
// Bord animé : une ligne rose et une ligne bleue qui se courent après (CSS .chay-coeur-*, index.css).
// Choix, durée, « C'est pour » : Admin › Application › Accueil › Coup de cœur (AdminCoupDeCoeur.jsx).

// Novembre 2026 : animation calculée en pixels (périmètre réel du cadre) et lancée par l'API Web Animations :
// plus de pathLength ni d'animation CSS sur le SVG, mal pris en charge par certaines WebView (tablettes Samsung).
// Avec « Supprimer les animations » / économie d'énergie (prefers-reduced-motion), les lignes tournent plus lentement.
const TOUR_MS = 5000;

function perimetre(l, h, r) {
  const rr = Math.max(0, Math.min(r, l / 2, h / 2));
  return 2 * (l + h) - (8 - 2 * Math.PI) * rr;
}

function BordAnime() {
  const ref = useRef(null);
  const l1 = useRef(null);
  const l2 = useRef(null);
  const [taille, setTaille] = useState(null);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return undefined;
    // Rayon réel des coins de la carte (il change avec la taille du texte choisie dans l'app) : les lignes suivent
    // exactement l'arrondi, au lieu d'un rayon fixe qui débordait des coins.
    const mesurer = () => {
      // Pastille (rounded-full : 9999px) : le rayon réel est la moitié de la hauteur (sinon SVG dessine une ellipse).
      const r = Math.min(parseFloat(window.getComputedStyle(el).borderTopLeftRadius) || 24, el.offsetHeight / 2, el.offsetWidth / 2);
      setTaille((t) => (t && t.l === el.offsetWidth && t.h === el.offsetHeight && t.r === r ? t : { l: el.offsetWidth, h: el.offsetHeight, r }));
    };
    mesurer();
    if (typeof window.ResizeObserver === "undefined") {
      window.addEventListener("resize", mesurer);
      return () => window.removeEventListener("resize", mesurer);
    }
    const obs = new window.ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  // Le trait (2,2 px) est centré sur le bord intérieur : rectangle rentré de 1,1 px et rayon diminué d'autant.
  const rect = taille && { x: 1.1, y: 1.1, width: Math.max(0, taille.l - 2.2), height: Math.max(0, taille.h - 2.2), rx: Math.max(0, taille.r - 1.1) };
  const p = rect ? perimetre(rect.width, rect.height, rect.rx) : 0;
  useEffect(() => {
    if (!p) return undefined;
    const lent = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const duree = lent ? TOUR_MS * 2 : TOUR_MS;
    const anims = [[l1.current, 0], [l2.current, p / 2]].map(([el, depart]) => {
      if (!el) return null;
      el.style.strokeDasharray = `${(p * 0.16).toFixed(1)}px ${(p * 0.84).toFixed(1)}px`;
      el.style.strokeDashoffset = `${-depart}px`;
      if (typeof el.animate !== "function") return null;
      return el.animate([{ strokeDashoffset: `${-depart}px` }, { strokeDashoffset: `${-depart - p}px` }], { duration: duree, iterations: Infinity, easing: "linear" });
    });
    return () => anims.forEach((a) => a?.cancel());
  }, [p]);
  return (
    <svg ref={ref} aria-hidden="true" className="chay-coeur-bord" width={taille?.l || 0} height={taille?.h || 0}>
      {rect && (
        <>
          <rect {...rect} className="chay-coeur-fond" />
          <rect ref={l1} {...rect} className="chay-coeur-l1" />
          <rect ref={l2} {...rect} className="chay-coeur-l2" />
        </>
      )}
    </svg>
  );
}

export default function CoupDeCoeurSection({ refreshKey = 0 }) {
  const [coeur, setCoeur] = useState(null);
  const [charge, setCharge] = useState(false);
  const { currentTrack, isPlaying, currentTime, duration, play, toggle } = useAudioPlayer();
  // 1.4.8 : notification du Coup de cœur (?coeur=) : la pastille vient au centre de l'écran et brille en or
  // (la pastille elle-même, sans badge), puis l'adresse est nettoyée.
  const [searchParams, setSearchParams] = useSearchParams();
  const depuisNotif = searchParams.get("coeur");
  const [brille, setBrille] = useState(false);
  const sectionRef = useRef(null);

  useEffect(() => {
    let vivant = true;
    base44.entities.CoupDeCoeur.filter({ actif: true }, "-debut", 20)
      .then((liste) => { if (vivant) setCoeur(choisirCoupDeCoeur(Array.isArray(liste) ? liste : [])); })
      .catch(() => { if (vivant) setCoeur(null); })
      .finally(() => { if (vivant) setCharge(true); });
    return () => { vivant = false; };
  }, [refreshKey]);

  const piste = useMemo(() => (coeur ? pisteDe(coeur) : null), [coeur]);

  useEffect(() => {
    if (!depuisNotif || !charge) return;
    const suite = new URLSearchParams(searchParams);
    suite.delete("coeur");
    setSearchParams(suite, { replace: true });
    if (!coeur) return; // plus affiché (ou réservé) : rien à montrer
    setBrille(true);
    // Plusieurs fois : les sections au-dessus (verset, réunion…) finissent de charger et poussent la pastille.
    const viser = () => sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    [0, 700, 1600].forEach((ms) => setTimeout(viser, ms));
  }, [depuisNotif, charge]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!brille) return undefined;
    const t = setTimeout(() => setBrille(false), 7000);
    return () => clearTimeout(t);
  }, [brille]);

  if (!coeur || !piste) return null;

  const actuel = currentTrack?.id === piste.id;
  const enLecture = actuel && isPlaying;
  const total = actuel && duration > 0 ? duration : 0;
  const progres = total ? Math.min(1, currentTime / total) : 0;
  const R = 26; // anneau de progression autour du bouton
  const tour = 2 * Math.PI * R;

  const lancer = () => {
    if (actuel) toggle();
    else play(piste);
  };

  // Décembre 2026 (choix « D · Îlot ») : une pastille flottante compacte. Le bouton Lecture est entouré d'un anneau
  // qui se remplit au fil du chant ; petites barres qui dansent pendant l'écoute ; les deux lignes (rose et bleue)
  // courent toujours autour. Mode clair : pastille claire, lignes plus soutenues (bien visibles sur fond clair).
  return (
    <section ref={sectionRef} className="mt-6" aria-label={titreDuMois()}>
      <div className={`chay-coeur chay-ilot relative flex items-center gap-3.5 rounded-full py-3 pl-3 pr-5 ${brille ? "chay-brille" : ""}`}>
        <BordAnime />
        <button
          type="button"
          onClick={lancer}
          aria-label={enLecture ? "Mettre en pause" : `Écouter ${coeur.title}`}
          className="relative grid h-[3.875rem] w-[3.875rem] shrink-0 place-items-center rounded-full"
        >
          <svg viewBox="0 0 62 62" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
            <defs>
              <linearGradient id="chay-ilot-anneau" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#4A6CFE" />
                <stop offset=".5" stopColor="#8A56E2" />
                <stop offset="1" stopColor="#FF52B4" />
              </linearGradient>
            </defs>
            <circle cx="31" cy="31" r={R} fill="none" strokeWidth="4" className="chay-ilot-piste" />
            <circle
              cx="31" cy="31" r={R} fill="none" stroke="url(#chay-ilot-anneau)" strokeWidth="4" strokeLinecap="round"
              strokeDasharray={`${(tour * progres).toFixed(1)} ${tour.toFixed(1)}`}
              className="chay-ilot-progres"
            />
          </svg>
          <span className="chay-coeur-jouer grid h-11 w-11 place-items-center rounded-full">
            {enLecture ? <Pause className="h-5 w-5" fill="currentColor" /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" />}
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <p className="chay-ilot-etiquette flex items-center gap-1 truncate text-[0.75rem] font-extrabold uppercase tracking-wide">
            <Heart className="h-3 w-3 shrink-0" fill="currentColor" /> {titreDuMois()}
          </p>
          <p className="truncate font-display text-[1.1875rem] font-extrabold leading-tight">
            {coeur.title}
            {coeur.artist && <span className="chay-ilot-artiste font-body text-[0.8125rem] font-normal"> · {coeur.artist}</span>}
          </p>
          <p className="chay-ilot-temps mt-0.5 text-[0.75rem] font-semibold">
            {actuel ? minutes(currentTime) : "0:00"}{total ? ` / ${minutes(total)}` : ""}
          </p>
        </div>
        <span className={`flex h-6 shrink-0 items-end gap-[3px] ${enLecture ? "chay-ilot-danse" : ""}`} aria-hidden="true">
          {[10, 18, 8, 22, 14, 20, 9].map((h, i) => (
            <i key={i} className="chay-ilot-barre w-[3px] rounded-[2px]" style={{ height: `${h}px`, animationDelay: `${(i * 0.13).toFixed(2)}s` }} />
          ))}
        </span>
      </div>
      {coeur.mot && <p className="chay-ilot-mot mt-2 px-4 text-center text-[0.8125rem] italic">« {coeur.mot} »</p>}
    </section>
  );
}
