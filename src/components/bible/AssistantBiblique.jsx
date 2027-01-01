import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowUp, BookMarked, BookOpen, ChevronRight, Copy, Film, Gamepad2, Gift, HandHeart, Hash, Headphones, LifeBuoy, Megaphone, MessageCircle, Music, Newspaper, Search, Share2, ShieldAlert, Sparkles, Square, Star, StickyNote, ThumbsDown, ThumbsUp, Users, Volume2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { loadLocalBibleRaw } from "@/lib/localBible";
import { openDictionary, searchWords, getDefinitions, fold } from "@/lib/dictionaryDb";
import { loadConcordance, rechercheSouple } from "@/lib/bibleConcordance";
import {
  indexerBible, repondre, rediger, devinerLangue, LANGUES_ASSISTANT, TEXTES, racine, cleSonore, sujetReserve, CONTROLE, trouverNote, trouverReference,
  concordancePour, compterConcordance, contextePassage, versetsCroises, rangDe, versetA, citationDemandee, motsDuPassage, detecterSuite, repondreSuite, suitesPossibles,
  versetsCites, texteSimple, texteAPartager, questionDuJour, comprendre, recommandations, MESSAGE_DETRESSE, plier,
} from "@/lib/assistantBiblique";
import { chargerLivre, referencesDeVersets } from "@/lib/referencesCroisees";
import { aRelire, chargerContenus, cleContenus } from "@/lib/assistantContenus";
import { useAuth } from "@/lib/AuthContext";
import { parler, arreter, ouvrirReglagesVoix, moteursConnus, MESSAGE_TELECHARGER } from "@/lib/voix";
import { confirmFr } from "@/lib/confirmFr";
import { partagerTexte } from "@/lib/partage";
import { useToast } from "@/components/ui/use-toast";
import { BarreNuit, CadreNuit, LISERE, OR, OR_PALE, TitreNuit } from "@/components/bible/NuitDoree";

// 1.4.11 : assistant biblique hors connexion, gratuit, sans compte (Bible › Assistant biblique).
// Il cherche dans la Bible (FR : Louis Segond, EN : King James, ES : Reina-Valera 1909), le dictionnaire
// Westphal (français) et les réponses écrites par les responsables (collection AssistantNote, gardées sur
// le téléphone pour fonctionner sans connexion). Il cite ses sources et n'invente rien.
// 1.4.13 : il cherche aussi dans les contenus de l'application (articles, paroles des chants, prédications,
// musiques, films, versets, pages de l'Église, FAQ…), gardés sur le téléphone, un jeu par compte.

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

// 1.4.13 : phrases des documents de l'Église qui répondent à la question (serveur ; 4 s au plus, sinon rien).
async function enseignementPour(question, r) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return [];
  const principal = r.theme && !/\s/.test(r.theme.mot) ? plier(r.theme.mot) : null;
  const mots = [...new Set([principal, ...(r.mots || [])].filter(Boolean))].slice(0, 6);
  if (!mots.length) return [];
  try {
    const rep = await Promise.race([
      base44.functions.invoke("assistantDocuments", { question, mots }),
      new Promise((_, non) => setTimeout(() => non(new Error("délai")), 4000)),
    ]);
    return (rep?.data?.phrases || []).filter((p) => typeof p === "string" && p.trim()).slice(0, 2);
  } catch {
    return [];
  }
}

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
// 1.4.13 : actions sous une réponse (icônes seules), accueil (question du jour, mes questions).
const UI = {
  fr: { ecouter: "Écouter", arreter: "Arrêter la lecture", partager: "Partager", copier: "Copier", copie: "Réponse copiée", qdj: "Question du jour", liee: (r) => `Liée au verset du jour · ${r}`, demander: "Demander", mesQ: "Mes questions", garde: "Gardées sur ce téléphone", effacer: "Effacer", aujourdhui: "aujourd'hui", hier: "hier" },
  en: { ecouter: "Listen", arreter: "Stop reading", partager: "Share", copier: "Copy", copie: "Answer copied", qdj: "Question of the day", liee: (r) => `From the verse of the day · ${r}`, demander: "Ask", mesQ: "My questions", garde: "Kept on this phone", effacer: "Clear", aujourdhui: "today", hier: "yesterday" },
  es: { ecouter: "Escuchar", arreter: "Detener la lectura", partager: "Compartir", copier: "Copiar", copie: "Respuesta copiada", qdj: "Pregunta del día", liee: (r) => `Del versículo del día · ${r}`, demander: "Preguntar", mesQ: "Mis preguntas", garde: "Guardadas en este teléfono", effacer: "Borrar", aujourdhui: "hoy", hier: "ayer" },
};
const LIEN_APPLI = "https://chay.fr/application-chay/";
// 1.4.13 : avertissement toujours visible en haut de l'assistant.
const AVERTISSEMENT = {
  fr: { titre: "Ceci n'est qu'un robot", texte: "Cet assistant est un simple programme automatique : il n'a ni intelligence, ni esprit, ni discernement. Il sert seulement de raccourci vers des références bibliques. Merci de ne pas lui confier vos soucis personnels : parlez-en à un responsable de l'Église." },
  en: { titre: "This is only a robot", texte: "This assistant is a simple automatic program: it has no intelligence, no spirit and no discernment. It is only a shortcut to Bible references. Please do not confide your personal problems to it: talk to a leader of the Church." },
  es: { titre: "Esto es solo un robot", texte: "Este asistente es un simple programa automático: no tiene inteligencia, ni espíritu, ni discernimiento. Solo es un atajo hacia referencias bíblicas. Por favor, no le confíes tus problemas personales: habla con un responsable de la Iglesia." },
};
// « Ceci n'est qu'un robot » clignote en rouge pendant 10 s à chaque ouverture de l'assistant (et au retour dans
// l'application). Animation en JS (WAAPI) : elle tourne aussi quand le téléphone réduit les animations.
const CLIGNOTEMENT_MS = 10000;
function Avertissement({ langue }) {
  const cadre = useRef(null);
  const icone = useRef(null);
  useEffect(() => {
    let anims = [];
    const clignoter = () => {
      anims.forEach((a) => a.cancel());
      const el = cadre.current;
      if (!el?.animate) return;
      const cs = getComputedStyle(el);
      const normal = { backgroundColor: cs.backgroundColor, borderColor: cs.borderTopColor, color: cs.color };
      const rouge = { backgroundColor: "#d71920", borderColor: "#ff4040", color: "#ffffff" };
      // Rouge une demi-seconde, normal une demi-seconde, 10 fois (changement net, sans fondu).
      const images = (r, n) => [{ ...r, offset: 0, easing: "steps(1, end)" }, { ...n, offset: 0.5, easing: "steps(1, end)" }, { ...r, offset: 1 }];
      const opts = { duration: 1000, iterations: CLIGNOTEMENT_MS / 1000 };
      anims = [el.animate(images(rouge, normal), opts)];
      const ic = icone.current;
      if (ic) anims.push(ic.animate(images({ color: "#ffffff" }, { color: getComputedStyle(ic).color }), opts));
    };
    clignoter();
    const retour = () => { if (document.visibilityState === "visible") clignoter(); };
    document.addEventListener("visibilitychange", retour);
    return () => { document.removeEventListener("visibilitychange", retour); anims.forEach((a) => a.cancel()); };
  }, []);
  const a = AVERTISSEMENT[langue] || AVERTISSEMENT.fr;
  return (
    <div ref={cadre} role="note" className="flex gap-2.5 rounded-[16px] border-2 border-[#f0a030] bg-[#fff4dc] p-3 text-[#5a3a00] dark:border-[#f0a030]/80 dark:bg-[#2b1c06] dark:text-[#ffe2a8]">
      <AlertTriangle ref={icone} className="mt-0.5 h-5 w-5 shrink-0 text-[#d98200] dark:text-[#ffb547]" aria-hidden="true" />
      <p className="text-[12.5px] leading-snug">
        <span className="block text-[13px] font-black uppercase tracking-wide">{a.titre}</span>
        {a.texte}
      </p>
    </div>
  );
}

const CLE_HISTORIQUE = "chay_assistant_historique";
const CLE_VDJ = "chay_assistant_verset_du_jour";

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
  const detresse = r.mode === "detresse";
  const texte = detresse ? MESSAGE_DETRESSE : reserve ? r.message || c.reserve : c.strict;
  const e = useEcriture(texte.length, onAvance);
  if (e.phase === "pense") return <Reflexion langue={r.langue} />;
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05]">
        {detresse ? <LifeBuoy className="h-4 w-4" aria-hidden="true" /> : reserve ? <ShieldAlert className="h-4 w-4" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
      </span>
      <div className="min-w-0 flex-1 rounded-[18px] rounded-tl-[4px] border bg-[#16110a]/95 p-3.5 text-[14.5px] leading-relaxed text-[#f2e6cf]" style={{ borderColor: LISERE }}>
        <p className="mb-1.5 text-[10.5px] font-black uppercase tracking-[0.14em]" style={{ color: OR }}>{detresse ? "Vous n'êtes pas seul" : reserve ? c.reserveTitre : c.strictTitre}</p>
        <p className="whitespace-pre-line" onClick={e.finir}>{couper(texte, e.n)}{e.phase === "ecrit" && <Curseur />}</p>
        {detresse && e.phase === "fini" && <Recommandations liste={[{ type: "appli", ...ACTION_MESSAGES }, { type: "appli", ...ACTION_PRIERE }]} />}
      </div>
    </div>
  );
}

// 1.4.13 : « À lire et à faire » : chapitres à lire et actions dans l'application, sous la réponse.
const ACTION_MESSAGES = { libelle: "Écrire à un responsable", route: "/messages", icone: "message" };
const ACTION_PRIERE = { libelle: "Confier une requête de prière", route: "/requests", icone: "priere" };
const ICONES_ACTION = { priere: HandHeart, ecoute: Headphones, musique: Music, note: StickyNote, recherche: Search, livre: BookMarked, eglise: Users, message: MessageCircle, jeu: Gamepad2, don: Gift, article: Newspaper, film: Film, aide: LifeBuoy, annonce: Megaphone };
function Recommandations({ liste, titre = "À lire et à faire", onOuvrir }) {
  const navigate = useNavigate();
  if (!liste?.length) return null;
  return (
    <div className="mt-3 border-t pt-2.5" style={{ borderColor: LISERE }}>
      <p className="mb-2 text-[10.5px] font-black uppercase tracking-[0.14em]" style={{ color: OR }}>{titre}</p>
      <div className="flex flex-wrap gap-1.5">
        {liste.map((x) => {
          const Icone = x.type === "lire" ? BookOpen : ICONES_ACTION[x.icone] || Sparkles;
          return (
            <button
              key={`${x.type}-${x.libelle}`}
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                if (x.type === "lire") onOuvrir?.({ livre: x.livre, chapitre: x.chapitre, verset: 1 });
                else navigate(x.route);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-[12.5px] font-bold text-[#f5e9d2]"
              style={{ borderColor: LISERE, background: x.type === "lire" ? "rgba(233,195,122,0.14)" : "rgba(255,255,255,0.04)" }}
            >
              <Icone className="h-3.5 w-3.5 shrink-0" style={{ color: OR }} aria-hidden="true" />
              {x.type === "lire" ? `Lire ${x.libelle}` : x.libelle}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Reponse({ r, t, onOuvrir, onDemander, onAvance, lecture }) {
  if (r.mode) return <MessageControle r={r} onAvance={onAvance} />;
  return <ReponseRedigee r={r} t={t} onOuvrir={onOuvrir} onDemander={onDemander} onAvance={onAvance} lecture={lecture} />;
}

/** 1.4.13 : écouter, partager, copier (icônes seules, nom pour les lecteurs d'écran). */
function Actions({ r, redaction, lecture }) {
  const u = UI[r.langue] || UI.fr;
  const { toast } = useToast();
  const enLecture = lecture.id === r.id;
  const bouton = "grid h-9 w-9 place-items-center rounded-full border border-[#d6aa5a]/50 bg-card text-foreground dark:bg-white/5 dark:text-[#f5e9d2]";
  return (
    <div className="flex gap-2 pl-10">
      <button
        type="button"
        aria-label={enLecture ? u.arreter : u.ecouter}
        title={enLecture ? u.arreter : u.ecouter}
        aria-pressed={enLecture}
        onClick={() => (enLecture ? lecture.arreter() : lecture.lire(r.id, texteSimple(redaction, r.langue, { voix: true }), r.langue))}
        className={enLecture ? "grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05]" : bouton}
      >
        {enLecture ? <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
      </button>
      <button type="button" aria-label={u.partager} title={u.partager} className={bouton}
        onClick={() => partagerTexte({ titre: u.partager, texte: texteAPartager(r.titre || r.question, redaction, r.langue, LIEN_APPLI) }).then((x) => { if (x === "copie") toast({ title: u.copie }); })}>
        <Share2 className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" aria-label={u.copier} title={u.copier} className={bouton}
        onClick={async () => {
          try { await navigator.clipboard.writeText(texteAPartager(r.titre || r.question, redaction, r.langue)); toast({ title: u.copie }); } catch { /* copie impossible */ }
        }}>
        <Copy className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function ReponseRedigee({ r, t, onOuvrir, onDemander, onAvance, lecture }) {
  const [tous, setTous] = useState(false);
  const navigate = useNavigate();
  const redaction = useMemo(() => rediger(r, r.definition), [r]);
  const { paragraphes, sources } = redaction;
  const suites = useMemo(() => suitesPossibles(r), [r]);
  const reco = useMemo(() => recommandations(r, r.index || []), [r]);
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
                    {src.route ? (
                      <button type="button" onClick={() => navigate(src.route)} className="flex items-center gap-1 text-left font-bold text-[#f5e9d2] underline decoration-[#d6aa5a]/60 underline-offset-2">
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {src.libelle}
                      </button>
                    ) : src.verset ? (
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
          {fini && (
            <Apparait>
              <Recommandations liste={reco} titre={(r.langue === "fr" ? "À lire et à faire" : r.langue === "es" ? "Leer y hacer" : "Read and do")} onOuvrir={onOuvrir} />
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

      <Actions r={r} redaction={redaction} lecture={lecture} />

      <Avis r={r} />

      {/* 1.4.13 : questions de suite (« Explique plus », « Dans la Nouvelle Alliance »…). */}
      {suites.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pl-10">
          {suites.map((x) => (
            <button
              key={x.type}
              type="button"
              onClick={() => (x.type === "chapitre" ? onOuvrir(r.passage[0]) : onDemander(x.libelle))}
              className="rounded-full border border-dashed border-[#c8923a] bg-[#fff6e0] px-3 py-1.5 text-xs font-extrabold text-[#8a5d0e] dark:border-[#d6aa5a]/70 dark:bg-[#2a1f12] dark:text-[#FFD66E]"
            >
              {x.libelle}
            </button>
          ))}
        </div>
      )}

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

/** « aujourd'hui », « hier » ou la date courte. */
function quand(iso, langue) {
  const u = UI[langue] || UI.fr;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const jours = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (jours <= 0) return u.aujourdhui;
  if (jours === 1) return u.hier;
  return d.toLocaleDateString(langue === "fr" ? "fr-FR" : langue === "es" ? "es-ES" : "en-US", { day: "numeric", month: "short" });
}

const VERBE_EXPLIQUER = { fr: "Explique", en: "Explain", es: "Explica" };

export default function AssistantBiblique({ onBack, onOpenVerse, expliquer = "" }) {
  const [langue, setLangue] = useState(() => {
    const l = lireLocal(CLE_LANGUE, "fr");
    return LANGUES_ASSISTANT.includes(l) ? l : "fr";
  });
  const [notes, setNotes] = useState(() => lireLocal(CLE_NOTES, []));
  const [fil, setFil] = useState([]); // [{ id, question, langue, r | null, erreur }]
  const filRef = useRef(fil);
  filRef.current = fil;
  // 1.4.13 : mes questions (gardées sur le téléphone) et la question du jour.
  const [historique, setHistorique] = useState(() => lireLocal(CLE_HISTORIQUE, []));
  const [vdj, setVdj] = useState(() => lireLocal(CLE_VDJ, null));
  // Lecture à voix haute : une seule réponse à la fois.
  const [lectureId, setLectureId] = useState(null);
  const { toast } = useToast();
  // La voix n'a pas fonctionné : on dit pourquoi et on propose d'ouvrir les réglages de la voix du téléphone
  // (ou d'installer « Services vocaux Google » s'il n'y a aucun moteur).
  const proposerReglages = useCallback(async (message) => {
    if (/mettez l'application à jour/.test(message)) { toast({ title: message, duration: 8000 }); return; } // APK d'avant la 1.4.13
    const { moteurs, horsLigne } = moteursConnus();
    const aucun = !moteurs;
    if (!aucun && !horsLigne) {
      // Cas le plus courant : la voix française n'est pas téléchargée (elle demande alors internet).
      const ok = await confirmFr({ title: "Télécharger la voix française", message: MESSAGE_TELECHARGER, confirmLabel: "Télécharger la voix" });
      if (ok) ouvrirReglagesVoix("installer");
      return;
    }
    const ok = await confirmFr({
      title: "La voix ne fonctionne pas",
      message: `${message}\n\n${aucun ? "Installez « Services vocaux Google », puis choisissez la voix française." : "Dans les réglages, choisissez « Services vocaux Google » et téléchargez la voix française."}`,
      confirmLabel: aucun ? "Installer la voix" : "Ouvrir les réglages de la voix",
    });
    if (ok) ouvrirReglagesVoix(aucun ? "google" : "reglages");
  }, [toast]);
  const lecture = useMemo(() => ({
    id: lectureId,
    lire: async (id, texte, l) => {
      setLectureId(id);
      const ok = await parler(texte, l, () => setLectureId((x) => (x === id ? null : x)), (m) => { setLectureId(null); proposerReglages(m); });
      if (ok !== true) { setLectureId(null); proposerReglages(String(ok)); return; }
      // La lecture marche, mais seulement avec internet : on le dit une fois, avec le moyen de la garder hors connexion.
      if (l === "fr" && !moteursConnus().horsLigne && !lireLocal("chay_voix_conseil_vu", false)) {
        ecrireLocal("chay_voix_conseil_vu", true);
        setTimeout(async () => {
          const go = await confirmFr({ title: "Écouter aussi sans internet ?", message: MESSAGE_TELECHARGER, confirmLabel: "Télécharger la voix" });
          if (go) ouvrirReglagesVoix("installer");
        }, 4000);
      }
    },
    arreter: () => { arreter(); setLectureId(null); },
  }), [lectureId, proposerReglages]);
  useEffect(() => () => { arreter(); }, []);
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

  // 1.4.13 : contenus de l'application (articles, paroles, prédications…) : relus quand il y a du réseau (au plus
  // toutes les 6 h), gardés sur le téléphone pour le hors-connexion. Un jeu par compte : le serveur n'envoie à
  // chacun que ce qu'il a le droit de voir.
  const { user, isLocalMode } = useAuth();
  const cleStock = cleContenus(user?.id);
  const [stockContenus, setStockContenus] = useState(() => lireLocal(cleStock, null));
  useEffect(() => {
    let actif = true;
    const stock = lireLocal(cleStock, null);
    setStockContenus(stock);
    if (isLocalMode || !aRelire(stock) || (typeof navigator !== "undefined" && navigator.onLine === false)) return undefined;
    chargerContenus(base44.entities)
      .then((n) => {
        if (!actif || !n) return;
        setStockContenus(n);
        ecrireLocal(cleStock, n);
      })
      .catch(() => {});
    return () => { actif = false; };
  }, [cleStock, isLocalMode]);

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

  // Verset du jour (pour la question du jour), gardé pour le hors-connexion.
  useEffect(() => {
    const jour = new Date().toISOString().slice(0, 10);
    if (vdj?.date === jour) return undefined;
    let actif = true;
    base44.entities.Devotional?.filter?.({ reading_date: jour }, "-reading_date", 1)
      .then((rows) => {
        const d = Array.isArray(rows) ? rows[0] : null;
        if (!actif || !d?.scripture_reference) return;
        const v = { date: jour, reference: d.scripture_reference, texte: d.verse_text || d.content || "" };
        setVdj(v);
        ecrireLocal(CLE_VDJ, v);
      })
      .catch(() => {});
    return () => { actif = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- une fois à l'ouverture
  const qdj = useMemo(() => questionDuJour(langue, new Date(), vdj?.date === new Date().toISOString().slice(0, 10) ? vdj : null), [langue, vdj]);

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

  const demander = async (texte, choisie = null) => {
    const question = String(texte || "").trim().slice(0, 300);
    if (!question) return;
    setSaisie("");
    const id = `${Date.now()}`;
    const l = choisie || langue;
    // La réponse précédente (même langue) : pour les questions de suite.
    const prec = [...filRef.current].reverse().find((x) => x.r && x.langue === l)?.r || null;
    setFil((f) => [...f, { id, question, langue: l, r: null }]);
    // Mes questions : les 30 dernières, sans doublon ; pas les questions de suite (« Explique plus »).
    const deSuite = prec && detecterSuite(question, l)?.sujet === false;
    if (!deSuite) setHistorique((h) => {
      const n = [{ question, langue: l, date: new Date().toISOString() }, ...h.filter((x) => x.question !== question)].slice(0, 30);
      ecrireLocal(CLE_HISTORIQUE, n);
      return n;
    });
    const poser = (r) => setFil((f) => f.map((x) => (x.id === id ? { ...x, r: r && { ...r, id } } : x)));
    try {
      // 0. 1.4.13 : détresse (idées de mort) : soutien immédiat, avant toute recherche.
      if (comprendre(question, l).intention === "detresse") {
        poser({ mode: "detresse", question, langue: l });
        return;
      }
      // 1. Contrôle des admins : sujet réservé, puis mode strict (seulement les fiches publiées).
      const note = trouverNote(notes, question, l);
      const reserve = sujetReserve(question, reglages.sujets);
      if (reserve && !note) {
        poser({ mode: "reserve", question, langue: l, message: reglages.message_reserve });
        envoyer("assistantQuestion", { question, langue: l });
        return;
      }
      if (!note && (reglages.strict || (reglages.sans_bible && !trouverReference(question)))) {
        poser({ mode: "strict", question, langue: l });
        envoyer("assistantQuestion", { question, langue: l });
        return;
      }
      const conc = l === "fr" && !reglages.sans_bible ? await loadConcordance("fr").catch(() => null) : null;
      const frequence = (m) => (conc ? compterConcordance(conc, m)?.total || 0 : 0);
      const index = reglages.sans_bible ? await indexDe(l).then((i) => (note ? i : [])) : await indexDe(l);

      // 2. 1.4.13 : question de suite (« explique plus », « dans la Nouvelle Alliance », « un autre verset »).
      const suite = !note && !reglages.sans_bible ? detecterSuite(question, l) : null;
      let r = null;
      if (suite && !suite.sujet && prec) r = repondreSuite({ type: suite.type, prec, index, question });
      if (r) {
        if (r.suite.type === "nt" || r.suite.type === "at") r.concordance = conc ? concordancePour(conc, r.mots, r.suite.type) : null;
        if (r.suite.type === "plus" && !prec.definition && l === "fr" && !reglages.sans_dictionnaire) r.definition = await definitionPour(r.mots).catch(() => null);
        r.cites = versetsCites(rediger(r, r.definition), prec.cites);
        r.titre = `${prec.titre || prec.question} — ${question}`; // partage : la question d'origine et la suite
        poser(r);
        return;
      }

      // 3. Réponse rédigée : fiche de l'Église, puis la Bible et le dictionnaire si les admins le permettent.
      r = repondre({ question, langue: l, index, notes, contenus: reglages.strict ? [] : stockContenus?.docs || [] });
      if (reglages.sans_bible) { r.versets = []; r.total = 0; r.comparaison = null; r.suggestions = []; }
      // « Que dit la Nouvelle Alliance sur la grâce ? » : la même chose, limitée à cette Alliance.
      if (suite?.sujet && (suite.type === "nt" || suite.type === "at") && !r.passage.length && !r.note && r.mots.length) {
        const limite = repondreSuite({ type: suite.type, prec: { ...r, cites: [] }, index, question });
        if (limite) r = { ...limite, suggestions: r.suggestions };
      }
      // 1.4.37 : « un verset qui dit … » : recherche souple de la phrase (fautes et mots approchants acceptés).
      const phraseCitee = conc && !r.note && !r.passage.length && !reglages.sans_bible ? citationDemandee(question) : null;
      if (phraseCitee) {
        const proches = rechercheSouple(conc, phraseCitee, { limit: 4 }).entries
          .map((e) => versetA(index, conc.books[e.bookIdx]?.id, e.chapter, e.verse)).filter(Boolean);
        if (proches.length) Object.assign(r, { citation: { phrase: phraseCitee }, versets: proches, total: proches.length, comparaison: null, theme: null, versetsTheme: [], suggestions: [] });
      }
      if (r.citation) {
        r.definition = null;
      } else if (r.passage.length && !r.suite) {
        // Un passage expliqué : contexte, références croisées et un mot du passage dans le dictionnaire.
        Object.assign(r, contextePassage(index, r.passage));
        const rang = rangDe(index, r.passage[0].livre);
        const donnees = rang ? await chargerLivre(rang).catch(() => null) : null;
        r.croisees = donnees ? versetsCroises(index, referencesDeVersets(donnees, rang, r.passage[0].chapitre, r.passage.slice(0, 5).map((v) => v.verset)), 2) : [];
        r.definition = l === "fr" && !reglages.sans_dictionnaire ? await definitionPour(motsDuPassage(r.passage, l, frequence)).catch(() => null) : null;
      } else if (!r.suite) {
        r.definition = l === "fr" && !reglages.sans_dictionnaire ? await definitionPour(r.mots).catch(() => null) : null;
      }
      // 1.4.12 : compte exact des mots dans la concordance (Louis Segond), cité parmi les sources.
      if (conc && !r.citation && !r.passage.length && (r.total > 0 || r.comparaison)) {
        r.concordance = concordancePour(conc, r.comparaison ? r.comparaison.termes.map((c) => c.mot) : r.mots, r.suite?.type === "nt" || r.suite?.type === "at" ? r.suite.type : null);
      }
      // 1.4.13 : documents de l'Église (Admin › Assistant › Documents) : les phrases qui répondent à la question,
      // reprises dans la réponse (avec internet seulement ; les documents eux-mêmes restent chez les admins).
      if (!reglages.strict && !r.passage.length && !r.citation) r.enseignement = await enseignementPour(question, r);
      r.cites = versetsCites(rediger(r, r.definition));
      r.index = index; // noms des livres pour « À lire et à faire »
      poser(r);
      // Pas de fiche (et pas une simple référence) : la question part aux admins pour qu'ils l'ajoutent.
      if (!r.note && !r.reference) envoyer("assistantQuestion", { question, langue: l });
    } catch {
      setFil((f) => f.map((x) => (x.id === id ? { ...x, erreur: true } : x)));
    }
  };

  // 1.4.13 : passage venu du lecteur de la Bible (« Demander à l'assistant », ?expliquer=JHN.3.16-17) :
  // « Explique Jean 3:16-17 », posée une fois (le paramètre est ensuite retiré de l'adresse).
  const expliquerFait = useRef(false);
  useEffect(() => {
    const m = String(expliquer || "").match(/^([0-9A-Z]{3})\.(\d+)\.(\d+)(?:-(\d+))?$/);
    if (!m || expliquerFait.current) return;
    expliquerFait.current = true;
    // Retiré de l'adresse sans navigation (une navigation recréerait l'écran) : un retour ici ne la repose pas.
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete("expliquer");
      window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}${u.hash}`);
    } catch { /* rien */ }
    const l = langue;
    indexDe(l).then((index) => {
      const v = index.find((x) => x.livre === m[1]);
      if (!v) return;
      const fin = m[4] && m[4] !== m[3] ? `-${m[4]}` : "";
      demander(`${VERBE_EXPLIQUER[l] || VERBE_EXPLIQUER.fr} ${v.nomLivre} ${m[2]}:${m[3]}${fin}`, l);
    }).catch(() => {});
  }, [expliquer]); // eslint-disable-line react-hooks/exhaustive-deps -- une fois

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
        <Avertissement langue={langue} />
        {fil.length === 0 && (
          <div className="space-y-4">
            {/* 1.4.13 : question du jour (liée au verset du jour quand il est connu). */}
            <section>
              <p className="mb-2 px-1 text-[10.5px] font-black uppercase tracking-[0.14em] text-[#8a5d0e] dark:text-[#FFD66E]">{(UI[langue] || UI.fr).qdj}</p>
              <div className="rounded-[18px] border bg-[#16110a]/95 p-3.5 text-[#f5e9d2]" style={{ borderColor: LISERE }}>
                {qdj.reference && <p className="text-[11.5px] text-[#f5e9d2]/60">{(UI[langue] || UI.fr).liee(qdj.reference)}</p>}
                <p className="mb-2.5 mt-1 text-[16px] font-black leading-snug">{qdj.question}</p>
                <button type="button" onClick={() => demander(qdj.question)} className="rounded-full bg-gradient-to-br from-[#e9c37a] to-[#c8923a] px-4 py-1.5 text-xs font-black text-[#2a1a05]">
                  {(UI[langue] || UI.fr).demander} ›
                </button>
              </div>
            </section>
            {historique.length > 0 ? (
              <section>
                <p className="mb-1 px-1 text-[10.5px] font-black uppercase tracking-[0.14em] text-[#8a5d0e] dark:text-[#FFD66E]">{(UI[langue] || UI.fr).mesQ}</p>
                <ul>
                  {historique.slice(0, 8).map((h) => (
                    <li key={h.question}>
                      <button type="button" onClick={() => { if (h.langue && h.langue !== langue) setLangue(h.langue); demander(h.question, h.langue || langue); }}
                        className="flex w-full items-center justify-between gap-3 border-b border-[#d6aa5a]/20 px-1 py-2.5 text-left text-[13.5px] text-foreground dark:text-[#f5e9d2]">
                        <span className="min-w-0 truncate">{h.question}</span>
                        <span className="shrink-0 text-[11px] text-foreground/50 dark:text-[#f5e9d2]/50">{quand(h.date, langue)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 px-1 text-[11.5px] text-foreground/55 dark:text-[#f5e9d2]/50">
                  {(UI[langue] || UI.fr).garde} ·{" "}
                  <button type="button" className="underline" onClick={() => { setHistorique([]); ecrireLocal(CLE_HISTORIQUE, []); }}>{(UI[langue] || UI.fr).effacer}</button>
                </p>
              </section>
            ) : (
              <div className="space-y-3 text-center">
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
                lecture={lecture}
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
