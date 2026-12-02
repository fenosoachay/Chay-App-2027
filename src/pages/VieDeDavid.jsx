import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft, Award, BookOpen, Check, Coins, Crown, Download, Flame, Heart, Lightbulb, Lock, Shield, Sprout, Star, Swords, Trees, Trophy,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { enregistrerScore } from "@/lib/scoreBoard";
import { jouerSon } from "@/lib/sonsJeu";
import { chargerProgresJeu, enregistrerProgresJeu } from "@/lib/progresJeu";
import { enregistrerImageGalerie } from "@/lib/fondsEcran";
import { useToast } from "@/components/ui/use-toast";
import BoutonSon from "@/components/BoutonSon";
import IconeDavid, { ArbreDeVie } from "@/components/jeux/IconeDavid";
import {
  BADGES, ETAPES, FINALE, LIBELLE_DIFFICULTE, LIBELLE_TYPE, NB_CHAPITRES, PRIX_INDICE, REUSSITE_CHAPITRE, REUSSITE_FINAL,
  appliquerPartie, arbreComplet, bonusSerie, chapitreOuvert, chapitreReussi, choixARetirer, encouragement, etapeOuverte,
  finaleOuverte, nbChapitresReussis, niveauDe, normaliserProgres, pointsDavid, pointsQuestion, preparerQuestion,
} from "@/lib/jeuDavid";

// La vie de David : la quête de l'Arbre de vie (1.4.8, Jeux de réflexion). Règles : src/lib/jeuDavid.js ;
// questions : src/data/david/. Vues : chemin (carte), question, bilan du chapitre, fragment gagné, badges, certificat.
// Style Israël ancien : nuit violette, parchemin, or. Les animations jouent aussi en « réduire les animations ».

const FOND = "radial-gradient(120% 60% at 50% 0%, #3a2366 0%, #1a1430 55%, #120e22 100%)";
const PARCHEMIN = "linear-gradient(170deg, #F7ECCF, #EEDAAB)";
const BOUTON_OR = "bg-gradient-to-r from-[#FFE08A] to-[#D4A72C] text-[#3a2610] shadow-[0_8px_24px_rgba(212,167,44,.35)]";
const LETTRES = ["A", "B", "C", "D"];
const ICONES_BADGES = { sprout: Sprout, swords: Swords, heart: Heart, star: Star, flame: Flame, book: BookOpen, shield: Shield, tree: Trees, crown: Crown, award: Award, coins: Coins };
const ORDINAUX = ["", "1", "2", "3"];

const nomDe = (user) => user?.full_name || [user?.first_name, user?.last_name].filter(Boolean).join(" ") || user?.name || "Fidèle élève";
const dateFr = (iso) => {
  try { return new Date(iso || Date.now()).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); } catch { return ""; }
};
const fete = (fort = false) => confetti({
  particleCount: fort ? 160 : 70, spread: fort ? 100 : 70, origin: { y: 0.65 },
  colors: ["#FFD24D", "#D4A72C", "#FFE08A", "#8DB850", "#E0338F", "#FFFFFF"], disableForReducedMotion: false,
});

function Pastille({ children, className = "" }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[.08] px-2.5 py-1 text-xs font-extrabold ${className}`}>{children}</span>;
}

function Haut({ titre, onRetour, pieces, enfant }) {
  return (
    <div className="flex items-center gap-2.5 px-4 pb-2 pt-4">
      <button type="button" onClick={onRetour} aria-label="Retour" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/12 bg-white/[.08] hover:bg-white/15">
        <ArrowLeft className="h-5 w-5" />
      </button>
      {titre && <h1 className="min-w-0 flex-1 truncate font-display text-xl font-extrabold">{titre}</h1>}
      {enfant}
      {pieces !== undefined && <Pastille className="text-[#FFD24D]"><Coins className="h-3.5 w-3.5" /> {pieces}</Pastille>}
    </div>
  );
}

/** Cercles des 10 chapitres d'une étape. */
function Chapitres({ progres, etape, onJouer }) {
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {Array.from({ length: NB_CHAPITRES }, (_, i) => {
        const ch = i + 1;
        const fait = chapitreReussi(progres, etape, ch);
        const ouvert = chapitreOuvert(progres, etape, ch);
        const courant = ouvert && !fait;
        return (
          <button
            key={ch}
            type="button"
            disabled={!ouvert}
            onClick={() => onJouer(etape, ch)}
            aria-label={`Chapitre ${ch} : ${ETAPES[etape - 1].chapitres[i].titre}${fait ? " (réussi)" : ouvert ? "" : " (verrouillé)"}`}
            title={ETAPES[etape - 1].chapitres[i].titre}
            className={`grid h-8 w-8 place-items-center rounded-full text-xs font-black transition active:scale-90 sm:h-9 sm:w-9 ${
              fait ? "bg-gradient-to-b from-[#FFE08A] to-[#D4A72C] text-[#3a2610]"
                : courant ? "chay-david-pouls bg-white text-[#3a2366] ring-4 ring-[#FFD24D]/50"
                  : "bg-white/[.06] text-white/35"
            }`}
          >
            {ch}
          </button>
        );
      })}
    </div>
  );
}

function Chemin({ progres, onJouer, onFinale, onBadges, onCertificat, onRetour }) {
  const niv = niveauDe(progres.xp);
  const nbFragments = progres.fragments.length;
  const pct = niv.max === null ? 100 : Math.round(((progres.xp - niv.min) / (niv.max - niv.min)) * 100);
  return (
    <>
      <Haut
        titre="La vie de David"
        onRetour={onRetour}
        pieces={progres.pieces}
        enfant={(
          <>
            <BoutonSon className="h-9 w-9 border-white/12 bg-white/[.08] text-white hover:bg-white/15" />
            <button type="button" onClick={onBadges} aria-label="Mes badges" className="grid h-9 w-9 place-items-center rounded-full border border-white/12 bg-white/[.08] text-[#FFD24D] hover:bg-white/15">
              <Award className="h-[18px] w-[18px]" />
            </button>
          </>
        )}
      />
      <div className="px-4 pb-8">
        <div className="flex items-center gap-3 py-2">
          <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5 }}>
            <ArbreDeVie f1={progres.fragments.includes(1)} f2={progres.fragments.includes(2)} f3={progres.fragments.includes(3)} className="h-32 w-32 sm:h-40 sm:w-40" />
          </motion.div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-black uppercase tracking-[.18em] text-[#FFD24D]">L'Arbre de vie</p>
            <p className="text-lg font-extrabold leading-tight sm:text-xl">
              {nbFragments === 3 ? "Arbre restauré !" : `${nbFragments} fragment${nbFragments > 1 ? "s" : ""} sur 3`}
            </p>
            <p className="mt-0.5 text-xs text-white/70">Niveau {niv.n} · {niv.titre}</p>
            <div className="mt-2 h-2 max-w-56 overflow-hidden rounded-full bg-white/12">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-[#FFE08A] to-[#D4A72C]" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8 }} />
            </div>
            <p className="mt-1 text-[11px] text-white/60">{progres.xp.toLocaleString("fr-FR")} XP{niv.max !== null ? ` · ${niv.prochain.toLocaleString("fr-FR")} avant le niveau ${niv.n + 1}` : ""}</p>
            {arbreComplet(progres) && <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-extrabold text-[#FFD24D]"><Crown className="h-3.5 w-3.5" /> Maître du roi David</p>}
          </div>
        </div>

        <div className="mt-2 grid gap-3 md:grid-cols-3">
          {ETAPES.map((e) => {
            const ouverte = etapeOuverte(progres, e.numero);
            const faits = nbChapitresReussis(progres, e.numero);
            const enCours = ouverte && faits < NB_CHAPITRES;
            const prochain = Array.from({ length: NB_CHAPITRES }, (_, i) => i + 1).find((ch) => !chapitreReussi(progres, e.numero, ch));
            return (
              <div
                key={e.numero}
                className={`rounded-[1.25rem] border p-3.5 ${enCours ? "border-[#D4A72C]/70 bg-[#D4A72C]/[.08]" : "border-white/10 bg-white/[.04]"} ${ouverte ? "" : "opacity-55"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[.14em] text-[#FFD24D]">Étape {e.numero}{!ouverte && <Lock className="h-3 w-3" />}</p>
                  <p className="text-[11px] font-bold text-white/70">{faits}/{NB_CHAPITRES} chapitres</p>
                </div>
                <p className="mt-0.5 text-base font-extrabold leading-tight">{e.titre}</p>
                <p className="text-xs text-white/60">{e.sous}</p>
                <Chapitres progres={progres} etape={e.numero} onJouer={onJouer} />
                {ouverte && prochain && (
                  <button type="button" onClick={() => onJouer(e.numero, prochain)} className="mt-3 w-full truncate rounded-xl bg-white/[.07] px-3 py-2 text-left text-xs font-bold text-white/85 hover:bg-white/12">
                    Chapitre {prochain} · {e.chapitres[prochain - 1].titre}
                  </button>
                )}
                {faits === NB_CHAPITRES && (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FFD24D]"><Check className="h-3.5 w-3.5" /> Fragment : {e.fragment}</p>
                )}
              </div>
            );
          })}
        </div>

        {finaleOuverte(progres) ? (
          <button
            type="button"
            onClick={progres.final?.reussi ? onCertificat : onFinale}
            className="chay-david-pouls mt-3 flex w-full items-center gap-3 rounded-[1.25rem] border border-[#D4A72C] bg-[#D4A72C]/15 p-3.5 text-left"
          >
            <Trophy className="h-7 w-7 shrink-0 text-[#FFD24D]" />
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold">{FINALE.titre} · 20 questions</span>
              <span className="block text-xs text-white/70">{progres.final?.reussi ? `Réussi (${progres.final.meilleur}/20) · voir le certificat` : `Réussi avec ${REUSSITE_FINAL} bonnes réponses`}</span>
            </span>
          </button>
        ) : (
          <div className="mt-3 flex items-center gap-3 rounded-[1.25rem] border border-dashed border-white/15 p-3.5 text-white/55">
            <Trophy className="h-6 w-6 shrink-0 text-[#D4A72C]/70" />
            <span><span className="block font-bold">Défi final · 20 questions</span><span className="block text-xs">Après les 3 fragments de l'Arbre de vie</span></span>
          </div>
        )}
        {progres.final?.reussi && (
          <button type="button" onClick={onFinale} className="mt-2 w-full rounded-xl py-2 text-xs font-bold text-white/60 hover:text-white">Rejouer le défi final</button>
        )}
      </div>
    </>
  );
}

/** Une partie : 10 questions d'un chapitre ou les 20 du défi final. */
function Partie({ etape, chapitre, progres, onFin, onQuitter }) {
  const finale = etape === 0;
  const source = finale ? FINALE.questions : ETAPES[etape - 1].chapitres[chapitre - 1].questions;
  const titre = finale ? FINALE.titre : `Étape ${etape} · Chapitre ${chapitre} · ${ETAPES[etape - 1].chapitres[chapitre - 1].titre}`;
  const questions = useMemo(() => source.map((q) => preparerQuestion(q)), [source]);
  const [i, setI] = useState(0);
  const [choisi, setChoisi] = useState(null);
  const [retires, setRetires] = useState([]);
  const [stats, setStats] = useState({ bonnes: 0, points: 0, serie: 0, meilleureSerie: 0, ecriture: 0, depense: 0, gagnees: 0 });
  const [bonus, setBonus] = useState(null);
  const [secoue, setSecoue] = useState(0);
  const q = questions[i];
  const repondu = choisi !== null;
  const juste = repondu && q.choix[choisi]?.bon;
  const pieces = progres.pieces - stats.depense + stats.gagnees;
  const suivantRef = useRef(null);

  const repondre = (k) => {
    if (repondu) return;
    setChoisi(k);
    if (q.choix[k].bon) {
      const serie = stats.serie + 1;
      const b = bonusSerie(serie);
      const pts = pointsQuestion(q);
      setStats((s) => ({
        ...s, bonnes: s.bonnes + 1, points: s.points + pts + b, serie, meilleureSerie: Math.max(s.meilleureSerie, serie),
        ecriture: s.ecriture + (q.b ? 1 : 0), gagnees: s.gagnees + 1,
      }));
      jouerSon(b ? "record" : "bon");
      if (b) { setBonus({ serie, b }); setTimeout(() => setBonus(null), 1800); }
    } else {
      setStats((s) => ({ ...s, serie: 0 }));
      setSecoue((n) => n + 1);
      jouerSon("faux");
    }
    setTimeout(() => suivantRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" }), 250);
  };

  const indice = () => {
    if (repondu || retires.length || pieces < PRIX_INDICE || q.choix.length < 4) return;
    setRetires(choixARetirer(q.choix));
    setStats((s) => ({ ...s, depense: s.depense + PRIX_INDICE }));
    jouerSon("clic");
  };

  const suivant = () => {
    if (i + 1 < questions.length) { setI(i + 1); setChoisi(null); setRetires([]); return; }
    onFin({ etape, chapitre, total: questions.length, ...stats });
  };

  useEffect(() => {
    const touche = (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = "abcd".indexOf(ev.key.toLowerCase());
      if (!repondu && k >= 0 && k < q.choix.length && !retires.includes(k)) repondre(k);
      else if (!repondu && q.t === "vf" && (ev.key === "v" || ev.key === "f")) repondre(ev.key === "v" ? 0 : 1);
      else if (repondu && ev.key === "Enter") suivant();
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  const enTete = q.b ? "Défi Écriture · 50 pts" : `${LIBELLE_DIFFICULTE[q.d]} · ${pointsQuestion(q)} pts`;

  return (
    <>
      <div className="flex items-center gap-2.5 px-4 pb-1 pt-4">
        <button type="button" onClick={onQuitter} aria-label="Quitter le chapitre" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/12 bg-white/[.08] hover:bg-white/15">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold text-white/75">{titre}</p>
          <div className="mt-1.5 flex gap-1">
            {questions.map((_, k) => (
              <span key={k} className={`h-1.5 flex-1 rounded-full transition-colors ${k < i || (k === i && repondu) ? "bg-[#D4A72C]" : k === i ? "bg-white" : "bg-white/15"}`} />
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 px-4 py-2">
        <Pastille><Star className="h-3.5 w-3.5 fill-[#FFD24D] text-[#FFD24D]" /> {stats.points}</Pastille>
        <motion.span key={stats.serie} initial={{ scale: stats.serie ? 1.35 : 1 }} animate={{ scale: 1 }}>
          <Pastille className={stats.serie ? "text-[#FF9B5E]" : "text-white/50"}><Flame className="h-3.5 w-3.5" /> série {stats.serie}</Pastille>
        </motion.span>
        <span className="flex-1" />
        <Pastille className="text-[#FFD24D]"><Coins className="h-3.5 w-3.5" /> {pieces}</Pastille>
      </div>

      <div className="relative px-4 pb-8">
        <AnimatePresence>
          {bonus && (
            <motion.div
              initial={{ y: 10, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -16, opacity: 0 }}
              className="pointer-events-none absolute inset-x-0 -top-1 z-10 mx-auto w-max rounded-full bg-gradient-to-r from-[#FF9B5E] to-[#FFD24D] px-4 py-1.5 text-sm font-black text-[#3a2610] shadow-lg"
            >
              <Flame className="mr-1 inline h-4 w-4" />{bonus.serie} de suite ! +{bonus.b}
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -40, opacity: 0 }} transition={{ duration: 0.28 }}>
            <motion.div
              key={`s${secoue}`}
              animate={secoue ? { x: [0, -8, 8, -6, 6, 0] } : {}}
              transition={{ duration: 0.4 }}
              className="rounded-[1.4rem] p-4 text-[#3a2610] shadow-[0_10px_26px_rgba(0,0,0,.35),inset_0_0_0_1px_rgba(164,122,18,.35)]"
              style={{ background: PARCHEMIN }}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-black uppercase tracking-[.12em] text-[#9a6b12]">
                <span>{LIBELLE_TYPE[q.t] || "Question"}</span>
                <span className={q.b ? "text-[#b3337a]" : ""}>{q.b && <BookOpen className="mr-1 inline h-3.5 w-3.5" />}{enTete}</span>
              </div>
              <p className="mt-2 text-lg font-extrabold leading-snug sm:text-xl">{q.q}</p>
            </motion.div>

            <div className={q.t === "vf" ? "mt-3 grid grid-cols-2 gap-3" : "mt-1"}>
              {q.choix.map((c, k) => {
                const retire = retires.includes(k);
                const etat = !repondu ? "" : c.bon ? "bon" : k === choisi ? "faux" : "eteint";
                const couleur = etat === "bon" ? "border-[#3EC28F] bg-[#3EC28F]/15"
                  : etat === "faux" ? "border-[#FF5A6E] bg-[#FF5A6E]/15"
                    : etat === "eteint" ? "border-white/8 bg-white/[.03] text-white/45"
                      : "border-white/14 bg-white/[.07] hover:border-[#D4A72C]/70 hover:bg-white/[.1]";
                if (q.t === "vf") {
                  return (
                    <button key={k} type="button" disabled={repondu} onClick={() => repondre(k)}
                      className={`flex h-20 items-center justify-center gap-2 rounded-2xl border-[1.5px] text-lg font-black transition active:scale-95 ${couleur}`}>
                      {etat === "bon" && <Check className="h-5 w-5 text-[#3EC28F]" />}
                      {c.texte}
                    </button>
                  );
                }
                return (
                  <button key={k} type="button" disabled={repondu || retire} onClick={() => repondre(k)}
                    className={`mt-2.5 flex w-full items-center gap-3 rounded-2xl border-[1.5px] px-3.5 py-3 text-left text-[15px] font-bold transition active:scale-[.98] ${retire ? "border-white/5 bg-transparent text-white/20 line-through" : couleur}`}>
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black ${etat === "bon" ? "bg-[#3EC28F] text-white" : etat === "faux" ? "bg-[#FF5A6E] text-white" : "bg-white/12"}`}>
                      {etat === "bon" ? <Check className="h-4 w-4" /> : LETTRES[k]}
                    </span>
                    <span className="min-w-0 flex-1">{c.texte}</span>
                  </button>
                );
              })}
            </div>

            {!repondu && q.choix.length === 4 && (
              <div className="mt-4 text-center">
                <button type="button" onClick={indice} disabled={retires.length > 0 || pieces < PRIX_INDICE}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[.06] px-4 py-2 text-xs font-extrabold text-white/85 disabled:opacity-40">
                  <Lightbulb className="h-3.5 w-3.5 text-[#FFD24D]" /> Indice : retirer 2 réponses · {PRIX_INDICE} pièces
                </button>
              </div>
            )}

            <AnimatePresence>
              {repondu && (
                <motion.div ref={suivantRef} initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.3 }}>
                  <div className="mt-4 rounded-[1.4rem] p-4 text-[#3a2610] shadow-[0_10px_26px_rgba(0,0,0,.3)]" style={{ background: PARCHEMIN }}>
                    <p className={`flex items-center gap-1.5 text-lg font-black ${juste ? "text-[#1d7a52]" : "text-[#b3263a]"}`}>
                      {juste ? <Check className="h-5 w-5" /> : <Heart className="h-5 w-5" />}
                      {juste ? `Bien joué ! +${pointsQuestion(q)} points` : "Pas tout à fait…"}
                    </p>
                    {!juste && <p className="mt-1 text-sm font-bold">Réponse : {q.choix.find((c) => c.bon)?.texte}</p>}
                    <p className="mt-1.5 text-sm leading-relaxed text-[#4a3418]">{q.e}</p>
                    <p className="mt-2 inline-flex items-center gap-1 text-xs font-extrabold text-[#9a6b12]"><BookOpen className="h-3.5 w-3.5" /> {q.ref}</p>
                  </div>
                  <button type="button" onClick={suivant} className={`mt-4 w-full rounded-full py-3.5 text-base font-black transition active:scale-[.98] ${BOUTON_OR}`}>
                    {i + 1 < questions.length ? "Question suivante" : "Voir le résultat"}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  );
}

function BadgePuce({ id, petit = false }) {
  const b = BADGES.find((x) => x.id === id);
  if (!b) return null;
  const Icone = ICONES_BADGES[b.icone] || Award;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-[#D4A72C]/50 bg-[#D4A72C]/15 font-extrabold text-[#FFE08A] ${petit ? "px-2.5 py-1 text-[11px]" : "px-3 py-1.5 text-xs"}`}>
      <Icone className="h-3.5 w-3.5" /> {b.titre}
    </span>
  );
}

function Bilan({ resultat, onSuivant, onRejouer, onChemin }) {
  const { partie, issue } = resultat;
  const finale = partie.etape === 0;
  const seuil = finale ? REUSSITE_FINAL : REUSSITE_CHAPITRE;
  const reussi = issue.reussi;
  const prochain = !finale && reussi && partie.chapitre < NB_CHAPITRES ? partie.chapitre + 1 : null;
  return (
    <div className="flex flex-col items-center px-5 pb-10 pt-10 text-center">
      <motion.div initial={{ scale: 0.4, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 220, damping: 14 }}>
        {reussi ? <IconeDavid className="h-24 w-24 drop-shadow-[0_0_24px_rgba(255,210,77,.45)]" /> : <Shield className="h-20 w-20 text-white/60" />}
      </motion.div>
      <p className="mt-3 text-[11px] font-black uppercase tracking-[.18em] text-[#FFD24D]">
        {finale ? FINALE.titre : `Étape ${partie.etape} · Chapitre ${partie.chapitre}`}
      </p>
      <h2 className="mt-1 font-display text-3xl font-extrabold">{reussi ? (finale ? "Défi réussi !" : "Chapitre réussi !") : "Encore un effort"}</h2>
      {!finale && <p className="text-sm text-white/70">{ETAPES[partie.etape - 1].chapitres[partie.chapitre - 1].titre}</p>}
      <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.25 }} className="mt-4 font-display text-6xl font-black text-[#FFD24D]">
        {partie.bonnes}<span className="text-3xl text-white/50">/{partie.total}</span>
      </motion.p>
      <p className="text-xs text-white/60">{reussi ? "" : `Il faut ${seuil} bonnes réponses pour avancer.`}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Pastille><Star className="h-3.5 w-3.5 fill-[#FFD24D] text-[#FFD24D]" /> +{partie.points} XP</Pastille>
        <Pastille className="text-[#FFD24D]"><Coins className="h-3.5 w-3.5" /> +{issue.pieces}</Pastille>
        {partie.meilleureSerie >= 3 && <Pastille className="text-[#FF9B5E]"><Flame className="h-3.5 w-3.5" /> série de {partie.meilleureSerie}</Pastille>}
      </div>
      {issue.badges.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-[11px] font-black uppercase tracking-[.16em] text-white/60">Nouveau{issue.badges.length > 1 ? "x" : ""} badge{issue.badges.length > 1 ? "s" : ""}</p>
          <div className="flex flex-wrap justify-center gap-2">{issue.badges.map((id, k) => (
            <motion.span key={id} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.4 + k * 0.15, type: "spring" }}><BadgePuce id={id} /></motion.span>
          ))}</div>
        </div>
      )}
      <p className="mt-6 max-w-sm text-sm italic leading-relaxed text-white/80">{encouragement(reussi, partie.etape)}</p>
      <div className="mt-6 grid w-full max-w-sm gap-2.5">
        {prochain && <button type="button" onClick={() => onSuivant(partie.etape, prochain)} className={`rounded-full py-3.5 font-black ${BOUTON_OR}`}>Chapitre suivant</button>}
        {!reussi && <button type="button" onClick={onRejouer} className={`rounded-full py-3.5 font-black ${BOUTON_OR}`}>Réessayer</button>}
        <button type="button" onClick={onChemin} className="rounded-full border border-white/15 bg-white/[.06] py-3 font-bold">Retour au chemin</button>
      </div>
    </div>
  );
}

function Fragment({ numero, arbre, onContinuer }) {
  const e = ETAPES[numero - 1];
  const p = { f1: numero >= 1, f2: numero >= 2, f3: numero >= 3 };
  return (
    <div className="flex flex-col items-center px-5 pb-10 pt-8 text-center">
      <p className="text-[11px] font-black uppercase tracking-[.2em] text-[#FFD24D]">Étape {numero} terminée</p>
      <h2 className="mt-1 font-display text-3xl font-extrabold">{e.titre}</h2>
      <motion.div className="chay-david-lueur mt-2 rounded-full" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.9, type: "spring" }}>
        <ArbreDeVie {...p} className="h-52 w-52" />
      </motion.div>
      <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}
        className="w-full max-w-sm rounded-[1.4rem] p-4 text-[#3a2610] shadow-[0_10px_26px_rgba(0,0,0,.35)]" style={{ background: PARCHEMIN }}>
        <p className="text-[11px] font-black uppercase tracking-[.16em] text-[#9a6b12]">Fragment n° {ORDINAUX[numero]}</p>
        <p className="mt-0.5 font-display text-2xl font-extrabold">{e.fragment}</p>
        <p className="mt-2 text-sm italic leading-relaxed text-[#4a3418]">{e.verset}</p>
        <p className="mt-1 text-xs font-extrabold text-[#9a6b12]">{e.versetRef}</p>
      </motion.div>
      {arbre && (
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1, type: "spring" }}
          className="mt-4 w-full max-w-sm rounded-[1.4rem] border border-[#D4A72C] bg-[#D4A72C]/15 p-4">
          <Crown className="mx-auto h-8 w-8 text-[#FFD24D]" />
          <p className="mt-1 font-display text-xl font-extrabold text-[#FFE08A]">Maître du roi David</p>
          <p className="mt-1 text-sm text-white/80">L'Arbre de vie est restauré ! Le défi final vous attend : 20 questions sur toute la vie de David.</p>
        </motion.div>
      )}
      <button type="button" onClick={onContinuer} className={`mt-6 w-full max-w-sm rounded-full py-3.5 font-black ${BOUTON_OR}`}>Continuer</button>
    </div>
  );
}

function Badges({ progres, onRetour }) {
  return (
    <>
      <Haut titre="Mes badges" onRetour={onRetour} pieces={progres.pieces} />
      <div className="px-4 pb-8">
        <p className="mb-3 text-sm text-white/70">{progres.badges.length} badge{progres.badges.length > 1 ? "s" : ""} sur {BADGES.length}</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {BADGES.map((b) => {
            const a = progres.badges.includes(b.id);
            const Icone = ICONES_BADGES[b.icone] || Award;
            return (
              <div key={b.id} className={`rounded-2xl border p-3 text-center ${a ? "border-[#D4A72C]/60 bg-[#D4A72C]/12" : "border-white/8 bg-white/[.03] opacity-60"}`}>
                <span className={`mx-auto grid h-12 w-12 place-items-center rounded-full ${a ? "bg-gradient-to-b from-[#FFE08A] to-[#D4A72C] text-[#3a2610]" : "bg-white/8 text-white/40"}`}>
                  {a ? <Icone className="h-6 w-6" /> : <Lock className="h-5 w-5" />}
                </span>
                <p className="mt-2 text-sm font-extrabold leading-tight">{b.titre}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-white/60">{b.texte}</p>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** SVG du certificat (même dessin à l'écran et dans l'image enregistrée). */
function svgCertificat({ nom, score, date }) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const police = "Gilroy, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const taille = nom.length > 26 ? 44 : nom.length > 18 ? 54 : 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 1080 1440">
<defs><linearGradient id="p" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#F7ECCF"/><stop offset="1" stop-color="#EEDAAB"/></linearGradient>
<linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset="1" stop-color="#D4A72C"/></linearGradient>
<radialGradient id="l"><stop offset="0" stop-color="#FFD24D" stop-opacity=".45"/><stop offset="1" stop-color="#FFD24D" stop-opacity="0"/></radialGradient></defs>
<rect width="1080" height="1440" fill="#1a1430"/>
<rect x="40" y="40" width="1000" height="1360" rx="48" fill="url(#p)" stroke="#D4A72C" stroke-width="8"/>
<rect x="70" y="70" width="940" height="1300" rx="34" fill="none" stroke="#A47A12" stroke-opacity=".45" stroke-width="2"/>
<g transform="translate(460 110) scale(2.5)">
<path d="M14 40c0-12 8-21 18-21s18 9 18 21c0 3-1 6-3 8H17c-2-2-3-5-3-8z" fill="#4A2C1A"/><ellipse cx="32" cy="36" rx="12" ry="13" fill="#E9B48A"/>
<path d="M20 38c1 9 6 15 12 15s11-6 12-15c-2 3-5 4-7 3-2 2-8 2-10 0-2 1-5 0-7-3z" fill="#5A3520"/>
<path d="M27 43c3 1.6 7 1.6 10 0" stroke="#3A2214" stroke-width="1.6" fill="none" stroke-linecap="round"/>
<circle cx="27.5" cy="35" r="1.6" fill="#2A1A10"/><circle cx="36.5" cy="35" r="1.6" fill="#2A1A10"/>
<path d="M19 26l4-12 5 7 4-10 4 10 5-7 4 12z" fill="url(#o)" stroke="#A47A12" stroke-width="1.2" stroke-linejoin="round"/>
<rect x="19" y="24.5" width="26" height="4" rx="1.5" fill="url(#o)" stroke="#A47A12" stroke-width="1"/>
<circle cx="32" cy="18.5" r="1.8" fill="#E0338F"/><circle cx="24" cy="21" r="1.4" fill="#4A6CFE"/><circle cx="40" cy="21" r="1.4" fill="#4A6CFE"/></g>
<g font-family="${police}" text-anchor="middle">
<text x="540" y="330" font-size="30" font-weight="700" letter-spacing="10" fill="#9a6b12">CERTIFICAT</text>
<text x="540" y="410" font-size="64" font-weight="800" fill="#3a2610">Fidèle élève</text>
<text x="540" y="485" font-size="64" font-weight="800" fill="#3a2610">de la vie de David</text>
<text x="540" y="560" font-size="30" fill="#5a4220">est décerné à</text>
<text x="540" y="645" font-size="${taille}" font-weight="800" fill="#3a2366">${esc(nom)}</text>
<text x="540" y="720" font-size="29" fill="#4a3418">pour avoir parcouru la vie de David, du berger de Bethléhem</text>
<text x="540" y="762" font-size="29" fill="#4a3418">au roi selon le cœur de Dieu, et réussi le défi final : ${score} / 20.</text>
</g>
<g transform="translate(400 800) scale(1.65)">
<circle cx="85" cy="90" r="80" fill="url(#l)"/>
<path d="M85 150c-10 8-26 10-40 6M85 150c10 8 26 10 40 6M85 150c-4 10-12 16-22 20M85 150c4 10 12 16 22 20" stroke="#D4A72C" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M78 150c2-20 0-40-6-58l13 6 13-6c-6 18-8 38-6 58z" fill="#8B5A2B" stroke="#D4A72C" stroke-width="2"/>
<circle cx="85" cy="62" r="44" fill="#6B8F3A"/><circle cx="58" cy="72" r="24" fill="#7FA845"/><circle cx="112" cy="72" r="24" fill="#7FA845"/><circle cx="85" cy="40" r="26" fill="#8DB850"/>
<circle cx="66" cy="58" r="4.5" fill="#E0338F"/><circle cx="98" cy="48" r="4.5" fill="#E0338F"/><circle cx="110" cy="80" r="4.5" fill="#E0338F"/><circle cx="76" cy="84" r="4.5" fill="#E0338F"/><circle cx="88" cy="30" r="4.5" fill="#E0338F"/>
<path d="M66 18l6-10 6 7 7-11 7 11 6-7 6 10z" fill="#FFD24D" stroke="#A47A12" stroke-width="1.5"/></g>
<g font-family="${police}" text-anchor="middle">
<text x="540" y="1180" font-size="30" font-style="italic" fill="#4a3418">« J'ai trouvé David, fils d'Isaï, homme selon mon cœur. »</text>
<text x="540" y="1220" font-size="24" font-weight="700" fill="#9a6b12">Actes 13:22</text>
<text x="540" y="1290" font-size="30" font-weight="800" fill="#9a6b12">Maître du roi David · ${esc(date)}</text>
<text x="540" y="1332" font-size="24" fill="#7a6040">Église Chay</text>
</g></svg>`;
}

function Certificat({ nom, final, onRetour }) {
  const { toast } = useToast();
  const [envoi, setEnvoi] = useState(false);
  const svg = useMemo(() => svgCertificat({ nom, score: final?.meilleur || 0, date: dateFr(final?.date) }), [nom, final]);
  const url = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, [svg]);

  const enregistrer = async () => {
    if (envoi) return;
    setEnvoi(true);
    try {
      const img = new Image();
      await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url; });
      const canvas = document.createElement("canvas");
      canvas.width = 1080; canvas.height = 1440;
      canvas.getContext("2d").drawImage(img, 0, 0, 1080, 1440);
      const blob = await new Promise((ok) => canvas.toBlob(ok, "image/png"));
      const ou = await enregistrerImageGalerie(blob, "certificat-vie-de-david");
      toast({ title: "Certificat enregistré", description: ou === "galerie" ? "Il est dans votre galerie (Images › Chay)." : "Il est dans vos téléchargements." });
    } catch (e) {
      toast({ title: "Enregistrement impossible", description: e?.message || "Réessayez.", variant: "destructive" });
    } finally { setEnvoi(false); }
  };

  return (
    <>
      <Haut titre="Certificat" onRetour={onRetour} />
      <div className="flex flex-col items-center px-4 pb-10 pt-2">
        <motion.img
          src={url} alt={`Certificat « Fidèle élève de la vie de David » décerné à ${nom}`}
          initial={{ scale: 0.85, opacity: 0, rotate: -2 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 160, damping: 16 }}
          className="w-full max-w-md rounded-[1.6rem] shadow-[0_20px_50px_rgba(0,0,0,.5)]"
        />
        <button type="button" onClick={enregistrer} disabled={envoi} className={`mt-5 inline-flex w-full max-w-md items-center justify-center gap-2 rounded-full py-3.5 font-black disabled:opacity-60 ${BOUTON_OR}`}>
          <Download className="h-5 w-5" /> {envoi ? "Enregistrement…" : "Enregistrer le certificat"}
        </button>
      </div>
    </>
  );
}

export default function VieDeDavid() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [ligne, setLigne] = useState({ id: null, donnees: {} });
  const progres = useMemo(() => normaliserProgres(ligne.donnees), [ligne.donnees]);
  const [vue, setVue] = useState({ nom: "chemin" });
  const haut = useRef(null);

  useEffect(() => { chargerProgresJeu(user?.id, "david").then(setLigne).catch(() => {}); }, [user?.id]);
  useEffect(() => { haut.current?.scrollIntoView?.({ block: "start" }); window.scrollTo?.(0, 0); }, [vue.nom, vue.cle]);

  const jouer = (etape, chapitre) => { jouerSon("clic"); setVue({ nom: "partie", etape, chapitre, cle: Date.now() }); };

  const finir = (partie) => {
    const avant = { ...progres, pieces: Math.max(0, progres.pieces - (partie.depense || 0)) };
    const issue = appliquerPartie(avant, { ...partie, date: new Date().toISOString() });
    setLigne((l) => ({ ...l, donnees: issue.progres }));
    if (user?.id) {
      enregistrerProgresJeu(user.id, "david", ligne.id, issue.progres).then((id) => setLigne((l) => ({ ...l, id }))).catch(() => {});
    }
    if (issue.premiereReussite) {
      const etapeScore = partie.etape === 0 ? 4 : partie.etape;
      if (pointsDavid(etapeScore, partie.chapitre || 0, partie.bonnes) > 0) {
        enregistrerScore("david", { etape: etapeScore, chapitre: partie.chapitre || 0, bonnes: partie.bonnes });
      }
    }
    if (issue.reussi) { jouerSon(issue.fragment || issue.certificat ? "harpe" : "victoire"); fete(Boolean(issue.fragment || issue.certificat)); } else jouerSon("fin");
    setVue({ nom: "bilan", resultat: { partie, issue } });
  };

  const apresBilan = () => {
    const { issue } = vue.resultat;
    if (issue.fragment) { setVue({ nom: "fragment", numero: issue.fragment, arbre: issue.arbre }); jouerSon("harpe"); fete(true); return true; }
    if (issue.certificat) { setVue({ nom: "certificat" }); jouerSon("harpe"); fete(true); return true; }
    return false;
  };

  let contenu;
  if (vue.nom === "partie") {
    contenu = <Partie key={vue.cle} etape={vue.etape} chapitre={vue.chapitre} progres={progres} onFin={finir} onQuitter={() => setVue({ nom: "chemin" })} />;
  } else if (vue.nom === "bilan") {
    const { partie } = vue.resultat;
    contenu = (
      <Bilan
        resultat={vue.resultat}
        onSuivant={(e, ch) => { if (!apresBilan()) jouer(e, ch); }}
        onRejouer={() => jouer(partie.etape, partie.chapitre)}
        onChemin={() => { if (!apresBilan()) setVue({ nom: "chemin" }); }}
      />
    );
  } else if (vue.nom === "fragment") {
    contenu = <Fragment numero={vue.numero} arbre={vue.arbre} onContinuer={() => setVue({ nom: "chemin" })} />;
  } else if (vue.nom === "badges") {
    contenu = <Badges progres={progres} onRetour={() => setVue({ nom: "chemin" })} />;
  } else if (vue.nom === "certificat") {
    contenu = <Certificat nom={nomDe(user)} final={progres.final} onRetour={() => setVue({ nom: "chemin" })} />;
  } else {
    contenu = (
      <Chemin
        progres={progres}
        onJouer={jouer}
        onFinale={() => jouer(0, 0)}
        onBadges={() => setVue({ nom: "badges" })}
        onCertificat={() => setVue({ nom: "certificat" })}
        onRetour={() => navigate("/games")}
      />
    );
  }

  return (
    <main ref={haut} className="mx-auto w-full max-w-3xl select-none sm:px-4 sm:py-4">
      <div className="relative min-h-[calc(100dvh-9rem)] overflow-hidden text-white sm:rounded-[2rem] sm:shadow-[0_20px_50px_rgba(40,20,80,.25)]" style={{ background: FOND }}>
        <AnimatePresence mode="wait">
          <motion.div key={vue.nom + (vue.cle || "")} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            {contenu}
          </motion.div>
        </AnimatePresence>
      </div>
    </main>
  );
}
