// 1.4.34 : Admin › Paroles › « Placer les notes ». On touche le mot (puis, si besoin, la lettre) et on choisit la
// note : elle est accrochée à cette lettre et enregistrée entre crochets juste avant elle (« [G#]lieu »). Elle reste
// donc au-dessus du bon mot quelle que soit la police, la taille du texte ou la largeur de l'écran. Les lignes de
// notes déjà écrites au-dessus des paroles sont converties à l'ouverture ; l'admin vérifie l'aperçu et corrige.
import React, { useEffect, useMemo, useState } from "react";
import { Copy, Music, Plus, Trash2, Undo2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import AccordsParole from "@/components/media/AccordsParole";
import RichTextEditorParoles from "@/components/media/RichTextEditor";
import { estInstrumentale, htmlDepuisModele, ligneInstrumentale, modeleAccords, motsLigne, noteValide, notesDeLigne } from "@/lib/accords";

const TITRES_INSTRU = ["Intro", "Pont", "Solo", "Fin"];

const RACINES = {
  en: ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"],
  fr: ["Do", "Do#", "Ré", "Mib", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "Sib", "Si"],
};
const QUALITES = [
  { id: "", label: "Majeur" },
  { id: "m", label: "m" },
  { id: "7", label: "7" },
  { id: "m7", label: "m7" },
  { id: "maj7", label: "maj7" },
  { id: "sus4", label: "sus4" },
  { id: "dim", label: "dim" },
];

export default function EditeurAccords({ open, onOpenChange, value, onChange, tonalite }) {
  const [lignes, setLignes] = useState([]);
  const [sel, setSel] = useState(null); // { ligne, mot: { debut, fin, texte }, pos }
  const [notation, setNotation] = useState("en");
  const [qualite, setQualite] = useState("");
  const [autre, setAutre] = useState("");
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    if (!open) return;
    setLignes(modeleAccords(value || ""));
    setSel(null);
    setAutre("");
    setErreur("");
  }, [open, value]);

  const html = useMemo(() => htmlDepuisModele(lignes), [lignes]);

  const choisirMot = (ligne, mot) => {
    const l = lignes[ligne];
    // Une note déjà posée dans le mot : on la sélectionne ; sinon la première lettre.
    let pos = mot.debut;
    for (let k = mot.debut; k <= mot.fin; k++) if (l.accords[k]) { pos = k; break; }
    setSel({ ligne, mot, pos });
    setErreur("");
  };

  // 1.4.34 : ligne instrumentale : chaque note touchée s'ajoute à la suite, avec un écart régulier.
  const changerInstru = (ligne, f) => setLignes((ls) => ls.map((l, i) => (i === ligne ? ligneInstrumentale(f(notesDeLigne(l))) : l)));
  const ajouterInstru = () => {
    const apres = sel ? sel.ligne + 1 : lignes.length;
    setLignes((ls) => [...ls.slice(0, apres), { type: "titre", texte: "Intro", couleur: null }, ligneInstrumentale([]), ...ls.slice(apres)]);
    setSel({ ligne: apres + 1, instru: true });
    setErreur("");
  };
  const titreInstru = (texte) => {
    if (!sel?.instru) return;
    const avant = lignes[sel.ligne - 1];
    if (avant?.type === "titre") {
      if (texte) setLignes((ls) => ls.map((l, i) => (i === sel.ligne - 1 ? { ...l, texte } : l)));
      else { setLignes((ls) => ls.filter((_, i) => i !== sel.ligne - 1)); setSel({ ligne: sel.ligne - 1, instru: true }); }
    } else if (texte) {
      setLignes((ls) => [...ls.slice(0, sel.ligne), { type: "titre", texte, couleur: null }, ...ls.slice(sel.ligne)]);
      setSel({ ligne: sel.ligne + 1, instru: true });
    }
  };
  const repeterInstru = () => {
    if (!sel?.instru) return;
    changerInstru(sel.ligne, (n) => [...n, ...n]);
  };
  const supprimerInstru = () => {
    if (!sel?.instru) return;
    const avant = lignes[sel.ligne - 1];
    const debut = avant?.type === "titre" ? sel.ligne - 1 : sel.ligne;
    setLignes((ls) => ls.filter((_, i) => i < debut || i > sel.ligne));
    setSel(null);
  };

  const poser = (accord) => {
    if (!sel) { setErreur("Touchez d'abord un mot."); return; }
    if (sel.instru) {
      if (accord) changerInstru(sel.ligne, (n) => [...n, accord]);
      else changerInstru(sel.ligne, (n) => n.slice(0, -1));
      setErreur("");
      return;
    }
    setLignes((ls) => ls.map((l, i) => {
      if (i !== sel.ligne) return l;
      const accords = { ...l.accords };
      if (accord) accords[sel.pos] = { accord, couleur: accords[sel.pos]?.couleur || null };
      else delete accords[sel.pos];
      return { ...l, accords };
    }));
    setErreur("");
  };

  const poserAutre = () => {
    const n = noteValide(autre);
    if (!n) { setErreur("Ce n'est pas une note reconnue (ex. G#, Lam7, Ré/Fa#)."); return; }
    poser(n);
    setAutre("");
  };

  const enregistrer = () => {
    // Ligne instrumentale restée vide : retirée, avec son titre.
    const vide = (l) => l?.type === "ligne" && !String(l.texte || "").trim() && !Object.keys(l.accords || {}).length;
    const propres = lignes.filter((l, i) => !vide(l) && !(l.type === "titre" && vide(lignes[i + 1])));
    onChange(htmlDepuisModele(propres));
    onOpenChange(false);
  };

  const ligneSel = sel ? lignes[sel.ligne] : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-2xl rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Music className="h-5 w-5 text-primary" /> Placer les notes</DialogTitle>
          <DialogDescription>Touchez le mot où tombe la note, puis la note. Elle restera au-dessus de ce mot.</DialogDescription>
        </DialogHeader>

        {lignes.length === 0 ? (
          <p className="text-sm text-foreground/70">Écrivez d'abord les paroles dans le champ « Paroles avec accords », puis revenez ici.</p>
        ) : (
          <div className="max-h-[38vh] overflow-y-auto rounded-2xl border border-border p-3 font-mono text-[15px] leading-tight">
            {lignes.map((l, i) => {
              if (l.type === "vide") return <div key={i} className="h-3" aria-hidden="true" />;
              if (l.type === "titre") return <p key={i} className="mb-1 mt-2 font-sans text-xs font-extrabold uppercase tracking-widest text-[#c47f00]">{l.texte}</p>;
              if (estInstrumentale(l) || (sel?.instru && sel.ligne === i)) {
                const actif = sel?.instru && sel.ligne === i;
                const notes = notesDeLigne(l);
                return (
                  <button key={i} type="button" onClick={() => { setSel({ ligne: i, instru: true }); setErreur(""); }} aria-pressed={Boolean(actif)}
                    className={`mb-2 flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-2 py-1 text-left ${actif ? "border-primary bg-primary/10" : "border-dashed border-border"}`}>
                    <span className="font-sans text-[11px] font-bold text-foreground/60">Instrumental</span>
                    {notes.length ? notes.map((n, k) => <span key={k} className="text-[14px] font-bold text-[#c47f00]">{n}</span>) : <span className="font-sans text-xs text-foreground/60">Touchez les notes ci-dessous…</span>}
                  </button>
                );
              }
              return (
                <div key={i} className="mb-2 flex flex-wrap gap-x-1.5 gap-y-1">
                  {motsLigne(l).map((m) => {
                    const actif = sel && sel.ligne === i && sel.mot.debut === m.debut;
                    const notes = [];
                    for (let k = m.debut; k <= m.fin; k++) if (l.accords[k] && (k < m.fin || m.debut === m.fin)) notes.push([k - m.debut, l.accords[k].accord]);
                    let rangee = "";
                    for (const [c, a] of notes) { if (c > rangee.length) rangee += " ".repeat(c - rangee.length); rangee += `${a} `; }
                    return (
                      <button
                        key={m.debut}
                        type="button"
                        onClick={() => choisirMot(i, m)}
                        aria-pressed={Boolean(actif)}
                        className={`flex flex-col items-start rounded-lg border px-1 py-0.5 text-left ${actif ? "border-primary bg-primary/10" : "border-dashed border-transparent hover:border-border"}`}
                      >
                        <span className="min-h-[1.1em] whitespace-pre text-[13px] font-bold text-[#c47f00]">{rangee.trimEnd() || " "}</span>
                        <span className="whitespace-pre">{m.texte || "↵"}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={ajouterInstru} className="rounded-full font-bold">
            <Plus className="mr-1 h-4 w-4" /> Ligne instrumentale{sel ? " (après la ligne choisie)" : ""}
          </Button>
        </div>

        {sel?.instru && (
          <div className="space-y-2 rounded-2xl border border-border p-3">
            <p className="text-xs font-bold text-foreground/70">Ligne instrumentale : touchez les notes dans l'ordre, elles s'ajoutent à la suite.</p>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-foreground/70">Titre :</span>
              {TITRES_INSTRU.map((t) => {
                const actuel = lignes[sel.ligne - 1]?.type === "titre" ? lignes[sel.ligne - 1].texte : "";
                return <button key={t} type="button" onClick={() => titreInstru(t)} aria-pressed={actuel === t} className={`rounded-full border px-3 py-1 text-xs font-bold ${actuel === t ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{t}</button>;
              })}
              <button type="button" onClick={() => titreInstru("")} className="rounded-full border border-border px-3 py-1 text-xs font-bold">Sans titre</button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => poser(null)}><Undo2 className="mr-1 h-4 w-4" /> Retirer la dernière</Button>
              <Button type="button" variant="outline" size="sm" onClick={repeterInstru}><Copy className="mr-1 h-4 w-4" /> × 2</Button>
              <Button type="button" variant="outline" size="sm" onClick={supprimerInstru} className="text-destructive"><Trash2 className="mr-1 h-4 w-4" /> Supprimer la ligne</Button>
            </div>
          </div>
        )}

        {ligneSel && !sel.instru && sel.mot.fin - sel.mot.debut > 1 && (
          <div className="space-y-1">
            <p className="text-xs font-bold text-foreground/70">Sur quelle lettre ? (pour une syllabe au milieu du mot)</p>
            <div className="flex flex-wrap gap-1 font-mono">
              {[...sel.mot.texte].map((car, k) => {
                const pos = sel.mot.debut + k;
                return (
                  <button key={pos} type="button" onClick={() => setSel({ ...sel, pos })} aria-pressed={sel.pos === pos}
                    className={`min-w-[2rem] rounded-lg border px-2 py-1 text-sm ${sel.pos === pos ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                    {car}
                    {ligneSel.accords[pos] ? <span className="ml-1 text-[10px] font-bold">{ligneSel.accords[pos].accord}</span> : null}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-sm text-foreground/80" aria-live="polite">
            {sel?.instru ? "Ajoutez la note suivante de la ligne instrumentale :" : sel ? <>Note au-dessus de « <b>{sel.mot.texte.trim() || "fin de ligne"}</b> »{ligneSel?.accords[sel.pos] ? <> : actuellement <b>{ligneSel.accords[sel.pos].accord}</b></> : null}</> : "Touchez un mot."}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            {QUALITES.map((q) => (
              <button key={q.id || "maj"} type="button" onClick={() => setQualite(q.id)} aria-pressed={qualite === q.id}
                className={`rounded-full border px-3 py-1 text-xs font-bold ${qualite === q.id ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>{q.label}</button>
            ))}
            <button type="button" onClick={() => setNotation(notation === "en" ? "fr" : "en")} className="ml-auto rounded-full border border-border px-3 py-1 text-xs font-bold">
              {notation === "en" ? "C D E → Do Ré Mi" : "Do Ré Mi → C D E"}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 font-mono">
            {RACINES[notation].map((r) => (
              <button key={r} type="button" onClick={() => poser(`${r}${qualite}`)} className="min-w-[3rem] rounded-xl border border-border px-2 py-2 text-sm font-bold hover:border-primary">{r}{qualite}</button>
            ))}
            <button type="button" onClick={() => poser(null)} className="flex items-center gap-1 rounded-xl border border-destructive/40 px-3 py-2 text-sm font-bold text-destructive"><Trash2 className="h-4 w-4" /> Retirer</button>
          </div>
          <div className="flex gap-2">
            <label htmlFor="note-autre" className="sr-only">Autre note</label>
            <input id="note-autre" value={autre} onChange={(e) => { setAutre(e.target.value); setErreur(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); poserAutre(); } }}
              placeholder="Autre note (ex. Ré/Fa#, Asus2)" aria-describedby="note-erreur" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            <Button type="button" variant="outline" onClick={poserAutre}>Placer</Button>
          </div>
          <p id="note-erreur" className="min-h-[1rem] text-xs text-destructive" aria-live="polite">{erreur}</p>
        </div>

        {lignes.length > 0 && (
          <div className="rounded-2xl border border-border p-3">
            <p className="mb-2 text-xs font-bold text-foreground/70">Aperçu dans l'app</p>
            <AccordsParole texte={{ accords: html, tonalite }} />
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button type="button" onClick={enregistrer} disabled={lignes.length === 0}>Enregistrer les notes</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Champ « Paroles avec accords » de l'admin : l'éditeur riche, et le bouton « Placer les notes ». */
export function ChampAccords({ value, onChange, tonalite }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" onClick={() => setOuvert(true)} className="rounded-full font-bold">
        <Music className="mr-1.5 h-4 w-4" /> Placer les notes au-dessus des mots
      </Button>
      <RichTextEditorParoles value={value} onChange={onChange} />
      <EditeurAccords open={ouvert} onOpenChange={setOuvert} value={value} onChange={onChange} tonalite={tonalite} />
    </div>
  );
}
