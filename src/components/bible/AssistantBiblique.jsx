import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, BookMarked, BookOpen, ChevronRight, Hash, ShieldAlert, Sparkles, Star, ThumbsDown, ThumbsUp } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { loadLocalBibleRaw } from "@/lib/localBible";
import { openDictionary, searchWords, getDefinitions, fold } from "@/lib/dictionaryDb";
import { loadConcordance } from "@/lib/bibleConcordance";
import { indexerBible, repondre, rediger, devinerLangue, LANGUES_ASSISTANT, TEXTES, racine, cleSonore, sujetReserve, CONTROLE, trouverNote, trouverReference, concordancePour } from "@/lib/assistantBiblique";
import { BarreNuit, CadreNuit, LISERE, OR, OR_PALE, TitreNuit } from "@/components/bible/NuitDoree";

// 1.4.11 : assistant biblique hors connexion, gratuit, sans compte (Bible › Assistant biblique).
// Il cherche dans la Bible (FR : Louis Segond, EN : King James, ES : Reina-Valera 1909), le dictionnaire
// Westphal (français) et les réponses écrites par les responsables (collection AssistantNote, gardées sur
// le téléphone pour fonctionner sans connexion). Il cite ses sources et n'invente rien.

const CLE_NOTES = "chay_assistant_notes";
const CLE_LANGUE = "chay_assistant_langue";
const CLE_REGLAGES = "chay_assistant_reglages";
const CLE_ENVOIS = "chay_assistant_envois"; // questions et avis en attente (hors connexion)

// Questions sans fiche et avis 👍/👎 : envoyés au serveur (anonymes) ; sans connexion, gardés et renvoyés plus tard.
function envoyer(fonction, corps) {
  const file = [...lireLocal(CLE_ENVOIS, []), { fonction, corps }].slice(-50);
  ecrireLocal(CLE_ENVOIS, file);
  viderEnvois();
}
let envoiEnCours = false;
async function viderEnvois() {
  if (envoiEnCours || (typeof navigator !== "undefined" && navigator.onLine === false)) return;
  envoiEnCours = true;
  try {
    let file = lireLocal(CLE_ENVOIS, []);
    while (file.length) {
      const [premier, ...reste] = file;
      try {
        await base44.functions.invoke(premier.fonction, premier.corps);
      } catch (e) {
        if (!e?.status || e.status >= 500 || e.status === 429) break; // réseau ou serveur : on réessaiera
      }
      file = reste;
      ecrireLocal(CLE_ENVOIS, file);
    }
  } finally {
    envoiEnCours = false;
  }
}
if (typeof window !== "undefined") window.addEventListener("online", () => viderEnvois());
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
      // Plusieurs sens (ex. Grâce : sens esthétique, sens religieux) : celui qui parle le plus de Dieu et des
      // autres mots de la question, sinon le plus complet.
      const note = (d) => {
        const c = fold(d.contenu || "");
        return (c.match(/\b(dieu|seigneur|christ|jesus|eternel)\b/g) || []).length * 3 + mots.filter((x) => c.includes(x)).length * 2 + Math.min(String(d.contenu || "").length / 400, 3);
      };
      const d = [...defs].sort((a, b) => note(b) - note(a))[0];
      if (d) return { mot: trouve.mot, titre: d.titre, contenu: String(d.contenu || "").replace(/\s+/g, " ").trim() };
    }
  }
  return null;
}

const GUILLEMETS = { fr: ["« ", " »"], en: ["“", "”"], es: ["«", "»"] };

// 1.4.12 : la réponse s'écrit comme celle d'une IA : un instant de réflexion (trois points), puis les mots
// arrivent un à un ; les sources, l'avis et les suggestions apparaissent à la fin. Animé en JavaScript : se joue
// aussi quand les animations sont réduites. Toucher la réponse l'affiche en entier.
const REFLEXION_MS = 650;
const SIGNES_PAR_MS = 0.15; // environ 150 signes par seconde
const PENSE = { fr: "Je cherche dans la Bible…", en: "Searching the Bible…", es: "Buscando en la Biblia…" };

/** Écriture progressive : { phase: "pense" | "ecrit" | "fini", n (signes visibles), finir() }. */
function useEcriture(longueur, onAvance) {
  const [etat, setEtat] = useState({ phase: "pense", n: 0 });
  const suivre = useRef(onAvance);
  suivre.current = onAvance;
  useEffect(() => {
    let raf = 0;
    let debut = 0;
    const t = setTimeout(() => {
      const pas = (now) => {
        if (!debut) debut = now;
        const n = Math.min(longueur, Math.round((now - debut) * SIGNES_PAR_MS));
        setEtat((e) => (e.phase === "fini" ? e : { phase: n >= longueur ? "fini" : "ecrit", n }));
        suivre.current?.();
        if (n < longueur) raf = requestAnimationFrame(pas);
      };
      raf = requestAnimationFrame(pas);
    }, REFLEXION_MS);
    return () => { clearTimeout(t); cancelAnimationFrame(raf); };
  }, [longueur]);
  return { ...etat, finir: () => setEtat({ phase: "fini", n: longueur }) };
}

/** Coupe un texte après `budget` signes, à la fin du mot en cours (les mots arrivent entiers). */
function couper(texte, budget) {
  if (budget >= texte.length) return texte;
  const fin = texte.slice(budget).search(/\s/);
  return fin < 0 ? texte : texte.slice(0, budget + fin);
}

const longueurDe = (m) => (typeof m === "string" ? m.length : m.citation ? m.citation.length : 1);

/** Trois points dorés qui respirent (animation JavaScript). */
function Reflexion({ langue }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % 3), 280);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="flex gap-2.5" role="status" aria-label={PENSE[langue] || PENSE.fr}>
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05]">
        <Sparkles className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="flex items-center gap-2 rounded-[18px] rounded-tl-[4px] border bg-[#16110a]/95 px-3.5 py-3 text-[12.5px] text-[#f5e9d2]/70" style={{ borderColor: LISERE }}>
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((k) => (
            <span key={k} className="h-[7px] w-[7px] rounded-full transition-all duration-200" style={{ background: OR, opacity: k === i ? 1 : 0.3, transform: k === i ? "translateY(-2px)" : "none" }} />
          ))}
        </span>
        {PENSE[langue] || PENSE.fr}
      </div>
    </div>
  );
}

/** Apparition en douceur (Web Animations : jouée même quand les animations sont réduites). */
function Apparait({ children, className = "", style }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.animate?.([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: "ease-out" });
  }, []);
  return <div ref={ref} className={className} style={style}>{children}</div>;
}

const Curseur = () => <span aria-hidden="true" className="ml-0.5 inline-block h-[15px] w-[7px] translate-y-[2px] rounded-[2px]" style={{ background: OR }} />;
const VOIR_VERSETS = { fr: (n) => `Voir les versets trouvés (${n})`, en: (n) => `See the verses found (${n})`, es: (n) => `Ver los versículos encontrados (${n})` };
const SOURCES = { fr: "Sources", en: "Sources", es: "Fuentes" };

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

// 1.4.11 : la réponse est rédigée (rediger) : des phrases, des citations en italique et des renvois [1] vers
// les sources listées dessous (versets : touchez pour ouvrir la Bible).
// 👍 / 👎 sous chaque réponse (anonyme) ; 👎 propose d'expliquer ce qui n'allait pas.
function Avis({ r }) {
  const c = CONTROLE[r.langue] || CONTROLE.fr;
  const [choix, setChoix] = useState(null);
  const [mot, setMot] = useState("");
  const [fini, setFini] = useState(false);
  const corps = (avis, commentaire = "") => ({
    question: r.question, langue: r.langue, avis, commentaire,
    fiche: r.note?.question || "",
    resume: rediger(r, r.definition).paragraphes.flat().map((m) => (typeof m === "string" ? m : m.citation ? `« ${m.citation} »` : "")).join("").slice(0, 600),
  });
  if (fini) return <p className="pl-10 text-xs font-bold text-[#8a5d0e] dark:text-[#FFD66E]">{c.merci}</p>;
  return (
    <div className="space-y-2 pl-10">
      <div className="flex items-center gap-2 text-xs text-foreground/60 dark:text-[#f5e9d2]/60">
        {c.aide}
        {[["haut", ThumbsUp], ["bas", ThumbsDown]].map(([v, Icone]) => (
          <button
            key={v}
            type="button"
            aria-pressed={choix === v}
            aria-label={v === "haut" ? "👍" : "👎"}
            onClick={() => {
              setChoix(v);
              if (v === "haut") { envoyer("assistantAvis", corps("haut")); setFini(true); }
            }}
            className={`grid h-8 w-10 place-items-center rounded-full border border-[#d6aa5a]/50 ${choix === v ? "bg-[#e9c37a] text-[#2a1a05]" : "bg-card text-foreground dark:bg-white/5 dark:text-[#f5e9d2]"}`}
          >
            <Icone className="h-4 w-4" aria-hidden="true" />
          </button>
        ))}
      </div>
      {choix === "bas" && (
        <form
          onSubmit={(e) => { e.preventDefault(); envoyer("assistantAvis", corps("bas", mot)); setFini(true); }}
          className="flex gap-2"
        >
          <input value={mot} onChange={(e) => setMot(e.target.value)} maxLength={500} placeholder={c.pourquoi} aria-label={c.pourquoi}
            className="min-w-0 flex-1 rounded-full border border-[#d6aa5a]/50 bg-card px-3 py-2 text-sm text-foreground outline-none dark:bg-[#1c140b] dark:text-[#f5e9d2]" />
          <button type="submit" className="rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] px-3 text-xs font-black text-[#2a1a05]">{c.envoyer}</button>
        </form>
      )}
    </div>
  );
}

// Mode strict (pas de fiche validée) ou sujet réservé : message fixe des responsables.
function MessageControle({ r, onAvance }) {
  const c = CONTROLE[r.langue] || CONTROLE.fr;
  const reserve = r.mode === "reserve";
  const texte = reserve ? r.message || c.reserve : c.strict;
  const e = useEcriture(texte.length, onAvance);
  if (e.phase === "pense") return <Reflexion langue={r.langue} />;
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05]">
        {reserve ? <ShieldAlert className="h-4 w-4" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1 rounded-[18px] rounded-tl-[4px] border bg-[#16110a]/95 p-3.5 text-[14.5px] leading-relaxed text-[#f2e6cf]" style={{ borderColor: LISERE }}>
        <p className="mb-1.5 text-[10.5px] font-black uppercase tracking-[0.14em]" style={{ color: OR }}>{reserve ? c.reserveTitre : c.strictTitre}</p>
        <p className="whitespace-pre-line" onClick={e.finir}>{couper(texte, e.n)}{e.phase === "ecrit" && <Curseur />}</p>
      </div>
    </div>
  );
}

function Reponse({ r, t, onOuvrir, onDemander, onAvance }) {
  if (r.mode) return <MessageControle r={r} onAvance={onAvance} />;
  return <ReponseRedigee r={r} t={t} onOuvrir={onOuvrir} onDemander={onDemander} onAvance={onAvance} />;
}

function ReponseRedigee({ r, t, onOuvrir, onDemander, onAvance }) {
  const [tous, setTous] = useState(false);
  const { paragraphes, sources } = useMemo(() => rediger(r, r.definition), [r]);
  const longueur = useMemo(() => paragraphes.reduce((s, p) => s + p.reduce((x, m) => x + longueurDe(m), 0), 0), [paragraphes]);
  const e = useEcriture(longueur, onAvance);
  if (e.phase === "pense") return <Reflexion langue={r.langue} />;
  const fini = e.phase === "fini";
  // Ce qui est déjà écrit : les paragraphes et morceaux jusqu'à `e.n` signes.
  let reste = e.n;
  const visibles = [];
  for (const p of paragraphes) {
    if (reste <= 0) break;
    const morceaux = [];
    for (const m of p) {
      if (reste <= 0) break;
      const l = longueurDe(m);
      if (typeof m === "string") morceaux.push(couper(m, reste));
      else if (m.citation) morceaux.push({ citation: couper(m.citation, reste), entiere: reste >= l });
      else morceaux.push(m);
      reste -= l;
    }
    visibles.push(morceaux);
  }
  const [o, f] = GUILLEMETS[r.langue] || GUILLEMETS.fr;
  const ouvrirSource = (n) => {
    const src = sources.find((x) => x.n === n);
    if (src?.verset) onOuvrir(src.verset);
    else document.getElementById(`src-${r.question}-${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  return (
    <div className="space-y-2.5">
      <div className="flex gap-2.5">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05]">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
        <div onClick={fini ? undefined : e.finir} className="min-w-0 flex-1 space-y-2.5 rounded-[18px] rounded-tl-[4px] border bg-[#16110a]/95 p-3.5 text-[14.5px] leading-relaxed text-[#f2e6cf]" style={{ borderColor: LISERE }}>
          {visibles.map((p, i) => (
            <p key={i}>
              {p.map((m, j) =>
                typeof m === "string" ? (
                  <React.Fragment key={j}>{m}</React.Fragment>
                ) : m.citation ? (
                  <q key={j} className="font-serif italic text-[#fff3d6] [quotes:none]">{o}{m.citation}{m.entiere === false ? "" : f}</q>
                ) : (
                  <button
                    key={j}
                    type="button"
                    onClick={() => ouvrirSource(m.source)}
                    aria-label={`Source ${m.source}`}
                    className="relative -top-1.5 mx-0.5 rounded px-0.5 text-[10.5px] font-black"
                    style={{ color: OR }}
                  >
                    [{m.source}]
                  </button>
                ),
              )}
              {!fini && i === visibles.length - 1 && <Curseur />}
            </p>
          ))}
          {fini && sources.length > 0 && (
            <Apparait className="border-t pt-2.5" style={{ borderColor: LISERE }}>
              <p className="mb-1.5 text-[10.5px] font-black uppercase tracking-[0.14em]" style={{ color: OR }}>{SOURCES[r.langue] || SOURCES.fr}</p>
              <ol className="space-y-1">
                {sources.map((src) => (
                  <li key={src.n} id={`src-${r.question}-${src.n}`} className="flex items-start gap-2 text-[12.5px]">
                    <span className="shrink-0 font-black" style={{ color: OR }}>[{src.n}]</span>
                    {src.verset ? (
                      <button type="button" onClick={() => onOuvrir(src.verset)} className="flex items-center gap-1 text-left font-bold text-[#f5e9d2] underline decoration-[#d6aa5a]/60 underline-offset-2">
                        <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {src.libelle}
                      </button>
                    ) : (
                      <span className="flex items-center gap-1 font-bold text-[#f5e9d2]">
                        {src.type === "dico" ? <BookMarked className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : src.type === "concordance" ? <Hash className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Star className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        {src.libelle}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </Apparait>
          )}
        </div>
      </div>

      {fini && (
      <Apparait className="space-y-2.5">
      {r.versets.length > 2 && (
        <div className="pl-10">
          <button type="button" onClick={() => setTous((x) => !x)} className="flex items-center gap-1 text-xs font-extrabold text-[#8a5d0e] dark:text-[#FFD66E]">
            <ChevronRight className={`h-3.5 w-3.5 transition ${tous ? "rotate-90" : ""}`} aria-hidden="true" />
            {(VOIR_VERSETS[r.langue] || VOIR_VERSETS.fr)(r.total)}
          </button>
          {tous && (
            <div className="mt-2 rounded-[18px] border bg-[#16110a]/90 p-3.5" style={{ borderColor: LISERE }}>
              {r.versets.map((v) => <Verset key={`${v.livre}${v.chapitre}:${v.verset}`} v={v} />)}
              {r.total > r.versets.length && <p className="mt-2 text-xs font-extrabold" style={{ color: OR }}>{t.autres(r.total - r.versets.length)}</p>}
            </div>
          )}
        </div>
      )}

      <Avis r={r} />

      {r.suggestions.length > 0 && (
        <div className="pl-10">
          <p className="mb-1.5 mt-1 text-[11.5px] text-foreground/60 dark:text-[#f5e9d2]/60">{t.aussi}</p>
          <div className="flex flex-wrap gap-1.5">
            {r.suggestions.map((x) => (
              <button key={x} type="button" onClick={() => onDemander(x)} className="rounded-full border border-[#d6aa5a]/50 bg-card px-3 py-1.5 text-xs font-bold text-foreground dark:bg-white/5 dark:text-[#f5e9d2]">
                {x}
              </button>
            ))}
          </div>
        </div>
      )}
      </Apparait>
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
        // Seules les fiches PUBLIÉES servent à répondre (un admin voit aussi les brouillons : on les écarte).
        const n = rows
          .filter((x) => x.statut === "publie")
          .map(({ question, variantes, langue: l, reponse, versets }) => ({ question, variantes, langue: l, reponse, versets }));
        setNotes(n);
        ecrireLocal(CLE_NOTES, n);
      })
      .catch(() => {});
    return () => { actif = false; };
  }, []);

  // Réglages des admins (mode strict, Bible, dictionnaire, sujets réservés), gardés pour le hors-connexion.
  const [reglages, setReglages] = useState(() => lireLocal(CLE_REGLAGES, {}));
  useEffect(() => {
    let actif = true;
    base44.entities.AssistantReglage?.list?.("-updated_date", 1)
      .then((rows) => {
        if (!actif || !Array.isArray(rows)) return;
        const { strict, sans_bible, sans_dictionnaire, sujets, message_reserve } = rows[0] || {};
        const r = { strict: !!strict, sans_bible: !!sans_bible, sans_dictionnaire: !!sans_dictionnaire, sujets: sujets || "", message_reserve: message_reserve || "" };
        setReglages(r);
        ecrireLocal(CLE_REGLAGES, r);
      })
      .catch(() => {});
    viderEnvois();
    return () => { actif = false; };
  }, []);

  // La Bible de la langue choisie est préparée dès l'ouverture (première question plus rapide).
  useEffect(() => {
    indexDe(langue).catch(() => {});
    if (langue === "fr") loadConcordance("fr").catch(() => {}); // 1.4.12 : la concordance, source de l'assistant
    ecrireLocal(CLE_LANGUE, langue);
  }, [langue]);

  useEffect(() => { finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [fil]);
  // Pendant que la réponse s'écrit : on suit le texte, sauf si le membre fait défiler lui-même (il lit plus haut).
  const gesteRef = useRef(0);
  useEffect(() => {
    const geste = () => { gesteRef.current = Date.now(); };
    window.addEventListener("wheel", geste, { passive: true });
    window.addEventListener("touchmove", geste, { passive: true });
    return () => { window.removeEventListener("wheel", geste); window.removeEventListener("touchmove", geste); };
  }, []);
  const suivreFin = useCallback(() => {
    if (Date.now() - gesteRef.current < 2500) return;
    finRef.current?.scrollIntoView({ block: "end" });
  }, []);

  const demander = async (texte) => {
    const question = String(texte || "").trim().slice(0, 300);
    if (!question) return;
    setSaisie("");
    const id = `${Date.now()}`;
    const l = langue;
    setFil((f) => [...f, { id, question, langue: l, r: null }]);
    try {
      // 1. Contrôle des admins : sujet réservé, puis mode strict (seulement les fiches publiées).
      const note = trouverNote(notes, question, l);
      const reserve = sujetReserve(question, reglages.sujets);
      if (reserve && !note) {
        setFil((f) => f.map((x) => (x.id === id ? { ...x, r: { mode: "reserve", question, langue: l, message: reglages.message_reserve } } : x)));
        envoyer("assistantQuestion", { question, langue: l });
        return;
      }
      if (!note && (reglages.strict || (reglages.sans_bible && !trouverReference(question)))) {
        setFil((f) => f.map((x) => (x.id === id ? { ...x, r: { mode: "strict", question, langue: l } } : x)));
        envoyer("assistantQuestion", { question, langue: l });
        return;
      }
      // 2. Réponse rédigée : fiche de l'Église, puis la Bible et le dictionnaire si les admins le permettent.
      const index = reglages.sans_bible ? await indexDe(l).then((i) => (note ? i : [])) : await indexDe(l);
      const r = repondre({ question, langue: l, index, notes });
      if (reglages.sans_bible) { r.versets = []; r.total = 0; r.comparaison = null; r.suggestions = []; }
      r.definition = l === "fr" && !r.passage.length && !reglages.sans_dictionnaire ? await definitionPour(r.mots).catch(() => null) : null;
      // 1.4.12 : compte exact des mots dans la concordance (Louis Segond), cité parmi les sources.
      if (l === "fr" && !r.passage.length && !reglages.sans_bible && (r.total > 0 || r.comparaison)) {
        const conc = await loadConcordance("fr").catch(() => null);
        r.concordance = conc ? concordancePour(conc, r.comparaison ? r.comparaison.termes.map((c) => c.mot) : r.mots) : null;
      }
      setFil((f) => f.map((x) => (x.id === id ? { ...x, r } : x)));
      // Pas de fiche (et pas une simple référence) : la question part aux admins pour qu'ils l'ajoutent.
      if (!r.note && !r.reference) envoyer("assistantQuestion", { question, langue: l });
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
                onAvance={suivreFin}
                onOuvrir={(v) => onOpenVerse?.("fr", { bookId: v.livre, chapter: v.chapitre, verse: v.verset })}
              />
            ) : (
              <Reflexion langue={x.langue} />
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
