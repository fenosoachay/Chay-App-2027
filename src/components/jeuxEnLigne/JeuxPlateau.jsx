// 1.4.38 — Jeux en ligne : Échecs éclair, Dames, Chay Ludo, Dominos, Bataille navale (contre l'ordinateur ou au
// score). Score de 0 à 1 000 (onScore pendant la partie, onFin à la fin).
import React, { useEffect, useMemo, useState } from "react";
import * as E from "@/lib/echecs";
import * as D from "@/lib/dames";
import { aleatoire } from "./commun";
import { Bandeau } from "./JeuxBilles";
import { jouerSon } from "@/lib/sonsJeu";

const borne = (x, a, b) => Math.max(a, Math.min(b, x));

// ─────────────────────────────── Échecs éclair ───────────────────────────────
export function Echecs({ graine, onScore, onFin }) {
  const rnd = useMemo(() => aleatoire(graine), [graine]);
  const [e, setE] = useState(() => E.depart());
  const [choix, setChoix] = useState(null);
  const [fini, setFini] = useState("");
  const score = (pos) => borne(Math.round(500 + E.materiel(pos) * 40), 0, 950);
  const terminer = (pos, texte, s) => { setFini(texte); onFin?.(s); };
  useEffect(() => {
    if (fini || e.tour !== "b") return undefined;
    const t = setTimeout(() => {
      const m = E.coupOrdinateur(e, rnd);
      if (!m) return;
      const n = E.jouer(e, m);
      jouerSon(n.prise ? "pose" : "clic");
      setE(n);
      onScore?.(score(n));
      const f = E.fin(n);
      if (f === "mat") terminer(n, "Échec et mat : l'ordinateur gagne.", 80);
      else if (f === "pat") terminer(n, "Pat : partie nulle.", 500);
      else if (n.demi >= 100) terminer(n, "Fin de la partie (50 coups).", score(n));
    }, 350);
    return () => clearTimeout(t);
  }, [e, fini]); // eslint-disable-line react-hooks/exhaustive-deps
  const legaux = useMemo(() => (e.tour === "w" && !fini ? E.coups(e) : []), [e, fini]);
  const cibles = choix === null ? [] : legaux.filter((m) => m.de === choix).map((m) => m.a);
  const toucher = (i) => {
    if (fini || e.tour !== "w") return;
    if (choix !== null && cibles.includes(i)) {
      const m = legaux.find((x) => x.de === choix && x.a === i);
      const n = E.jouer(e, m);
      jouerSon(n.prise ? "bon" : "clic");
      setE(n); setChoix(null);
      onScore?.(score(n));
      const f = E.fin(n);
      if (f === "mat") terminer(n, "Échec et mat ! Vous gagnez.", 1000);
      else if (f === "pat") terminer(n, "Pat : partie nulle.", 500);
      return;
    }
    setChoix(e.p[i] && E.couleur(e.p[i]) === "w" ? i : null);
  };
  const echec = !fini && E.enEchec(e);
  return (
    <div>
      <Bandeau gauche={fini || (e.tour === "w" ? (echec ? "Vous êtes en échec !" : "À vous (blancs)") : "L'ordinateur réfléchit…")} droite={`Matériel ${E.materiel(e) > 0 ? "+" : ""}${Math.round(E.materiel(e))}`} aide="Touchez une pièce puis sa case d'arrivée. Mat = 1 000 points ; sinon les points suivent le matériel." />
      <div className="mx-auto grid aspect-square w-full max-w-md grid-cols-8 overflow-hidden rounded-xl border border-border" role="grid" aria-label="Échiquier">
        {e.p.map((q, i) => {
          const clair = (Math.floor(i / 8) + (i % 8)) % 2 === 0;
          return (
            <button key={i} type="button" onClick={() => toucher(i)} aria-label={`Case ${String.fromCharCode(97 + (i % 8))}${8 - Math.floor(i / 8)}${q ? ` ${q}` : ""}`}
              className={`relative grid aspect-square place-items-center text-[min(8vw,2.4rem)] leading-none ${clair ? "bg-[#f0d9b5]" : "bg-[#b58863]"} ${choix === i ? "ring-4 ring-inset ring-yellow-400" : ""}`}>
              <span className={E.couleur(q) === "w" ? "text-white [text-shadow:0_0_2px_#000,0_0_1px_#000]" : "text-black"}>{q ? E.SYMBOLES[q] : ""}</span>
              {cibles.includes(i) && <span className="absolute h-3 w-3 rounded-full bg-emerald-600/70" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────── Dames ───────────────────────────────
export function Dames({ graine, onScore, onFin }) {
  const rnd = useMemo(() => aleatoire(graine), [graine]);
  const [e, setE] = useState(() => D.depart());
  const [choix, setChoix] = useState(null);
  const [encore, setEncore] = useState(null);
  const [fini, setFini] = useState("");
  const score = (pos) => borne(Math.round(500 + (D.compte(pos, "w") - D.compte(pos, "b")) * 60), 0, 950);
  const verifier = (pos) => {
    const g = D.gagnant(pos);
    if (g === "w") { setFini("Vous gagnez !"); onFin?.(1000); return true; }
    if (g === "b") { setFini("L'ordinateur gagne."); onFin?.(80); return true; }
    if (pos.coups >= 80) { setFini("Fin de la partie (80 coups)."); onFin?.(score(pos)); return true; }
    return false;
  };
  useEffect(() => {
    if (fini || e.tour !== "b") return undefined;
    const t = setTimeout(() => {
      const m = D.coupOrdinateur(e, rnd);
      if (!m) { verifier(e); return; }
      const n = D.toutJouer(e, m);
      jouerSon(m.prise !== undefined ? "pose" : "clic");
      setE(n); onScore?.(score(n)); verifier(n);
    }, 400);
    return () => clearTimeout(t);
  }, [e, fini]); // eslint-disable-line react-hooks/exhaustive-deps
  const legaux = useMemo(() => (e.tour === "w" && !fini ? D.coups(e, encore) : []), [e, fini, encore]);
  const depuis = encore ?? choix;
  const cibles = depuis === null ? [] : legaux.filter((m) => m.de === depuis).map((m) => m.a);
  const toucher = (i) => {
    if (fini || e.tour !== "w") return;
    if (depuis !== null && cibles.includes(i)) {
      const m = legaux.find((x) => x.de === depuis && x.a === i);
      const r = D.jouer(e, m);
      jouerSon(m.prise !== undefined ? "bon" : "clic");
      setE(r.e); setEncore(r.encore); setChoix(null);
      onScore?.(score(r.e));
      if (r.encore === null) verifier(r.e);
      return;
    }
    if (encore === null) setChoix(e.p[i]?.c === "w" && legaux.some((m) => m.de === i) ? i : null);
  };
  const obligatoire = legaux.some((m) => m.prise !== undefined);
  return (
    <div>
      <Bandeau gauche={fini || (e.tour === "w" ? (obligatoire ? "Prise obligatoire !" : "À vous (blancs)") : "L'ordinateur joue…")} droite={`${D.compte(e, "w") | 0} contre ${D.compte(e, "b") | 0}`} aide="Touchez un pion puis sa case. On doit prendre quand c'est possible ; au bout, le pion devient dame." />
      <div className="mx-auto grid aspect-square w-full max-w-md grid-cols-8 overflow-hidden rounded-xl border border-border" role="grid" aria-label="Damier">
        {e.p.map((q, i) => {
          const fonce = (Math.floor(i / 8) + (i % 8)) % 2 === 1;
          return (
            <button key={i} type="button" onClick={() => toucher(i)} disabled={!fonce} aria-label={`Case ${i}${q ? ` pion ${q.c === "w" ? "blanc" : "noir"}${q.dame ? " dame" : ""}` : ""}`}
              className={`relative grid aspect-square place-items-center ${fonce ? "bg-[#6b4423]" : "bg-[#f3e1c0]"} ${depuis === i ? "ring-4 ring-inset ring-yellow-400" : ""}`}>
              {q && (
                <span className={`grid h-[78%] w-[78%] place-items-center rounded-full border-4 text-xs font-black ${q.c === "w" ? "border-[#d6cbb5] bg-[#fbf6ea] text-[#7a5b16]" : "border-[#111] bg-[#2b2b2b] text-[#f5c84c]"}`}>{q.dame ? "♛" : ""}</span>
              )}
              {cibles.includes(i) && <span className="absolute h-3 w-3 rounded-full bg-emerald-500" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────── Bataille navale ───────────────────────────────
export function BatailleNavale({ graine, onScore, onFin }) {
  const N = 8;
  const bateaux = useMemo(() => {
    const rnd = aleatoire(graine);
    const grille = Array(N * N).fill(-1);
    const liste = [];
    [4, 3, 3, 2, 2].forEach((t, k) => {
      for (let essai = 0; essai < 500; essai++) {
        const h = rnd() < 0.5;
        const l = Math.floor(rnd() * (h ? N : N - t + 1)); const c = Math.floor(rnd() * (h ? N - t + 1 : N));
        const cases = Array.from({ length: t }, (_, i) => (h ? l * N + c + i : (l + i) * N + c));
        if (cases.every((x) => grille[x] === -1)) { cases.forEach((x) => { grille[x] = k; }); liste.push(cases); break; }
      }
    });
    return { grille, liste };
  }, [graine]);
  const [tirs, setTirs] = useState(() => new Set());
  const [fini, setFini] = useState(false);
  const touches = [...tirs].filter((x) => bateaux.grille[x] >= 0).length;
  const total = bateaux.liste.reduce((s, b) => s + b.length, 0);
  const coules = bateaux.liste.filter((b) => b.every((x) => tirs.has(x))).length;
  const scoreDe = (n, t) => Math.round(1000 * borne((64 - n) / (64 - total), 0, 1) * (t / total));
  const tirer = (i) => {
    if (fini || tirs.has(i)) return;
    const n = new Set(tirs); n.add(i); setTirs(n);
    const t = [...n].filter((x) => bateaux.grille[x] >= 0).length;
    jouerSon(bateaux.grille[i] >= 0 ? "bon" : "clic");
    const s = scoreDe(n.size, t);
    onScore?.(s);
    if (t === total) { setFini(true); onFin?.(s); }
  };
  return (
    <div>
      <Bandeau gauche={`Bateaux coulés : ${coules} / ${bateaux.liste.length}`} droite={`${tirs.size} tirs`} aide={fini ? "Flotte coulée !" : `Touchez les cases pour tirer. Moins de tirs = plus de points (${touches}/${total} touchés).`} />
      <div className="mx-auto grid aspect-square w-full max-w-md grid-cols-8 gap-1 rounded-xl bg-[#0c4a6e] p-1.5" role="grid" aria-label="Mer">
        {Array.from({ length: N * N }, (_, i) => {
          const tire = tirs.has(i); const touche = tire && bateaux.grille[i] >= 0;
          const coule = touche && bateaux.liste[bateaux.grille[i]].every((x) => tirs.has(x));
          return (
            <button key={i} type="button" onClick={() => tirer(i)} aria-label={`Case ${String.fromCharCode(65 + (i % N))}${Math.floor(i / N) + 1}${tire ? (touche ? " touché" : " à l'eau") : ""}`}
              className={`grid aspect-square place-items-center rounded-md text-lg font-black ${coule ? "bg-[#7f1d1d] text-white" : touche ? "bg-[#ef4444] text-white" : tire ? "bg-[#38bdf8]/40 text-white/80" : "bg-[#0ea5e9] hover:bg-[#38bdf8]"}`}>
              {touche ? "✕" : tire ? "•" : ""}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────── Dominos ───────────────────────────────
function Domino({ a, b, petit = false, onClick, actif }) {
  const Tag = onClick ? "button" : "span";
  const Demi = ({ n }) => <span className="grid h-full w-1/2 place-items-center">{n}</span>;
  return (
    <Tag type={onClick ? "button" : undefined} onClick={onClick} aria-label={`Domino ${a}-${b}`}
      className={`inline-flex ${petit ? "h-7 w-14 text-sm" : "h-10 w-20 text-lg"} items-stretch divide-x divide-[#a89f8a] rounded-md border-2 font-black ${actif ? "border-emerald-500 bg-[#fffdf5] text-[#1f2937]" : "border-[#a89f8a] bg-[#f5efe0] text-[#1f2937]"} ${onClick && !actif ? "opacity-50" : ""}`}>
      <Demi n={a} /><Demi n={b} />
    </Tag>
  );
}

export function Dominos({ graine, onScore, onFin }) {
  const depart = useMemo(() => {
    const rnd = aleatoire(graine);
    const jeu = []; for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) jeu.push([a, b]);
    for (let i = jeu.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [jeu[i], jeu[j]] = [jeu[j], jeu[i]]; }
    return { moi: jeu.slice(0, 7), ordi: jeu.slice(7, 14), pioche: jeu.slice(14) };
  }, [graine]);
  const [s, setS] = useState(() => ({ ...depart, chaine: [], tour: "moi", passes: 0, fini: "" }));
  const bouts = (ch) => (ch.length ? [ch[0][0], ch[ch.length - 1][1]] : null);
  const possibles = (main, ch) => main.map((t, i) => ({ t, i })).filter(({ t }) => { const b = bouts(ch); return !b || t.includes(b[0]) || t.includes(b[1]); });
  const poser = (ch, t, cote) => {
    const b = bouts(ch);
    if (!b) return [[t[0], t[1]]];
    if (cote === "g") return [[t[1] === b[0] ? t[0] : t[1], b[0]], ...ch];
    return [...ch, [b[1], t[0] === b[1] ? t[1] : t[0]]];
  };
  const points = (main) => main.reduce((x, t) => x + t[0] + t[1], 0);
  const finir = (st) => {
    let txt; let sc;
    if (!st.moi.length) { txt = "Vous avez posé tous vos dominos !"; sc = 650 + Math.min(350, points(st.ordi) * 10); }
    else if (!st.ordi.length) { txt = "L'ordinateur a fini le premier."; sc = Math.max(0, 300 - points(st.moi) * 8); }
    else { const a = points(st.moi); const b = points(st.ordi); txt = `Partie bloquée : ${a} points contre ${b}.`; sc = a < b ? 700 : a === b ? 450 : 250; }
    onFin?.(sc);
    return { ...st, fini: txt };
  };
  const apres = (st) => { if (!st.moi.length || !st.ordi.length || st.passes >= 2) return finir(st); return st; };
  // Tour de l'ordinateur : le domino le plus lourd qui se pose ; sinon pioche ; sinon passe.
  useEffect(() => {
    if (s.fini || s.tour !== "ordi") return undefined;
    const t = setTimeout(() => {
      setS((st) => {
        let ordi = st.ordi.slice(); let pioche = st.pioche.slice(); let ch = st.chaine;
        let p = possibles(ordi, ch);
        while (!p.length && pioche.length) { ordi.push(pioche.pop()); p = possibles(ordi, ch); }
        if (!p.length) return apres({ ...st, ordi, pioche, tour: "moi", passes: st.passes + 1 });
        p.sort((x, y) => (y.t[0] + y.t[1]) - (x.t[0] + x.t[1]));
        const { t: tuile, i } = p[0];
        const b = bouts(ch);
        ch = poser(ch, tuile, b && tuile.includes(b[1]) ? "d" : "g");
        ordi = ordi.filter((_, k) => k !== i);
        jouerSon("pose");
        return apres({ ...st, ordi, pioche, chaine: ch, tour: "moi", passes: 0 });
      });
    }, 600);
    return () => clearTimeout(t);
  }, [s.tour, s.fini]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onScore?.(Math.max(0, 500 - points(s.moi) * 6 + (14 - s.moi.length) * 20)); }, [s.moi.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const [enAttente, setEnAttente] = useState(null); // domino qui va des deux côtés : choisir
  const jouerMoi = (i, cote) => {
    setEnAttente(null);
    setS((st) => {
      const t = st.moi[i];
      jouerSon("bon");
      return apres({ ...st, moi: st.moi.filter((_, k) => k !== i), chaine: poser(st.chaine, t, cote), tour: "ordi", passes: 0 });
    });
  };
  const toucher = (i) => {
    if (s.fini || s.tour !== "moi") return;
    const t = s.moi[i]; const b = bouts(s.chaine);
    if (!b) return jouerMoi(i, "d");
    const g = t.includes(b[0]); const d = t.includes(b[1]);
    if (g && d && b[0] !== b[1]) return setEnAttente(i);
    if (g || d) return jouerMoi(i, d ? "d" : "g");
    return undefined;
  };
  const jouables = new Set(possibles(s.moi, s.chaine).map((x) => x.i));
  const piocher = () => {
    setS((st) => {
      if (possibles(st.moi, st.chaine).length) return st;
      if (!st.pioche.length) return apres({ ...st, tour: "ordi", passes: st.passes + 1 });
      const pioche = st.pioche.slice(); const moi = [...st.moi, pioche.pop()];
      return { ...st, moi, pioche };
    });
  };
  return (
    <div className="space-y-3">
      <Bandeau gauche={s.fini || (s.tour === "moi" ? "À vous de poser" : "L'ordinateur joue…")} droite={`Ordi : ${s.ordi.length} · pioche : ${s.pioche.length}`} aide="Posez un domino qui a le même chiffre qu'un bout de la chaîne. Rien à poser : piochez." />
      <div className="flex min-h-20 flex-wrap items-center gap-1 rounded-xl bg-[#14532d] p-2" aria-label="Chaîne">
        {s.chaine.length ? s.chaine.map((t, k) => <Domino key={k} a={t[0]} b={t[1]} petit />) : <span className="text-sm text-white/70">La chaîne est vide : posez n'importe quel domino.</span>}
      </div>
      {enAttente !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">Poser de quel côté ?</span>
          <button type="button" onClick={() => jouerMoi(enAttente, "g")} className="rounded-full border border-border px-4 py-2 font-bold">À gauche</button>
          <button type="button" onClick={() => jouerMoi(enAttente, "d")} className="rounded-full border border-border px-4 py-2 font-bold">À droite</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2" aria-label="Votre main">
        {s.moi.map((t, i) => <Domino key={`${t[0]}${t[1]}`} a={t[0]} b={t[1]} actif={jouables.has(i) && s.tour === "moi"} onClick={() => toucher(i)} />)}
      </div>
      {s.tour === "moi" && !s.fini && !jouables.size && (
        <button type="button" onClick={piocher} className="rounded-full bg-primary px-5 py-2.5 font-bold text-primary-foreground">{s.pioche.length ? "Piocher" : "Passer"}</button>
      )}
    </div>
  );
}

// ─────────────────────────────── Chay Ludo ───────────────────────────────
// Circuit de 40 cases (bord d'une grille 11 × 11), 4 couleurs, 2 pions chacune ; un 6 pour sortir ; arriver sur
// un pion adverse le renvoie à la maison (sauf sur les cases de départ) ; 4 cases d'arrivée ; 6 = on rejoue.
const COULEURS_LUDO = [{ nom: "Vous", c: "#2563eb" }, { nom: "Rouge", c: "#dc2626" }, { nom: "Vert", c: "#16a34a" }, { nom: "Jaune", c: "#ca8a04" }];
const CIRCUIT = (() => {
  const out = [];
  for (let c = 0; c < 10; c++) out.push([10, c]); // bas, gauche -> droite
  for (let l = 10; l > 0; l--) out.push([l, 10]); // droite, bas -> haut
  for (let c = 10; c > 0; c--) out.push([0, c]); // haut, droite -> gauche
  for (let l = 0; l < 10; l++) out.push([l, 0]); // gauche, haut -> bas
  return out; // 40 cases
})();
const DEPARTS = [1, 11, 21, 31];
// Arrivée : en diagonale depuis le coin qui précède son départ, vers la maison au centre.
const ARRIVEES = [[[9, 1], [8, 2], [7, 3], [6, 4]], [[9, 9], [8, 8], [7, 7], [6, 6]], [[1, 9], [2, 8], [3, 7], [4, 6]], [[1, 1], [2, 2], [3, 3], [4, 4]]];
// pas : -1 = maison ; 0..39 = sur le circuit (depuis son départ) ; 40..43 = arrivée ; 44 = fini.
const caseCircuit = (joueur, pas) => (DEPARTS[joueur] + pas) % 40;

export function ChayLudo({ graine, onScore, onFin }) {
  const rnd = useMemo(() => aleatoire(graine), [graine]);
  const [s, setS] = useState(() => ({ pions: [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], tour: 0, de: null, rang: [], fini: false, msg: "Lancez le dé" }));
  const occupe = (pions, joueur, pas) => {
    if (pas < 0 || pas >= 40) return [];
    const ici = caseCircuit(joueur, pas); const out = [];
    pions.forEach((pp, j) => { if (j !== joueur) pp.forEach((x, k) => { if (x >= 0 && x < 40 && caseCircuit(j, x) === ici) out.push([j, k]); }); });
    return out;
  };
  const deplacables = (pions, joueur, de) => pions[joueur].map((x, k) => ({ x, k })).filter(({ x }) => (x === -1 ? de === 6 : x < 44 && x + de <= 44)).map(({ k }) => k);
  const avancer = (st, joueur, k, de) => {
    const pions = st.pions.map((p) => p.slice());
    const x = pions[joueur][k];
    const n = x === -1 ? 0 : x + de;
    pions[joueur][k] = n;
    let msg = "";
    if (n < 40 && !DEPARTS.includes(caseCircuit(joueur, n))) {
      for (const [j, kk] of occupe(pions, joueur, n)) { pions[j][kk] = -1; msg = `${COULEURS_LUDO[joueur].nom} renvoie ${COULEURS_LUDO[j].nom} à la maison !`; jouerSon(joueur === 0 ? "bon" : "pose"); }
    }
    const rang = st.rang.slice();
    if (pions[joueur].every((p) => p === 44) && !rang.includes(joueur)) rang.push(joueur);
    return { pions, rang, msg };
  };
  const progresMoi = (pions) => pions[0].reduce((a, x) => a + (x < 0 ? 0 : x + 1), 0) / 90;
  const scoreDe = (st) => (st.rang.includes(0) ? [1000, 650, 350, 150][st.rang.indexOf(0)] : Math.round(100 + progresMoi(st.pions) * 500));
  const suivant = (st, rejoue) => {
    if (st.rang.includes(0) || st.rang.length >= 3) { const f = { ...st, fini: true, de: null }; onFin?.(scoreDe(f)); return f; }
    let t = rejoue ? st.tour : (st.tour + 1) % 4;
    while (st.rang.includes(t)) t = (t + 1) % 4;
    return { ...st, tour: t, de: null };
  };
  const lancer = () => {
    if (s.fini || s.tour !== 0 || s.de !== null) return;
    const de = 1 + Math.floor(rnd() * 6);
    jouerSon("clic");
    const d = deplacables(s.pions, 0, de);
    if (!d.length) { setS((st) => ({ ...suivant({ ...st, de }, false), msg: `${de} : aucun pion ne peut bouger.` })); return; }
    if (d.length === 1) { setS((st) => { const r = avancer(st, 0, d[0], de); const n = { ...st, ...r, msg: r.msg || `Vous avez fait ${de}.` }; onScore?.(scoreDe(n)); return suivant(n, de === 6); }); return; }
    setS((st) => ({ ...st, de, msg: `${de} : touchez le pion à avancer.` }));
  };
  const choisir = (k) => {
    if (s.tour !== 0 || s.de === null || !deplacables(s.pions, 0, s.de).includes(k)) return;
    setS((st) => { const r = avancer(st, 0, k, st.de); const n = { ...st, ...r, msg: r.msg || "" }; onScore?.(scoreDe(n)); return suivant(n, st.de === 6); });
  };
  // Tours de l'ordinateur : prendre si possible, sinon finir, sinon sortir, sinon avancer le plus avancé.
  useEffect(() => {
    if (s.fini || s.tour === 0) return undefined;
    const t = setTimeout(() => {
      setS((st) => {
        const j = st.tour; const de = 1 + Math.floor(rnd() * 6);
        const d = deplacables(st.pions, j, de);
        if (!d.length) return suivant({ ...st, msg: `${COULEURS_LUDO[j].nom} fait ${de}.` }, false);
        const val = (k) => { const x = st.pions[j][k]; const n = x === -1 ? 0 : x + de; return (occupe(st.pions, j, n).length ? 100 : 0) + (n === 44 ? 60 : 0) + (x === -1 ? 40 : 0) + n; };
        d.sort((a, b) => val(b) - val(a));
        const r = avancer(st, j, d[0], de);
        return suivant({ ...st, ...r, msg: r.msg || `${COULEURS_LUDO[j].nom} fait ${de}.` }, de === 6);
      });
    }, 650);
    return () => clearTimeout(t);
  }, [s.tour, s.fini, s.pions]); // eslint-disable-line react-hooks/exhaustive-deps
  const grille = Array.from({ length: 121 }, () => []);
  s.pions.forEach((pp, j) => pp.forEach((x, k) => {
    if (x < 0 || x >= 44) return;
    const [l, c] = x < 40 ? CIRCUIT[caseCircuit(j, x)] : ARRIVEES[j][x - 40];
    grille[l * 11 + c].push([j, k]);
  }));
  const surCircuit = new Set(CIRCUIT.map(([l, c]) => l * 11 + c));
  const arrivee = new Map(); ARRIVEES.forEach((a, j) => a.forEach(([l, c]) => arrivee.set(l * 11 + c, j)));
  const departs = new Map(DEPARTS.map((d, j) => { const [l, c] = CIRCUIT[d]; return [l * 11 + c, j]; }));
  const choixPossibles = s.tour === 0 && s.de !== null ? deplacables(s.pions, 0, s.de) : [];
  return (
    <div className="space-y-2">
      <Bandeau gauche={s.fini ? (s.rang.includes(0) ? `Vous finissez ${s.rang.indexOf(0) + 1}e !` : "Partie terminée") : s.tour === 0 ? "À vous" : `${COULEURS_LUDO[s.tour].nom} joue…`} droite={s.de ? `Dé : ${s.de}` : ""} aide={s.msg || "Un 6 pour sortir un pion ; arrivez sur un pion adverse pour le renvoyer."} />
      <div className="mx-auto grid aspect-square w-full max-w-md grid-cols-11 gap-[2px] rounded-xl bg-[#1e1b4b] p-1" aria-label="Plateau de Ludo">
        {grille.map((ici, i) => {
          const fond = departs.has(i) ? COULEURS_LUDO[departs.get(i)].c : arrivee.has(i) ? `${COULEURS_LUDO[arrivee.get(i)].c}88` : surCircuit.has(i) ? "#f1f5f9" : "transparent";
          return (
            <div key={i} className="relative grid aspect-square place-items-center rounded-[3px]" style={{ background: fond }}>
              {i === 60 && <span className="text-lg" aria-hidden="true">🏠</span>}
              {ici.map(([j, k]) => (
                <button key={`${j}${k}`} type="button" onClick={() => j === 0 && choisir(k)} aria-label={`Pion ${COULEURS_LUDO[j].nom}`}
                  className={`absolute h-[70%] w-[70%] rounded-full border-2 border-white ${j === 0 && choixPossibles.includes(k) ? "ring-2 ring-yellow-300 animate-pulse" : ""}`} style={{ background: COULEURS_LUDO[j].c }} />
              ))}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {COULEURS_LUDO.map((co, j) => (
          <span key={j} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-xs font-bold">
            <span className="h-3 w-3 rounded-full" style={{ background: co.c }} />{co.nom} · maison {s.pions[j].filter((x) => x === -1).length}
            {j === 0 && choixPossibles.some((k) => s.pions[0][k] === -1) && (
              <button type="button" onClick={() => choisir(s.pions[0].indexOf(-1))} className="ml-1 rounded-full bg-primary px-2 text-primary-foreground">Sortir</button>
            )}
          </span>
        ))}
      </div>
      <button type="button" onClick={lancer} disabled={s.fini || s.tour !== 0 || s.de !== null} className="min-h-12 w-full rounded-full bg-[#f5c84c] font-extrabold text-[#3a2600] disabled:opacity-50">
        {s.tour === 0 && s.de === null && !s.fini ? "🎲 Lancer le dé" : s.fini ? "Partie terminée" : "…"}
      </button>
    </div>
  );
}

// Tableau des jeux (pour la page des défis).
export const JEUX_PLATEAU = { echecs: Echecs, dames: Dames, bataille: BatailleNavale, dominos: Dominos, ludo: ChayLudo };
