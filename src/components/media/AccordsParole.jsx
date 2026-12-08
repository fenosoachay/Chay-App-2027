import React, { useMemo, useState } from "react";
import { FileText, Minus, Plus, X } from "lucide-react";
import { NOTATIONS, doigteGuitare, ecrireAccord, lireChordPro, lireTonalite, notesAccord } from "@/lib/accords";

// 1.4.15 : notes pour les musiciens. Accords au-dessus des syllabes, notation au choix, transposition,
// capo, et doigté guitare / clavier en touchant un accord. Préférences gardées sur l'appareil, hors ligne.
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
  const [demi, setDemi] = useState(0);
  const [capo, setCapo] = useState(() => Math.max(0, Math.min(11, Number(texte.capo) || 0)));
  const [choisi, setChoisi] = useState(null);
  const lignes = useMemo(() => lireChordPro(texte.accords), [texte.accords]);
  const ton = lireTonalite(texte.tonalite);
  const tonique = ton ? (ton.mineur ? ton.pc + 3 : ton.pc) + demi : 0;
  const notation = prefs.notation;
  // Avec un capo, le guitariste joue des formes plus basses de « capo » demi-tons.
  const decal = demi - capo;
  const afficher = (a) => ecrireAccord(a, { demi: decal, notation, tonique: tonique - capo });
  const changerNotation = (n) => { const p = { ...prefs, notation: n }; setPrefs(p); garder(p); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-muted/40 p-3 text-sm">
        {texte.tonalite && <span className="rounded-full bg-background px-3 py-1 font-bold">Tonalité : {ecrireAccord(texte.tonalite.replace(/\s+/g, ""), { demi, notation: notation === "solfa" ? "fr" : notation })}</span>}
        {Number(texte.tempo) > 0 && <span className="rounded-full bg-background px-3 py-1 font-bold">♩ = {Number(texte.tempo)}</span>}
        <span className="inline-flex items-center gap-1 rounded-full bg-background px-1 py-0.5" aria-label="Transposer">
          <button type="button" onClick={() => setDemi((d) => Math.max(-11, d - 1))} aria-label="Descendre d'un demi-ton" className="grid h-7 w-7 place-items-center rounded-full hover:bg-muted"><Minus className="h-4 w-4" /></button>
          <span className="min-w-[4.5rem] text-center font-bold">{demi === 0 ? "Ton d'origine" : `${demi > 0 ? "+" : ""}${demi} demi-ton${Math.abs(demi) > 1 ? "s" : ""}`}</span>
          <button type="button" onClick={() => setDemi((d) => Math.min(11, d + 1))} aria-label="Monter d'un demi-ton" className="grid h-7 w-7 place-items-center rounded-full hover:bg-muted"><Plus className="h-4 w-4" /></button>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-background px-1 py-0.5" aria-label="Capo">
          <button type="button" onClick={() => setCapo((c) => Math.max(0, c - 1))} aria-label="Capo plus bas" className="grid h-7 w-7 place-items-center rounded-full hover:bg-muted"><Minus className="h-4 w-4" /></button>
          <span className="min-w-[3.5rem] text-center font-bold">{capo ? `Capo ${capo}` : "Sans capo"}</span>
          <button type="button" onClick={() => setCapo((c) => Math.min(11, c + 1))} aria-label="Capo plus haut" className="grid h-7 w-7 place-items-center rounded-full hover:bg-muted"><Plus className="h-4 w-4" /></button>
        </span>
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
          <button type="button" onClick={() => setChoisi(null)} aria-label="Fermer le doigté" className="ml-auto grid h-8 w-8 place-items-center rounded-full hover:bg-black/10"><X className="h-4 w-4" /></button>
        </div>
      )}

      <div className="text-[1.05rem] leading-snug text-foreground">
        {lignes.map((l, i) => {
          if (l.type === "vide") return <div key={i} className="h-4" />;
          if (l.type === "titre") return <p key={i} className="mt-3 text-sm font-extrabold uppercase tracking-wide text-primary">{l.texte}</p>;
          return (
            <div key={i} className="flex flex-wrap items-end">
              {l.morceaux.map((m, j) => (
                <span key={j} className="inline-flex flex-col whitespace-pre">
                  {m.accord ? (
                    <button type="button" onClick={() => setChoisi(m.accord)} className="self-start pr-1.5 text-left text-sm font-extrabold text-[#c47f00] dark:text-[#FFD66E]" aria-label={`Accord ${afficher(m.accord)} : voir le doigté`}>{afficher(m.accord)}</button>
                  ) : l.morceaux.some((x) => x.accord) ? <span className="text-sm">&nbsp;</span> : null}
                  <span>{m.texte || " "}</span>
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
