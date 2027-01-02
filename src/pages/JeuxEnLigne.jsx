// 1.4.38 — Jeux en ligne (3e catégorie des jeux) : défis de 2 à 10 joueurs en plusieurs étapes (Bible Trivia,
// Énigme rapide), Bible Trivia en solo, défi du jour, classement « En ligne » séparé. Le serveur chronomètre et
// compte (pocketbase/pb_hooks/defis.pb.js) : 15 s par question, le plus rapide marque le plus.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, CalendarDays, Check, Copy, Crown, Loader2, Mail, Minus, Plus, Shuffle, Swords, Trophy, User, Users, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { jouerSon } from "@/lib/sonsJeu";
import confetti from "@/lib/confettis";
import { partagerTexte } from "@/lib/partage";
import { confirmFr } from "@/lib/confirmFr";
import ChoixPersonnes from "@/components/admin/ChoixPersonnes";
import BoutonSon from "@/components/BoutonSon";

import { Billard, Bowling, Carrom, MiniGolf } from "@/components/jeuxEnLigne/JeuxBilles";
import { Flechettes, TirArc } from "@/components/jeuxEnLigne/JeuxVisee";
import { BatailleNavale, ChayLudo, Dames, Dominos, Echecs } from "@/components/jeuxEnLigne/JeuxPlateau";

// 1.4.38 : Bible Trivia, Énigme rapide et 11 jeux (une partie par joueur, score de 0 à 1 000).
const NOMS_ETAPES = {
  trivia: "Bible Trivia", enigmes: "Énigme rapide", ludo: "Chay Ludo", dames: "Dames", echecs: "Échecs éclair", dominos: "Dominos",
  bataille: "Bataille navale", billard: "Billard", carrom: "Carrom", flechettes: "Fléchettes", bowling: "Bowling", golf: "Mini-golf", arc: "Tir à l'arc",
};
const COMPOSANTS_JEUX = { ludo: ChayLudo, dames: Dames, echecs: Echecs, dominos: Dominos, bataille: BatailleNavale, billard: Billard, carrom: Carrom, flechettes: Flechettes, bowling: Bowling, golf: MiniGolf, arc: TirArc };
const estJeu = (t) => Boolean(COMPOSANTS_JEUX[t]);
const ICONES_JEUX = { ludo: "🎲", dames: "⚪", echecs: "♟️", dominos: "🔳", bataille: "🚢", billard: "🎱", carrom: "🥏", flechettes: "🎯", bowling: "🎳", golf: "⛳", arc: "🏹" };
const libelleEtape = (e) => (estJeu(e.type) ? NOMS_ETAPES[e.type] : `${NOMS_ETAPES[e.type]} (${e.n})`);
const COULEURS = ["#f5c84c", "#7cc6ff", "#ff8ac8", "#9fe6c3", "#c9a7ff", "#ffb27a", "#8fe3ff", "#ffd1e6", "#d7f59a", "#ffc2a3"];

async function appel(nom, donnees) {
  try {
    const r = await base44.functions.invoke(nom, donnees || {});
    return r?.data ?? r;
  } catch (err) {
    throw new Error((typeof err?.data?.error === "string" && err.data.error) || "Connexion impossible. Réessayez.");
  }
}

function Avatar({ nom, photo, i = 0, taille = "h-8 w-8" }) {
  if (photo) return <img src={photo} alt="" className={`${taille} shrink-0 rounded-full object-cover`} />;
  return (
    <span className={`${taille} grid shrink-0 place-items-center rounded-full text-xs font-extrabold text-[#140c2c]`} style={{ background: COULEURS[i % COULEURS.length] }}>
      {String(nom || "?").trim().charAt(0).toUpperCase()}
    </span>
  );
}

function Carte({ children, className = "", onClick, accent = false }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick}
      className={`flex w-full min-w-0 items-center gap-3 rounded-2xl border p-4 text-left ${accent ? "border-[#f5c84c]/50 bg-gradient-to-br from-[#3a2a6a] to-[#5a1e4e] text-white" : "border-border bg-card"} ${onClick ? "transition hover:brightness-105 active:scale-[0.99]" : ""} ${className}`}>
      {children}
    </Tag>
  );
}

function Entete({ titre, onRetour, droite }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <button type="button" onClick={onRetour} aria-label="Retour" title="Retour" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border hover:bg-muted">
        <ArrowLeft className="h-5 w-5" />
      </button>
      <h1 className="min-w-0 flex-1 break-words font-display text-2xl font-extrabold md:text-3xl">{titre}</h1>
      {droite}
    </div>
  );
}

function Classement({ lignes, moiId, grand = false }) {
  return (
    <ol className="space-y-2">
      {lignes.map((j, i) => (
        <li key={j.user} className={`flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border px-3 py-2.5 ${j.user === moiId ? "border-primary bg-primary/10" : "border-border bg-card"}`}>
          <span className="w-6 shrink-0 text-center font-extrabold">{i === 0 && grand ? <Crown className="mx-auto h-5 w-5 text-[#f5b400]" /> : i + 1}</span>
          <Avatar nom={j.nom} photo={j.photo} i={i} />
          <span className="min-w-0 flex-1 break-words font-bold">{j.nom}{j.user === moiId ? " (vous)" : ""}</span>
          <span className="shrink-0 font-extrabold tabular-nums">{(j.points || 0).toLocaleString("fr-FR")}</span>
        </li>
      ))}
    </ol>
  );
}

// ─────────────────────────────── Menu ───────────────────────────────
function Menu({ onOuvrir, onCreer }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [acc, setAcc] = useState(null);
  const [code, setCode] = useState("");
  const [occupe, setOccupe] = useState("");
  const [top, setTop] = useState(null);
  useEffect(() => {
    let vivant = true;
    appel("defiAccueil").then((r) => { if (vivant) setAcc(r); }).catch((e) => { if (vivant) setAcc({ erreur: e.message }); });
    return () => { vivant = false; };
  }, []);
  const faire = async (cle, travail) => {
    setOccupe(cle);
    try { await travail(); } catch (e) { toast({ title: e.message, variant: "destructive" }); } finally { setOccupe(""); }
  };
  const rejoindre = (donnees) => faire("rejoindre", async () => { const r = await appel("defiRejoindre", donnees); onOuvrir(r.id); });
  const solo = (type) => faire(type ? `solo-${type}` : "solo", async () => {
    const r = await appel("defiCreer", type ? { mode: "solo", etapes: [{ type, n: 1 }] } : { mode: "solo" });
    onOuvrir(r.id);
  });
  const voirClassement = () => faire("classement", async () => { setTop(top ? null : (await appel("defiClassement")).top || []); });

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 md:py-10">
      <Entete titre="Jeux en ligne" onRetour={() => navigate("/games")} droite={<BoutonSon />} />
      {!acc ? (
        <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : acc.erreur ? (
        <p className="rounded-2xl border border-border p-4 text-sm text-foreground/70">{acc.erreur}</p>
      ) : (
        <div className="space-y-3">
          <Carte accent onClick={acc.jour.termine ? undefined : () => (acc.jour.joue ? onOuvrir(acc.jour.id) : rejoindre({ id: acc.jour.id }))}>
            <CalendarDays className="h-6 w-6 shrink-0 text-[#f5c84c]" />
            <div className="min-w-0 flex-1">
              <div className="font-extrabold">Défi du jour</div>
              <div className="text-sm text-white/75">{acc.jour.etapes.map((e) => NOMS_ETAPES[e.type]).join(" · ")} · {acc.jour.joueurs} joueur{acc.jour.joueurs > 1 ? "s" : ""}</div>
            </div>
            <span className="shrink-0 rounded-full bg-[#f5c84c] px-3 py-1.5 text-sm font-extrabold text-[#3a2600]">
              {acc.jour.termine ? "Fait ✓" : acc.jour.joue ? "Continuer" : "Jouer"}
            </span>
          </Carte>
          {acc.jour.termine && (
            <button type="button" onClick={() => onOuvrir(acc.jour.id)} className="w-full text-center text-sm font-bold text-primary underline">Voir le classement du jour</button>
          )}

          {acc.invitations.map((inv) => (
            <Carte key={inv.id} onClick={() => rejoindre({ id: inv.id })}>
              <Mail className="h-5 w-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1"><div className="font-bold">{inv.de ? `${inv.de} vous défie` : "Invitation à un défi"}</div><div className="text-sm text-foreground/60">Code {inv.code}</div></div>
              <span className="shrink-0 text-sm font-bold text-primary">Rejoindre</span>
            </Carte>
          ))}
          {acc.enCours.map((x) => (
            <Carte key={x.id} onClick={() => onOuvrir(x.id)}>
              <Swords className="h-5 w-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1"><div className="font-bold">Défi {x.code}</div><div className="text-sm text-foreground/60">{x.statut === "attente" ? "Salle d'attente" : "En cours"}</div></div>
              <span className="shrink-0 text-sm font-bold text-primary">Reprendre</span>
            </Carte>
          ))}

          <section aria-labelledby="titre-jeux-solo" className="rounded-2xl border border-border bg-card p-3">
            <h2 id="titre-jeux-solo" className="font-bold">Jouer seul</h2>
            <p className="text-sm text-foreground/60">Une partie contre l'ordinateur ou pour le score ; les points vont au classement en ligne.</p>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {Object.keys(COMPOSANTS_JEUX).map((t) => (
                <button key={t} type="button" onClick={() => solo(t)} disabled={Boolean(occupe)}
                  className="flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-background p-2 text-center hover:border-primary disabled:opacity-60">
                  {occupe === `solo-${t}` ? <Loader2 className="h-6 w-6 animate-spin" /> : <span className="text-2xl leading-none" aria-hidden="true">{ICONES_JEUX[t]}</span>}
                  <span className="w-full break-words text-xs font-bold leading-tight">{NOMS_ETAPES[t]}</span>
                </button>
              ))}
            </div>
          </section>

          <Carte onClick={onCreer}>
            <Users className="h-5 w-5 shrink-0" />
            <div className="min-w-0 flex-1"><div className="font-bold">Créer un défi</div><div className="text-sm text-foreground/60">2 à 10 joueurs, plusieurs étapes : Bible et 11 jeux</div></div>
          </Carte>
          <Carte onClick={() => solo()}>
            <User className="h-5 w-5 shrink-0" />
            <div className="min-w-0 flex-1"><div className="font-bold">Bible Trivia solo</div><div className="text-sm text-foreground/60">10 questions, 15 secondes chacune</div></div>
            {occupe === "solo" && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
          </Carte>

          <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) rejoindre({ code }); }} className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3">
            <label htmlFor="code-defi" className="min-w-0 font-bold">Rejoindre avec un code</label>
            <input id="code-defi" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 6))} placeholder="K7QX" autoCapitalize="characters" autoComplete="off"
              className="w-28 min-w-0 flex-1 rounded-full border border-border bg-background px-4 py-2 font-extrabold tracking-[0.3em] outline-none focus:border-primary" />
            <button type="submit" disabled={!code.trim() || occupe === "rejoindre"} className="rounded-full bg-primary px-4 py-2 font-bold text-primary-foreground disabled:opacity-50">Rejoindre</button>
          </form>

          <Carte onClick={voirClassement}>
            <Trophy className="h-5 w-5 shrink-0 text-[#f5b400]" />
            <div className="min-w-0 flex-1">
              <div className="font-bold">Classement en ligne</div>
              <div className="text-sm text-foreground/60">
                Vous : {acc.moi.points.toLocaleString("fr-FR")} pts{acc.moi.rang ? ` · ${acc.moi.rang}e` : ""} · {acc.moi.victoires} victoire{acc.moi.victoires > 1 ? "s" : ""}
              </div>
            </div>
          </Carte>
          {top && (top.length ? <Classement lignes={top} moiId={top.find((x) => x.moi)?.user} grand /> : <p className="text-sm text-foreground/60">Personne au classement pour l'instant.</p>)}
        </div>
      )}
    </main>
  );
}

// ─────────────────────────────── Créer ───────────────────────────────
function Creer({ onRetour, onOuvrir }) {
  const { toast } = useToast();
  const [hasard, setHasard] = useState(true);
  const [etapes, setEtapes] = useState([{ type: "trivia", n: 8 }, { type: "enigmes", n: 5 }]);
  const [max, setMax] = useState(10);
  const [invites, setInvites] = useState([]);
  const [envoi, setEnvoi] = useState(false);
  const maj = (i, champ, v) => setEtapes((l) => l.map((e, k) => (k === i ? { ...e, [champ]: v } : e)));
  const lancer = async () => {
    setEnvoi(true);
    try {
      const r = await appel("defiCreer", { mode: "multi", max, invites, ...(hasard ? {} : { etapes }) });
      onOuvrir(r.id);
    } catch (e) {
      toast({ title: e.message, variant: "destructive" });
      setEnvoi(false);
    }
  };
  return (
    <main className="mx-auto max-w-3xl px-4 py-6 md:py-10">
      <Entete titre="Créer un défi" onRetour={onRetour} />
      <div className="space-y-5">
        <section className="space-y-2">
          <h2 className="font-extrabold">Étapes</h2>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Étapes">
            <button type="button" role="radio" aria-checked={hasard} onClick={() => setHasard(true)} className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 font-bold ${hasard ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}><Shuffle className="h-4 w-4" /> Au hasard</button>
            <button type="button" role="radio" aria-checked={!hasard} onClick={() => setHasard(false)} className={`rounded-full border px-4 py-2 font-bold ${!hasard ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>Je choisis</button>
          </div>
          {hasard ? (
            <p className="text-sm text-foreground/60">3 étapes tirées au sort parmi Bible Trivia, Énigme rapide et 11 jeux (Ludo, Billard, Échecs, Fléchettes…) : chaque défi est différent.</p>
          ) : (
            <div className="space-y-2">
              {etapes.map((e, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-3">
                  <span className="shrink-0 font-extrabold">{i + 1}.</span>
                  <select aria-label={`Étape ${i + 1}`} value={e.type} onChange={(ev) => maj(i, "type", ev.target.value)} className="min-w-0 flex-1 rounded-full border border-border bg-background px-3 py-2 font-bold">
                    <optgroup label="Bible">
                      <option value="trivia">Bible Trivia</option>
                      <option value="enigmes">Énigme rapide</option>
                    </optgroup>
                    <optgroup label="Jeux (une partie)">
                      {Object.keys(COMPOSANTS_JEUX).map((t) => <option key={t} value={t}>{NOMS_ETAPES[t]}</option>)}
                    </optgroup>
                  </select>
                  {!estJeu(e.type) && (
                    <select aria-label={`Nombre de questions, étape ${i + 1}`} value={e.n} onChange={(ev) => maj(i, "n", Number(ev.target.value))} className="rounded-full border border-border bg-background px-3 py-2 font-bold">
                      {[3, 5, 8, 10, 15].map((n) => <option key={n} value={n}>{n} questions</option>)}
                    </select>
                  )}
                  {etapes.length > 1 && (
                    <button type="button" onClick={() => setEtapes((l) => l.filter((_, k) => k !== i))} aria-label={`Retirer l'étape ${i + 1}`} title="Retirer" className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted"><X className="h-4 w-4" /></button>
                  )}
                </div>
              ))}
              {etapes.length < 5 && (
                <button type="button" onClick={() => setEtapes((l) => [...l, { type: l[l.length - 1]?.type === "trivia" ? "enigmes" : "trivia", n: 5 }])} className="inline-flex items-center gap-2 rounded-full border border-dashed border-border px-4 py-2 font-bold">
                  <Plus className="h-4 w-4" /> Ajouter une étape
                </button>
              )}
            </div>
          )}
        </section>
        <section className="flex flex-wrap items-center gap-3">
          <h2 className="min-w-0 flex-1 font-extrabold">Joueurs au maximum</h2>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => setMax((m) => Math.max(2, m - 1))} aria-label="Un joueur de moins" className="grid h-9 w-9 place-items-center rounded-full border border-border"><Minus className="h-4 w-4" /></button>
            <span className="w-8 text-center text-lg font-extrabold tabular-nums" aria-live="polite">{max}</span>
            <button type="button" onClick={() => setMax((m) => Math.min(10, m + 1))} aria-label="Un joueur de plus" className="grid h-9 w-9 place-items-center rounded-full border border-border"><Plus className="h-4 w-4" /></button>
          </div>
        </section>
        <section className="space-y-2">
          <h2 className="font-extrabold">Inviter (facultatif)</h2>
          <p className="text-sm text-foreground/60">Les personnes choisies reçoivent « … vous défie ». Les autres peuvent entrer avec le code.</p>
          <ChoixPersonnes value={invites} onChange={(v) => setInvites(v.slice(0, max - 1))} />
        </section>
        <button type="button" onClick={lancer} disabled={envoi} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#f5c84c] px-6 font-extrabold text-[#3a2600] disabled:opacity-60">
          {envoi && <Loader2 className="h-4 w-4 animate-spin" />} Créer le défi
        </button>
      </div>
    </main>
  );
}

// ─────────────────────────────── Partie ───────────────────────────────
function Partie({ id, onQuitter }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [etat, setEtat] = useState(null);
  const [erreur, setErreur] = useState("");
  const [retour, setRetour] = useState(null); // réponse affichée : { choix, juste, bonne, points }
  const [tic, setTic] = useState(0);
  const decalage = useRef(0); // heure du serveur - heure du téléphone
  const envoyee = useRef(""); // question déjà répondue (clé étape:index)
  const fete = useRef(false);

  const charger = useCallback(async () => {
    try {
      const r = await appel("defiEtat", { id });
      decalage.current = r.maintenant - Date.now();
      setEtat(r);
      setErreur("");
    } catch (e) {
      setErreur(e.message);
    }
  }, [id]);

  useEffect(() => { charger(); }, [charger]);
  // Lecture régulière : chaque seconde pendant la partie, toutes les 2 s en salle d'attente.
  useEffect(() => {
    const statut = etat?.defi?.statut;
    if (statut === "fini" || statut === "annule") return undefined;
    const t = setTimeout(charger, statut === "attente" ? 2000 : 1000);
    return () => clearTimeout(t);
  }, [etat, charger]);
  useEffect(() => { const t = setInterval(() => setTic((x) => x + 1), 200); return () => clearInterval(t); }, []);

  const q = etat?.question || null;
  const cleQ = q ? `${q.etape}:${q.index}` : "";
  const reste = q ? Math.max(0, q.fin - (Date.now() + decalage.current)) : 0;
  void tic;

  const repondre = useCallback(async (choix) => {
    if (!q || envoyee.current === cleQ) return;
    envoyee.current = cleQ;
    try {
      const r = await appel("defiRepondre", { id, etape: q.etape, index: q.index, choix });
      setRetour({ cle: cleQ, choix, ...r });
      jouerSon(r.juste ? "bon" : "pose");
      setTimeout(() => { setRetour(null); charger(); }, r.juste ? 900 : 1500);
    } catch {
      setTimeout(charger, 300);
    }
  }, [q, cleQ, id, charger]);

  // Jeu : envoi du score (fin de partie ou fin du temps).
  const scoreJeu = useRef(0);
  const repondreJeu = useCallback(async (score) => {
    if (!q || envoyee.current === cleQ) return;
    envoyee.current = cleQ;
    try {
      const rr = await appel("defiRepondre", { id, etape: q.etape, index: q.index, score: Math.round(score || 0) });
      setRetour({ cle: cleQ, ...rr });
      jouerSon(rr.points > 0 ? "victoire" : "pose");
      setTimeout(() => { setRetour(null); scoreJeu.current = 0; charger(); }, 2200);
    } catch {
      setTimeout(charger, 300);
    }
  }, [q, cleQ, id, charger]);
  // Temps écoulé sans réponse : réponse vide (0 point) ; jeu : le dernier score de la partie.
  useEffect(() => {
    if (!q || reste > 0 || envoyee.current === cleQ) return;
    if (q.jeu) repondreJeu(scoreJeu.current); else repondre("");
  }, [q, reste, cleQ, repondre, repondreJeu]);

  const fini = etat && (etat.defi.statut === "fini" || etat.moi?.termine);
  useEffect(() => {
    if (!fini || fete.current || !etat?.moi) return;
    fete.current = true;
    const rang = etat.classement.findIndex((x) => x.user === user?.id);
    jouerSon("victoire");
    if (rang === 0 || etat.defi.mode === "solo") confetti({ particleCount: 110, spread: 80, origin: { y: 0.4 } });
  }, [fini, etat, user?.id]);

  const faire = async (nom, donnees) => {
    try { await appel(nom, { id, ...donnees }); charger(); } catch (e) { toast({ title: e.message, variant: "destructive" }); }
  };
  const quitter = async () => {
    if (etat?.defi?.statut === "en_cours" && !fini && !(await confirmFr("Quitter le défi ? Vos points actuels sont gardés."))) return;
    try { await appel("defiQuitter", { id }); } catch { /* déjà parti */ }
    onQuitter();
  };

  if (erreur && !etat) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Entete titre="Défi" onRetour={onQuitter} />
        <p className="rounded-2xl border border-border p-4">{erreur}</p>
      </main>
    );
  }
  if (!etat) return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;

  const { defi, joueurs, classement, moi, attente } = etat;
  const titreDefi = defi.mode === "solo" ? (estJeu(defi.etapes[0]?.type) ? NOMS_ETAPES[defi.etapes[0].type] : "Bible Trivia solo") : defi.mode === "jour" ? "Défi du jour" : `Défi ${defi.code}`;

  // Salle d'attente
  if (defi.statut === "attente") {
    const createur = defi.createur === user?.id;
    const presents = joueurs.filter((j) => !j.quitte);
    const partager = async () => {
      const lien = `${window.location.origin}/jeux-en-ligne?defi=${defi.id}`;
      const r = await partagerTexte({ titre: "Défi en ligne", texte: `Rejoins mon défi biblique sur l'appli Chay : code ${defi.code}\n${lien}` }).catch(() => null);
      if (r === "copie") toast({ title: "Invitation copiée" });
    };
    return (
      <main className="mx-auto max-w-3xl px-4 py-6 md:py-10">
        <Entete titre="Salle d'attente" onRetour={quitter} />
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-5 text-center">
            <div className="text-sm text-foreground/60">Code du défi</div>
            <div className="my-1 font-display text-4xl font-extrabold tracking-[0.35em]">{defi.code}</div>
            <button type="button" onClick={partager} className="inline-flex items-center gap-2 text-sm font-bold text-primary"><Copy className="h-4 w-4" /> Partager le code</button>
          </div>
          <div className="text-sm text-foreground/60">{defi.etapes.map((e, i) => `${i + 1}. ${libelleEtape(e)}`).join(" · ")}</div>
          {moi ? (
            <>
              <ul className="space-y-2">
                {presents.map((j, i) => (
                  <li key={j.user} className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2.5">
                    <Avatar nom={j.nom} photo={j.photo} i={i} />
                    <span className="min-w-0 flex-1 break-words font-bold">{j.nom}{j.user === user?.id ? " (vous)" : ""}</span>
                    <span className={`shrink-0 text-sm font-bold ${j.pret ? "text-emerald-600 dark:text-emerald-400" : "text-foreground/50"}`}>{j.pret ? "prêt" : "arrive…"}</span>
                  </li>
                ))}
                {Array.from({ length: Math.max(0, Math.min(defi.max, 10) - presents.length) }).slice(0, 3).map((_, k) => (
                  <li key={`libre${k}`} className="rounded-2xl border border-dashed border-border px-3 py-2.5 text-sm text-foreground/40">Place libre</li>
                ))}
              </ul>
              <p className="text-center text-sm text-foreground/60">Le défi démarre quand tous sont prêts (au moins 2){createur ? ", ou quand vous le lancez" : ""}.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => faire("defiPret", { pret: !moi.pret })} className={`min-h-12 flex-1 rounded-full px-5 font-extrabold ${moi.pret ? "border border-border" : "bg-[#f5c84c] text-[#3a2600]"}`}>
                  {moi.pret ? "Je ne suis plus prêt" : "Je suis prêt"}
                </button>
                {createur && (
                  <button type="button" onClick={() => faire("defiLancer")} disabled={presents.filter((j) => j.pret).length < 2} className="min-h-12 flex-1 rounded-full bg-primary px-5 font-extrabold text-primary-foreground disabled:opacity-50">
                    Lancer maintenant
                  </button>
                )}
              </div>
            </>
          ) : (
            <button type="button" onClick={async () => { try { await appel("defiRejoindre", { id: defi.id }); charger(); } catch (e) { toast({ title: e.message, variant: "destructive" }); } }}
              className="min-h-12 w-full rounded-full bg-[#f5c84c] px-5 font-extrabold text-[#3a2600]">Rejoindre le défi</button>
          )}
        </div>
      </main>
    );
  }

  if (defi.statut === "annule") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-6">
        <Entete titre={titreDefi} onRetour={onQuitter} />
        <p className="rounded-2xl border border-border p-4">Ce défi a été annulé.</p>
      </main>
    );
  }

  // Fin (moi) ou défi terminé : podium et classement
  if (fini || !moi) {
    const podium = classement.slice(0, 3);
    const rang = classement.findIndex((x) => x.user === user?.id);
    const encore = defi.statut !== "fini" && defi.mode === "multi";
    return (
      <main className="mx-auto max-w-3xl px-4 py-6 md:py-10">
        <Entete titre={titreDefi} onRetour={onQuitter} />
        <div className="space-y-5">
          {moi && (
            <div className="rounded-2xl bg-gradient-to-br from-[#3a2a6a] to-[#5a1e4e] p-5 text-center text-white">
              <div className="text-5xl">{rang === 0 && defi.mode !== "solo" ? "🏆" : "🎉"}</div>
              <div className="mt-1 font-display text-2xl font-extrabold">{moi.points.toLocaleString("fr-FR")} points</div>
              <div className="text-sm text-white/75">
                {defi.mode === "solo" ? (estJeu(defi.etapes[0]?.type) ? "Partie terminée" : `${moi.reponses.filter((r) => r.ok).length} bonnes réponses sur ${moi.reponses.length}`) : rang >= 0 ? `${rang + 1}e sur ${classement.length}` : ""} · ajoutés au classement en ligne
              </div>
            </div>
          )}
          {encore && <p className="flex items-center gap-2 text-sm text-foreground/60"><Loader2 className="h-4 w-4 animate-spin" /> Les autres joueurs finissent : le classement se met à jour.</p>}
          {defi.mode !== "solo" && podium.length > 1 && (
            <div className="flex items-end justify-center gap-3" aria-label="Podium">
              {[1, 0, 2].filter((k) => podium[k]).map((k) => (
                <div key={podium[k].user} className="flex w-24 min-w-0 flex-col items-center gap-1 text-center">
                  <Avatar nom={podium[k].nom} photo={podium[k].photo} i={k} taille="h-12 w-12" />
                  <span className="w-full truncate text-sm font-bold">{podium[k].nom}</span>
                  <div className={`grid w-full place-items-center rounded-t-xl font-display text-xl font-extrabold text-[#3a2600] ${k === 0 ? "h-24 bg-[#f5c84c]" : k === 1 ? "h-16 bg-[#d9dde6]" : "h-12 bg-[#e8b07a]"}`}>{k + 1}</div>
                </div>
              ))}
            </div>
          )}
          {defi.mode !== "solo" && <Classement lignes={classement} moiId={user?.id} grand />}
          <button type="button" onClick={onQuitter} className="min-h-12 w-full rounded-full bg-primary px-5 font-extrabold text-primary-foreground">Retour aux jeux en ligne</button>
        </div>
      </main>
    );
  }

  // Entre deux étapes : classement provisoire
  if (attente) {
    const suite = defi.etapes[attente.etape + 1];
    const s = Math.max(0, Math.ceil((attente.jusqua - (Date.now() + decalage.current)) / 1000));
    return (
      <main className="mx-auto max-w-3xl px-4 py-6 md:py-10">
        <Entete titre={`Après l'étape ${attente.etape + 1}`} onRetour={quitter} />
        <div className="space-y-4">
          <Classement lignes={classement} moiId={user?.id} />
          <p className="flex items-center gap-2 text-sm text-foreground/60">
            <Loader2 className="h-4 w-4 animate-spin" />
            {suite ? `Étape suivante : ${NOMS_ETAPES[suite.type]}` : "Dernière étape"} — en attente des autres joueurs{defi.mode === "multi" && s > 0 ? ` (${s} s au plus)` : ""}.
          </p>
        </div>
      </main>
    );
  }

  // Question
  if (!q) return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-7 w-7 animate-spin text-primary" /></div>;
  // Jeu : une partie ; le score part à la fin de la partie, ou à la fin du temps (dernier score).
  if (q.jeu && COMPOSANTS_JEUX[q.type]) {
    const Jeu = COMPOSANTS_JEUX[q.type];
    const secondesJ = Math.ceil(reste / 1000);
    const rj = retour && retour.cle === cleQ ? retour : null;
    return (
      <main className="mx-auto max-w-3xl px-3 py-4 md:py-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={quitter} aria-label="Quitter le défi" title="Quitter" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border hover:bg-muted"><X className="h-5 w-5" /></button>
          <span className="min-w-0 flex-1 text-sm font-bold text-foreground/70">{defi.etapes.length > 1 ? `Étape ${q.etape + 1}/${defi.etapes.length} · ` : ""}{NOMS_ETAPES[q.type]}</span>
          <span className={`shrink-0 rounded-full px-3 py-1 font-display text-lg font-extrabold tabular-nums ${secondesJ <= 10 ? "bg-destructive text-white" : "bg-[#f5c84c] text-[#3a2600]"}`} aria-label={`${secondesJ} secondes`}>
            {Math.floor(secondesJ / 60)}:{String(secondesJ % 60).padStart(2, "0")}
          </span>
        </div>
        {rj ? (
          <div className="rounded-2xl border border-border bg-card p-6 text-center" aria-live="polite">
            <div className="font-display text-3xl font-extrabold">+{rj.points} points</div>
            <div className="mt-1 text-sm text-foreground/60">Partie terminée · total {(rj.total || 0).toLocaleString("fr-FR")}</div>
          </div>
        ) : (
          <Jeu key={cleQ} graine={q.graine} onScore={(x) => { scoreJeu.current = x; }} onFin={(x) => { scoreJeu.current = x; setTimeout(() => repondreJeu(x), 900); }} />
        )}
      </main>
    );
  }
  const secondes = Math.ceil(reste / 1000);
  const r = retour && retour.cle === cleQ ? retour : null;
  const ontRepondu = joueurs.filter((j) => j.user !== user?.id && !j.quitte && ((j.etape === q.etape && j.question > q.index) || j.etape > q.etape));
  return (
    <main className="mx-auto max-w-3xl px-4 py-5 md:py-8">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={quitter} aria-label="Quitter le défi" title="Quitter" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border hover:bg-muted"><X className="h-5 w-5" /></button>
        <span className="min-w-0 flex-1 text-sm font-bold text-foreground/70">
          {defi.etapes.length > 1 ? `Étape ${q.etape + 1}/${defi.etapes.length} · ` : ""}{NOMS_ETAPES[q.type]} · Question {q.index + 1}/{q.total}
        </span>
        <span className={`shrink-0 rounded-full px-3 py-1 font-display text-lg font-extrabold tabular-nums ${secondes <= 5 ? "bg-destructive text-white" : "bg-[#f5c84c] text-[#3a2600]"}`} aria-label={`${secondes} secondes`}>0:{String(secondes).padStart(2, "0")}</span>
      </div>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full rounded-full bg-[#f5c84c] transition-[width] duration-200" style={{ width: `${Math.min(100, (reste / etat.duree) * 100)}%` }} />
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={cleQ} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
          <h2 className="rounded-2xl border border-border bg-card p-4 font-display text-xl font-extrabold leading-snug">{q.texte}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {["A", "B", "C", "D"].map((l) => {
              const choisi = r && r.choix === l;
              const bonne = r && r.bonne === l;
              return (
                <button key={l} type="button" disabled={Boolean(r) || envoyee.current === cleQ} onClick={() => repondre(l)}
                  className={`flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left font-bold transition ${bonne ? "border-emerald-500 bg-emerald-500/15" : choisi ? "border-destructive bg-destructive/10" : "border-border bg-card hover:border-primary"}`}>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted font-extrabold">{l}</span>
                  <span className="min-w-0 flex-1 break-words">{q.options[l]}</span>
                  {bonne && <Check className="h-5 w-5 shrink-0 text-emerald-600" />}
                </button>
              );
            })}
          </div>
          <div aria-live="polite" aria-atomic="true" className="min-h-6 text-center font-extrabold">
            {r && (r.juste ? <span className="text-emerald-600 dark:text-emerald-400">Bonne réponse ! +{r.points}</span> : <span className="text-destructive">{r.choix ? "Raté" : "Temps écoulé"} · bonne réponse : {r.bonne}</span>)}
          </div>
          {defi.mode === "multi" && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-foreground/60">
              {ontRepondu.length ? ontRepondu.map((j) => <span key={j.user} className="rounded-full bg-muted px-2.5 py-1">{j.nom} a répondu</span>) : <span>Les autres réfléchissent…</span>}
              <span className="ml-auto shrink-0 font-bold">{moi.points.toLocaleString("fr-FR")} pts</span>
            </div>
          )}
          {defi.mode !== "multi" && <div className="text-right text-sm font-bold text-foreground/60">{moi.points.toLocaleString("fr-FR")} pts</div>}
          <p className="text-center text-xs text-foreground/50">Le plus rapide marque le plus : 1 000 points tout de suite, 500 à la dernière seconde.</p>
        </motion.div>
      </AnimatePresence>
    </main>
  );
}

export default function JeuxEnLigne() {
  const [params, setParams] = useSearchParams();
  const defiId = params.get("defi");
  const [creer, setCreer] = useState(false);
  const ouvrir = useCallback((id) => { setCreer(false); setParams({ defi: id }); }, [setParams]);
  const menu = useCallback(() => { setCreer(false); setParams({}); }, [setParams]);
  const cle = useMemo(() => defiId || (creer ? "creer" : "menu"), [defiId, creer]);
  if (defiId) return <Partie key={cle} id={defiId} onQuitter={menu} />;
  if (creer) return <Creer onRetour={menu} onOuvrir={ouvrir} />;
  return <Menu onOuvrir={ouvrir} onCreer={() => setCreer(true)} />;
}
