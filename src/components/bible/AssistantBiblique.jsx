import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, BookMarked, BookOpen, ChevronRight, Loader2, Sparkles, Star } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { loadLocalBibleRaw } from "@/lib/localBible";
import { openDictionary, searchWords, getDefinitions, fold } from "@/lib/dictionaryDb";
import { indexerBible, repondre, devinerLangue, LANGUES_ASSISTANT, TEXTES, racine, cleSonore } from "@/lib/assistantBiblique";
import { BarreNuit, CadreNuit, LISERE, OR, OR_PALE, TitreNuit } from "@/components/bible/NuitDoree";

// 1.4.11 : assistant biblique hors connexion, gratuit, sans compte (Bible › Assistant biblique).
// Il cherche dans la Bible (FR : Louis Segond, EN : King James, ES : Reina-Valera 1909), le dictionnaire
// Westphal (français) et les réponses écrites par les responsables (collection AssistantNote, gardées sur
// le téléphone pour fonctionner sans connexion). Il cite ses sources et n'invente rien.

const CLE_NOTES = "chay_assistant_notes";
const CLE_LANGUE = "chay_assistant_langue";
const lireLocal = (cle, defaut) => {
  try {
    const v = localStorage.getItem(cle);
    return v ? JSON.parse(v) : defaut;
  } catch {
    return defaut;
  }
};
const ecrireLocal = (cle, v) => {
  try {
    localStorage.setItem(cle, JSON.stringify(v));
  } catch {
    /* stockage indisponible : sans effet */
  }
};

const indexes = {}; // langue → Promise<index>
function indexDe(langue) {
  if (!indexes[langue]) {
    indexes[langue] = loadLocalBibleRaw(langue).then(indexerBible).catch((e) => {
      delete indexes[langue];
      throw e;
    });
  }
  return indexes[langue];
}

/** Définition Westphal du premier mot-clé qui est une entrée du dictionnaire (français seulement). */
async function definitionPour(mots) {
  if (!mots.length) return null;
  const db = await openDictionary();
  for (const m of mots) {
    const cibles = new Set([m, racine(m)]);
    // Même mot, ou même nom écrit autrement (Melchisédek / Melchisédec).
    const trouve =
      searchWords(db, m, 8).find((w) => cibles.has(fold(w.mot)) || cibles.has(racine(fold(w.mot)))) ||
      searchWords(db, m.slice(0, 4), 60).find((w) => cleSonore(w.mot) === cleSonore(m));
    if (trouve) {
      const defs = getDefinitions(db, trouve.mot);
      if (defs.length) return { mot: trouve.mot, titre: defs[0].titre, contenu: String(defs[0].contenu || "").replace(/\s+/g, " ").trim() };
    }
  }
  return null;
}

function Carte({ icone: Icone, titre, children }) {
  return (
    <section className="rounded-[18px] border bg-[#16110a]/90 p-3.5" style={{ borderColor: LISERE }}>
      <h3 className="mb-2 flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-[0.14em]" style={{ color: OR }}>
        <Icone className="h-3.5 w-3.5" aria-hidden="true" /> {titre}
      </h3>
      {children}
    </section>
  );
}

function Verset({ v }) {
  return (
    <blockquote className="mt-2 border-l-[3px] py-1 pl-2.5 first:mt-0" style={{ borderColor: OR }}>
      <cite className="mb-0.5 block text-[11.5px] font-extrabold not-italic" style={{ color: OR }}>
        {v.nomLivre} {v.chapitre}:{v.verset}
      </cite>
      <p className="font-serif text-[14px] leading-relaxed text-[#f2e6cf]">{v.texte}</p>
    </blockquote>
  );
}

function Reponse({ r, t, onOuvrir, onDemander }) {
  const [tous, setTous] = useState(false);
  const [defOuverte, setDefOuverte] = useState(false);
  const rien = !r.note && !r.passage.length && !r.versets.length && !r.definition;
  const visibles = tous ? r.versets : r.versets.slice(0, 2);
  const premier = r.passage[0] || r.versetsNote[0] || r.versets[0];
  return (
    <div className="space-y-2.5">
      {rien && <p className="rounded-[18px] border bg-[#16110a]/90 p-3.5 text-sm text-[#f2e6cf]" style={{ borderColor: LISERE }}>{t.rien}</p>}
      {r.note && (
        <Carte icone={Star} titre={t.eglise}>
          <p className="whitespace-pre-line text-[14px] leading-relaxed text-[#f2e6cf]">{r.note.reponse}</p>
          {r.versetsNote.length > 0 && <div className="mt-2">{r.versetsNote.map((v) => <Verset key={`n${v.livre}${v.chapitre}:${v.verset}`} v={v} />)}</div>}
        </Carte>
      )}
      {r.passage.length > 0 && (
        <Carte icone={BookOpen} titre={t.passage}>
          {r.passage.map((v) => <Verset key={`p${v.verset}`} v={v} />)}
        </Carte>
      )}
      {r.versets.length > 0 && (
        <Carte icone={BookOpen} titre={t.versets}>
          {visibles.map((v) => <Verset key={`${v.livre}${v.chapitre}:${v.verset}`} v={v} />)}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-extrabold" style={{ color: OR }}>
            {!tous && r.versets.length > 2 && (
              <button type="button" onClick={() => setTous(true)} className="hover:underline">{t.autres(r.versets.length - 2)}</button>
            )}
            {tous && r.total > r.versets.length && <span className="text-white/55">{t.autres(r.total - r.versets.length)}</span>}
          </div>
        </Carte>
      )}
      {r.definition && (
        <Carte icone={BookMarked} titre={t.dictionnaire}>
          <p className={`text-[14px] leading-relaxed text-[#f2e6cf] ${defOuverte ? "" : "line-clamp-4"}`}>
            <strong className="font-extrabold">{r.definition.titre} : </strong>
            {r.definition.contenu}
          </p>
          <button type="button" onClick={() => setDefOuverte((x) => !x)} className="mt-1 text-xs font-extrabold hover:underline" style={{ color: OR }}>
            {defOuverte ? t.moins : t.suite}
          </button>
        </Carte>
      )}
      {premier && (
        <button
          type="button"
          onClick={() => onOuvrir(premier)}
          className="flex w-full items-center justify-between rounded-full border border-[#d6aa5a]/60 bg-card px-4 py-2.5 text-sm font-extrabold text-[#8a5d0e] dark:bg-transparent dark:text-[#FFD66E]"
        >
          {t.ouvrir} · {premier.nomLivre} {premier.chapitre}:{premier.verset}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
      {r.suggestions.length > 0 && (
        <div>
          <p className="mb-1.5 mt-1 text-center text-[11.5px] text-foreground/60 dark:text-[#f5e9d2]/60">{t.aussi}</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {r.suggestions.map((s) => (
              <button key={s} type="button" onClick={() => onDemander(s)} className="rounded-full border border-[#d6aa5a]/50 bg-card px-3 py-1.5 text-xs font-bold text-foreground dark:bg-white/5 dark:text-[#f5e9d2]">
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AssistantBiblique({ onBack, onOpenVerse }) {
  const [langue, setLangue] = useState(() => {
    const l = lireLocal(CLE_LANGUE, "fr");
    return LANGUES_ASSISTANT.includes(l) ? l : "fr";
  });
  const [notes, setNotes] = useState(() => lireLocal(CLE_NOTES, []));
  const [fil, setFil] = useState([]); // [{ id, question, langue, r | null, erreur }]
  const [saisie, setSaisie] = useState("");
  const finRef = useRef(null);
  const t = TEXTES[langue];

  // Réponses des responsables : mises à jour quand on est en ligne, gardées pour le hors-connexion.
  useEffect(() => {
    let actif = true;
    base44.entities.AssistantNote?.list?.("order", 500)
      .then((rows) => {
        if (!actif || !Array.isArray(rows)) return;
        const n = rows.map(({ question, variantes, langue: l, reponse, versets }) => ({ question, variantes, langue: l, reponse, versets }));
        setNotes(n);
        ecrireLocal(CLE_NOTES, n);
      })
      .catch(() => {});
    return () => { actif = false; };
  }, []);

  // La Bible de la langue choisie est préparée dès l'ouverture (première question plus rapide).
  useEffect(() => { indexDe(langue).catch(() => {}); ecrireLocal(CLE_LANGUE, langue); }, [langue]);

  useEffect(() => { finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [fil]);

  const demander = async (texte) => {
    const question = String(texte || "").trim().slice(0, 300);
    if (!question) return;
    setSaisie("");
    const id = `${Date.now()}`;
    const l = langue;
    setFil((f) => [...f, { id, question, langue: l, r: null }]);
    try {
      const index = await indexDe(l);
      const r = repondre({ question, langue: l, index, notes });
      if (l === "fr" && !r.passage.length) r.definition = await definitionPour(r.mots).catch(() => null);
      setFil((f) => f.map((x) => (x.id === id ? { ...x, r } : x)));
    } catch {
      setFil((f) => f.map((x) => (x.id === id ? { ...x, erreur: true } : x)));
    }
  };

  const proposeLangue = useMemo(() => {
    const d = devinerLangue(saisie);
    return d && d !== langue ? d : null;
  }, [saisie, langue]);

  return (
    <CadreNuit className="flex min-h-[calc(100dvh-9rem)] flex-col">
      <BarreNuit
        onBack={onBack}
        droite={
          <div className="relative flex gap-1" role="group" aria-label="Langue">
            {LANGUES_ASSISTANT.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={l === langue}
                onClick={() => setLangue(l)}
                className="rounded-full border px-2.5 py-1 text-[11px] font-black uppercase"
                style={l === langue ? { background: OR, color: "#2a1a05", borderColor: OR } : { borderColor: LISERE, color: OR_PALE }}
              >
                {l}
              </button>
            ))}
          </div>
        }
      >
        <TitreNuit sousTitre={t.sousTitre}>{t.titre}</TitreNuit>
      </BarreNuit>

      <div className="flex-1 space-y-4 px-3 pb-28 pt-4">
        {fil.length === 0 && (
          <div className="space-y-3 pt-2 text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05] shadow-[0_0_24px_rgba(233,195,122,0.35)]">
              <Sparkles className="h-7 w-7" aria-hidden="true" />
            </span>
            <p className="mx-auto max-w-sm text-sm leading-relaxed text-foreground/75 dark:text-[#f5e9d2]/80">{t.accueil}</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {t.exemples.map((x) => (
                <button key={x} type="button" onClick={() => demander(x)} className="rounded-full border border-[#d6aa5a]/50 bg-card px-3 py-1.5 text-xs font-bold text-foreground dark:bg-white/5 dark:text-[#f5e9d2]">
                  {x}
                </button>
              ))}
            </div>
          </div>
        )}
        {fil.map((x) => (
          <div key={x.id} className="space-y-2.5">
            <p className="ml-auto w-fit max-w-[85%] rounded-[16px] rounded-br-[4px] border bg-[#2a1f12] px-3.5 py-2.5 text-[14.5px] text-[#f5e9d2]" style={{ borderColor: LISERE }}>
              {x.question}
            </p>
            {x.erreur ? (
              <p className="text-sm text-destructive dark:text-[#ff9aa8]">{TEXTES[x.langue].rien}</p>
            ) : x.r ? (
              <Reponse
                r={x.r}
                t={TEXTES[x.langue]}
                onDemander={demander}
                onOuvrir={(v) => onOpenVerse?.("fr", { bookId: v.livre, chapter: v.chapitre, verse: v.verset })}
              />
            ) : (
              <p className="flex items-center gap-2 text-sm text-foreground/70 dark:text-[#f5e9d2]/70">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {TEXTES[x.langue].chargement}
              </p>
            )}
          </div>
        ))}
        {fil.length > 0 && <p className="pt-2 text-center text-[11px] text-foreground/50 dark:text-[#f5e9d2]/45">{t.note}</p>}
        <div ref={finRef} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); demander(saisie); }}
        className="sticky bottom-[calc(5.5rem+var(--sa-bottom,0px))] z-20 mx-3 mb-3"
      >
        {proposeLangue && (
          <button type="button" onClick={() => setLangue(proposeLangue)} className="mb-1.5 ml-3 rounded-full px-2.5 py-1 text-[11px] font-black uppercase" style={{ background: OR, color: "#2a1a05" }}>
            → {proposeLangue}
          </button>
        )}
        <div className="flex items-center gap-2 rounded-full border bg-[#1c140b] py-1.5 pl-4 pr-1.5 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.8)]" style={{ borderColor: "rgba(214,170,90,0.55)" }}>
          <input
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder={t.placeholder}
            aria-label={t.placeholder}
            maxLength={300}
            enterKeyHint="send"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[#f5e9d2] outline-none placeholder:text-[#f5e9d2]/45"
          />
          <button
            type="submit"
            disabled={!saisie.trim()}
            aria-label="Envoyer"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05] disabled:opacity-40"
          >
            <ArrowUp className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </CadreNuit>
  );
}
