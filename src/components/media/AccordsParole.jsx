import React, { useEffect, useMemo, useRef, useState } from "react";
import { FileText, X } from "lucide-react";
import { NOTATIONS, blocsPartition, doigteGuitare, ecrireAccord, lignePartition, lireChordPro, nomNote, notesAccord, segmentsColores, tonaliteDepart, tonaliteEnBemols } from "@/lib/accords";

// 1.4.15 : notes pour les musiciens. Accords au-dessus des syllabes, notation au choix, tonalité (celle qui sonne)
// et capo au choix : l'app montre les formes à jouer. Doigté guitare / clavier en touchant un accord.
// Préférences gardées sur l'appareil, hors ligne.
const CLE = "chay_accords_prefs";
const lirePrefs = () => { try { return JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch { return {}; } };
const garder = (p) => { try { localStorage.setItem(CLE, JSON.stringify(p)); } catch { /* rien */ } };

function Guitare({ doigte }) {
  if (!doigte) return null;
  const jouees = doigte.cordes.filter((c) => c > 0);
  const depart = doigte.barre > 1 ? doigte.barre : Math.max(1, Math.min(...(jouees.length ? jouees : [1])) > 3 ? Math.min(...jouees) : 1);
  const x = (i) => 14 + i * 16;
  const y = (f) => 18 + (f - depart + 0.5) * 18;
  return (
    <svg viewBox="0 0 108 116" className="h-32 w-28" role="img" aria-label="Doigté guitare">
      {depart > 1 && <text x="2" y="30" fontSize="9" fill="currentColor">{depart}</text>}
      {[0, 1, 2, 3, 4, 5].map((i) => <line key={`c${i}`} x1={x(i)} x2={x(i)} y1="18" y2="108" stroke="currentColor" strokeOpacity=".5" />)}
      {[0, 1, 2, 3, 4, 5].map((f) => <line key={`f${f}`} x1={x(0)} x2={x(5)} y1={18 + f * 18} y2={18 + f * 18} stroke="currentColor" strokeOpacity={f === 0 && depart === 1 ? 1 : 0.4} strokeWidth={f === 0 && depart === 1 ? 3 : 1} />)}
      {doigte.barre > 0 && <rect x={x(0) - 4} y={y(doigte.barre) - 5} width={x(5) - x(0) + 8} height="10" rx="5" fill="currentColor" />}
      {doigte.cordes.map((c, i) => (c < 0
        ? <text key={i} x={x(i)} y="12" fontSize="10" textAnchor="middle" fill="currentColor">×</text>
        : c === 0 ? <circle key={i} cx={x(i)} cy="8" r="3.5" fill="none" stroke="currentColor" />
          : <circle key={i} cx={x(i)} cy={y(c)} r="5.5" fill="currentColor" />))}
    </svg>
  );
}

function Clavier({ notes }) {
  const blanches = [0, 2, 4, 5, 7, 9, 11];
  const noires = [[1, 0], [3, 1], [6, 3], [8, 4], [10, 5]];
  const on = new Set(notes);
  return (
    <svg viewBox="0 0 140 70" className="h-20 w-40" role="img" aria-label="Notes au clavier">
      {blanches.map((pc, i) => <rect key={pc} x={i * 20} y="0" width="20" height="70" rx="2" fill={on.has(pc) ? "#f5b93a" : "#fff"} stroke="#555" />)}
      {noires.map(([pc, apres]) => <rect key={pc} x={apres * 20 + 13} y="0" width="14" height="42" rx="2" fill={on.has(pc) ? "#f5b93a" : "#222"} stroke="#222" />)}
    </svg>
  );
}

export default function AccordsParole({ texte }) {
  const [prefs, setPrefs] = useState(() => ({ notation: "fr", ...lirePrefs() }));
  const lignes = useMemo(() => lireChordPro(texte.accords), [texte.accords]);
  const depart = useMemo(() => tonaliteDepart(texte.tonalite, lignes), [texte.tonalite, lignes]);
  const [cible, setCible] = useState(null); // tonalité qui sonne (0-11), null = celle d'origine
  const [capo, setCapo] = useState(() => Math.max(0, Math.min(9, Number(texte.capo) || 0)));
  const [choisi, setChoisi] = useState(null);
  const notation = prefs.notation === "en" ? "en" : "fr";
  const mineur = Boolean(depart?.mineur);
  const sonne = cible ?? depart?.pc ?? 0;
  const demi = depart ? ((sonne - depart.pc + 12) % 12) : 0; // transposition du son
  const decal = demi - capo; // formes jouées avec le capo
  const bemolSon = tonaliteEnBemols(sonne, mineur);
  const bemolFormes = tonaliteEnBemols(sonne - capo, mineur);
  const afficher = (a) => ecrireAccord(a, { demi: decal, notation, bemol: bemolFormes });
  const nomTon = (pc, b) => `${nomNote(pc, notation, b)}${mineur ? "m" : ""}`;
  const changerNotation = (n) => { const p = { ...prefs, notation: n }; setPrefs(p); garder(p); };
  const champ = "rounded-full bg-background px-3 py-1 font-bold";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-muted/40 p-3 text-sm">
        {depart && (
          <label className="inline-flex items-center gap-1.5">
            <span className="text-foreground/60">Tonalité</span>
            <select value={sonne} onChange={(e) => setCible(Number(e.target.value))} className={champ} aria-label="Tonalité (ce qui sonne)">
              {Array.from({ length: 12 }, (_, k) => (depart.pc + k) % 12).map((pc) => (
                <option key={pc} value={pc}>{nomTon(pc, tonaliteEnBemols(pc, mineur))}{pc === depart.pc ? " (origine)" : ""}</option>
              ))}
            </select>
          </label>
        )}
        <label className="inline-flex items-center gap-1.5">
          <span className="text-foreground/60">Capo</span>
          <select value={capo} onChange={(e) => setCapo(Number(e.target.value))} className={champ} aria-label="Capo">
            {Array.from({ length: 10 }, (_, k) => <option key={k} value={k}>{k ? `Case ${k}` : "Sans"}</option>)}
          </select>
        </label>
        {capo > 0 && depart && <span className={champ}>Formes de {nomTon(sonne - capo, bemolFormes)}</span>}
        {Number(texte.tempo) > 0 && <span className={champ}>♩ = {Number(texte.tempo)}</span>}
        <span className="inline-flex rounded-full bg-background p-0.5" role="radiogroup" aria-label="Notation">
          {NOTATIONS.map((n) => (
            <button key={n.id} type="button" role="radio" aria-checked={notation === n.id} onClick={() => changerNotation(n.id)} className={`rounded-full px-2.5 py-1 font-bold ${notation === n.id ? "bg-primary text-primary-foreground" : "text-foreground/70"}`}>{n.label}</button>
          ))}
        </span>
        {texte.partition_url && (
          <a href={texte.partition_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1 font-bold text-primary"><FileText className="h-4 w-4" /> Partition</a>
        )}
      </div>

      {choisi && (
        <div className="flex items-center gap-4 rounded-2xl border border-[#f5b93a]/60 bg-[#fff6e0] p-3 text-[#1a1206] dark:bg-[#2a1f12] dark:text-[#FFD66E]">
          <div className="min-w-[3rem] text-2xl font-extrabold">{afficher(choisi)}</div>
          <Guitare doigte={doigteGuitare(choisi, decal)} />
          <Clavier notes={notesAccord(choisi, demi)} />
          {capo > 0 && <span className="text-xs font-bold">Son : {ecrireAccord(choisi, { demi, notation, bemol: bemolSon })}</span>}
          <button type="button" onClick={() => setChoisi(null)} aria-label="Fermer le doigté" className="ml-auto grid h-8 w-8 place-items-center rounded-full hover:bg-black/10"><X className="h-4 w-4" /></button>
        </div>
      )}

      {/* 1.4.21 : disposition « partition » : police à chasse fixe, chaque accord au-dessus de la lettre où il
          tombe (crochets ou ligne d'accords), même écart partout, une seule petite marge entre les parties. */}
      {/* 1.4.29 : plus de défilement de côté : la taille du texte s'ajuste pour que la ligne la plus longue tienne
          dans la largeur (les accords restent alignés sur leurs syllabes). */}
      <PartitionAjustee lignes={lignes} afficher={afficher}>
        {lignes.map((l, i) => {
          if (l.type === "vide") return i === 0 || lignes[i - 1]?.type === "vide" || lignes[i - 1]?.type === "titre" ? null : <div key={i} className="h-2" aria-hidden="true" />;
          if (l.type === "titre") return <p key={i} className="mb-1 mt-3 font-sans text-xs font-extrabold uppercase tracking-[0.15em] text-[#c47f00] dark:text-[#F5B93A]" style={l.couleur ? { color: l.couleur } : undefined}>{l.texte}</p>;
          // 1.4.31 : les couleurs choisies dans l'éditeur s'affichent (paroles, accords, titres de partie).
          const partition = lignePartition(l.morceaux, afficher);
          // 1.4.34 : la ligne est faite de blocs (un mot avec ses notes au-dessus) ; si elle ne tient pas, elle
          // passe à la ligne entre deux mots, et chaque note reste au-dessus de sa lettre.
          const avecNotes = partition.accords.length > 0;
          return (
            <div key={i} className="mb-1.5 flex flex-wrap">
              {blocsPartition(partition).map((b, j) => {
                const rangee = [];
                let col = 0;
                b.accords.forEach((a, k) => {
                  if (a.col > col) rangee.push(" ".repeat(a.col - col));
                  rangee.push(
                    <button key={k} type="button" onClick={() => setChoisi(a.accord)} className="font-bold text-[#c47f00] hover:underline dark:text-[#FFD66E]" style={a.couleur ? { color: a.couleur } : undefined} aria-label={`Accord ${a.nom} : voir le doigté`}>{a.nom}</button>,
                  );
                  col = a.col + a.nom.length;
                });
                return (
                  <div key={j} className="whitespace-pre">
                    {avecNotes && <div>{rangee.length ? rangee : " "}</div>}
                    {partition.paroles && (
                      <div>
                        {b.couleurs
                          ? segmentsColores(b.texte, b.couleurs).map((sg, k) => (sg.couleur ? <span key={k} style={{ color: sg.couleur }}>{sg.texte}</span> : <React.Fragment key={k}>{sg.texte}</React.Fragment>))
                          : b.texte || " "}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </PartitionAjustee>
    </div>
  );
}

// Police à chasse fixe : un caractère ≈ 0,6 fois la taille du texte. Taille entre 9 et 15 px.
const LARGEUR_CAR = 0.6;
function PartitionAjustee({ lignes, afficher, children }) {
  const boite = useRef(null);
  const [largeur, setLargeur] = useState(0);
  const plusLongue = useMemo(() => {
    let max = 0;
    for (const l of lignes) {
      if (l.type !== "ligne") continue;
      const { accords, paroles } = lignePartition(l.morceaux, afficher);
      const finAccords = accords.reduce((m, a) => Math.max(m, a.col + a.nom.length), 0);
      max = Math.max(max, finAccords, String(paroles || "").length);
    }
    return max;
  }, [lignes, afficher]);
  useEffect(() => {
    const el = boite.current;
    if (!el) return undefined;
    const mesurer = () => setLargeur(el.clientWidth);
    mesurer();
    const RO = globalThis.ResizeObserver;
    if (!RO) {
      window.addEventListener("resize", mesurer);
      return () => window.removeEventListener("resize", mesurer);
    }
    const ro = new RO(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ideale = largeur > 0 && plusLongue > 0 ? Math.floor((largeur / (plusLongue * LARGEUR_CAR)) * 10) / 10 : 15;
  const taille = Math.max(9, Math.min(15, ideale));
  // Ligne trop longue même à 9 px (rare) : elle passe à la ligne entre deux mots (blocs, 1.4.34).
  return (
    <div ref={boite} className="overflow-hidden pb-1 font-mono leading-[1.4] text-foreground" style={{ fontSize: `${taille}px` }}>
      {children}
    </div>
  );
}
