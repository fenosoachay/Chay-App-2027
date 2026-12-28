// 1.4.33 — Labyrinthe (Chay Enfants › Jeux) : le héros (mouton, colombe, Moïse selon l'âge) rejoint l'arrivée en
// glissant le doigt (il s'arrête contre les murs) ou avec les 4 flèches. Étoiles à ramasser, clé pour ouvrir la
// porte (niveaux 8-9), chronomètre (niveau 9). Un nouveau labyrinthe à chaque partie. Logique : src/lib/labyrinthe.js.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import JeuANiveaux from "@/components/kids/JeuANiveaux";
import { HEROS, deplacer, etatInitial, etoilesFin, nouvellePartie } from "@/lib/labyrinthe";
import { ageDe } from "@/lib/jeuxNiveaux";
import { jouerSon } from "@/lib/sonsJeu";

const K = 10; // unités SVG par case
const k = (p) => `${p[0]},${p[1]}`;

function Plateau({ niveau, partie: graine, onGagne, fini }) {
  const partie = useMemo(() => nouvellePartie(niveau, graine), [niveau, graine]);
  const heros = HEROS[ageDe(niveau)];
  const [etat, setEtat] = useState(() => etatInitial(partie));
  const etatRef = useRef(etat);
  const svgRef = useRef(null);
  const debut = useRef(Date.now());
  const [secondes, setSecondes] = useState(0);
  const dernierRefus = useRef(0);
  const T = partie.lab.taille;

  useEffect(() => {
    const e = etatInitial(partie);
    etatRef.current = e;
    setEtat(e);
    debut.current = Date.now();
    setSecondes(0);
  }, [partie]);

  useEffect(() => {
    if (!partie.config.chrono || fini) return undefined;
    const id = setInterval(() => setSecondes(Math.floor((Date.now() - debut.current) / 1000)), 500);
    return () => clearInterval(id);
  }, [partie, fini]);

  const pas = (d) => {
    const avant = etatRef.current;
    const apres = deplacer(partie, avant, d);
    if (!apres) {
      if (Date.now() - dernierRefus.current > 400) { jouerSon("refus"); dernierRefus.current = Date.now(); }
      return false;
    }
    if (apres.ramassees.length > avant.ramassees.length || (apres.cle && !avant.cle)) jouerSon("bon");
    etatRef.current = apres;
    setEtat(apres);
    if (apres.arrive) onGagne(etoilesFin(partie, apres));
    return true;
  };

  // Doigt : vers la case touchée, quelques pas à la fois (le héros suit le doigt, s'arrête contre un mur).
  const suivre = (e) => {
    if (fini || etatRef.current.arrive) return;
    const svg = svgRef.current;
    if (!svg) return;
    const b = svg.getBoundingClientRect();
    const c = Math.floor(((e.clientX - b.left) / b.width) * T);
    const r = Math.floor(((e.clientY - b.top) / b.height) * T);
    if (r < 0 || c < 0 || r >= T || c >= T) return;
    for (let i = 0; i < 3; i += 1) {
      const [pr, pc] = etatRef.current.pos;
      const dr = r - pr;
      const dc = c - pc;
      if (!dr && !dc) return;
      const d = Math.abs(dr) >= Math.abs(dc) ? (dr > 0 ? "s" : "n") : (dc > 0 ? "e" : "o");
      if (!pas(d)) {
        const autre = Math.abs(dr) >= Math.abs(dc) ? (dc ? (dc > 0 ? "e" : "o") : null) : (dr ? (dr > 0 ? "s" : "n") : null);
        if (!autre || !pas(autre)) return;
      }
      if (etatRef.current.arrive) return;
    }
  };

  const murs = [];
  for (let r = 0; r < T; r += 1) {
    for (let c = 0; c < T; c += 1) {
      const m = partie.lab.murs[r][c];
      const x = c * K;
      const y = r * K;
      if (m.n) murs.push(`M${x} ${y}H${x + K}`);
      if (m.o) murs.push(`M${x} ${y}V${y + K}`);
      if (r === T - 1 && m.s) murs.push(`M${x} ${y + K}H${x + K}`);
      if (c === T - 1 && m.e) murs.push(`M${x + K} ${y}V${y + K}`);
    }
  }
  const centre = (p) => [p[1] * K + K / 2, p[0] * K + K / 2];
  const guide = partie.config.guide ? partie.route.map((p) => centre(p).join(",")).join(" ") : "";
  const [hx, hy] = centre(etat.pos);
  const [ax, ay] = centre(partie.lab.arrivee);
  const emoji = (x, y, t, taille = 7) => <text x={x} y={y} fontSize={taille} textAnchor="middle" dominantBaseline="central">{t}</text>;
  const porteFermee = partie.cle && !etat.cle;

  return (
    <div>
      <p className="mb-2 text-center text-sm font-semibold text-foreground/70">
        {heros.phrase}
        {partie.config.chrono && <span className="ml-2 tabular-nums">⏱ {secondes} s</span>}
      </p>
      <svg
        ref={svgRef}
        viewBox={`-1 -1 ${T * K + 2} ${T * K + 2}`}
        className="aspect-square w-full touch-none select-none rounded-3xl bg-[#FFF8E7]"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); suivre(e); }}
        onPointerMove={(e) => { if (e.buttons || e.pointerType === "touch") suivre(e); }}
        role="img"
        aria-label={`Labyrinthe de ${T} cases sur ${T}`}
      >
        {guide && <polyline points={guide} fill="none" stroke="#2BB673" strokeWidth={K * 0.18} strokeDasharray={`${K * 0.25} ${K * 0.3}`} strokeLinecap="round" opacity="0.6" />}
        <path d={murs.join("")} stroke="#4A6CFE" strokeWidth={K * 0.16} strokeLinecap="round" fill="none" />
        {partie.etoiles.filter((p) => !etat.ramassees.includes(k(p))).map((p) => <g key={k(p)}>{emoji(...centre(p), "⭐", 6)}</g>)}
        {partie.cle && !etat.cle && emoji(...centre(partie.cle), "🔑", 6)}
        {emoji(ax, ay, heros.arrivee, 7.5)}
        {porteFermee && emoji(ax + K * 0.3, ay - K * 0.3, "🔒", 4)}
        <g style={{ transition: "transform 120ms ease-out" }} transform={`translate(${hx} ${hy})`}>
          {emoji(0, 0, heros.heros, 7.5)}
        </g>
      </svg>
      {partie.cle && (
        <p className="mt-2 text-center text-xs text-foreground/60">{etat.cle ? "Tu as la clé : la porte est ouverte !" : "Ramasse la clé 🔑 pour ouvrir la porte."}</p>
      )}
      <div className="mx-auto mt-3 grid w-44 grid-cols-3 gap-2" aria-label="Flèches">
        <span />
        <button type="button" aria-label="Haut" onClick={() => pas("n")} className="grid h-12 place-items-center rounded-2xl bg-muted active:scale-95"><ArrowUp className="h-6 w-6" /></button>
        <span />
        <button type="button" aria-label="Gauche" onClick={() => pas("o")} className="grid h-12 place-items-center rounded-2xl bg-muted active:scale-95"><ArrowLeft className="h-6 w-6" /></button>
        <button type="button" aria-label="Bas" onClick={() => pas("s")} className="grid h-12 place-items-center rounded-2xl bg-muted active:scale-95"><ArrowDown className="h-6 w-6" /></button>
        <button type="button" aria-label="Droite" onClick={() => pas("e")} className="grid h-12 place-items-center rounded-2xl bg-muted active:scale-95"><ArrowRight className="h-6 w-6" /></button>
      </div>
    </div>
  );
}

export default function Labyrinthe({ profil = null }) {
  return (
    <JeuANiveaux jeu="labyrinthe" profil={profil} consigne="Glisse ton doigt pour guider le héros jusqu'à l'arrivée !" couleur="from-[#2BB673] to-[#4A6CFE]">
      {(props) => <Plateau key={`${props.niveau}-${props.partie}`} {...props} />}
    </JeuANiveaux>
  );
}
