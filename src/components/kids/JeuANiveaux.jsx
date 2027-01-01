// 1.4.33 — Cadre commun des jeux enfants à 9 niveaux (Labyrinthe, Points à relier, Relie, Différences) :
// choix du niveau par âge (3-4 ans, 5-6 ans, 7 ans et +), niveaux ouverts l'un après l'autre, étoiles gardées pour
// chaque enfant (ProfilEnfant.progres[jeu]), points au Score Board, écran de victoire (confettis, son).
// Le jeu lui-même est `enfant` : ({ niveau, partie, onGagne(etoiles) }) => écran ; `partie` change à chaque
// « Nouvelle partie » (graine).
import React, { useState } from "react";
import confetti from "@/lib/confettis";
import { motion } from "framer-motion";
import { ChevronRight, Lock, RotateCcw, Star } from "lucide-react";
import { enregistrerScore } from "@/lib/scoreBoard";
import { enregistrerProgres } from "@/lib/profilsEnfants";
import { jouerSon } from "@/lib/sonsJeu";
import { useBackHandler } from "@/hooks/useBackHandler";
import { AGES, NB_NIVEAUX, progresApres } from "@/lib/jeuxNiveaux";

export function Etoiles({ n, taille = "h-3.5 w-3.5" }) {
  return (
    <span className="flex justify-center gap-0.5" aria-label={`${n} étoile${n > 1 ? "s" : ""} sur 3`}>
      {[1, 2, 3].map((i) => (
        <Star key={i} className={`${taille} ${i <= n ? "fill-[#FFB400] text-[#FFB400]" : "text-foreground/25"}`} />
      ))}
    </span>
  );
}

const nouvelleGraine = () => Math.floor(Math.random() * 1e9) + 1;

export default function JeuANiveaux({ jeu, profil = null, consigne, couleur = "from-[#4A6CFE] to-[#8A56E2]", children }) {
  const progres = { niveau: 1, etoiles: {}, ...(profil?.progres?.[jeu] || {}) };
  const [niveau, setNiveau] = useState(null);
  const [graine, setGraine] = useState(1);
  const [fin, setFin] = useState(null); // étoiles gagnées
  const [, setVersion] = useState(0);

  useBackHandler(niveau !== null, () => { setNiveau(null); setFin(null); });

  const commencer = (n) => { setNiveau(n); setGraine(nouvelleGraine()); setFin(null); jouerSon("clic"); };
  const gagner = (etoiles) => {
    setFin(etoiles);
    jouerSon("victoire");
    confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 }, colors: ["#FF5A5F", "#FFB400", "#3EC28F", "#4A90E2"] });
    if (profil) {
      enregistrerScore(jeu, { niveau, etoiles, pseudo: profil.pseudo, avatar: profil.avatar, enfant_id: profil.id });
      enregistrerProgres(profil, jeu, progresApres(profil.progres?.[jeu], niveau, etoiles)).then(() => setVersion((x) => x + 1));
    }
  };

  if (niveau === null) {
    return (
      <div className="mx-auto max-w-md">
        {consigne && <p className="mb-4 text-center text-sm text-foreground/65">{consigne}</p>}
        <div className="space-y-4">
          {AGES.map((age) => (
            <div key={age.id}>
              <div className="mb-2 text-sm font-extrabold text-foreground/75">{age.titre}</div>
              <div className="grid grid-cols-3 gap-2.5">
                {age.niveaux.map((n) => {
                  const ouvert = n <= progres.niveau;
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={!ouvert}
                      onClick={() => commencer(n)}
                      aria-label={ouvert ? `Niveau ${n}` : `Niveau ${n}, fermé`}
                      className={`flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-2xl text-xl font-black transition ${
                        ouvert ? `bg-gradient-to-br ${couleur} text-white shadow-sm active:scale-95` : "bg-muted text-foreground/30"
                      }`}
                    >
                      {ouvert ? n : <Lock className="h-5 w-5" />}
                      {ouvert && progres.etoiles?.[n] > 0 && <Etoiles n={progres.etoiles[n]} taille="h-3 w-3" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => setNiveau(null)} className="rounded-full bg-muted px-3 py-1.5 text-sm font-bold">Niveaux</button>
        <span className={`rounded-full bg-gradient-to-br ${couleur} px-3 py-1 text-sm font-black text-white`}>Niveau {niveau}</span>
        <button type="button" onClick={() => commencer(niveau)} title="Nouvelle partie" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-muted px-3 text-sm font-bold">
          <RotateCcw className="h-4 w-4" /> Recommencer
        </button>
      </div>
      <div className="relative">
        {children({ niveau, partie: graine, onGagne: gagner, fini: fin !== null })}
        {fin !== null && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            className="absolute inset-0 z-10 grid place-items-end justify-items-center rounded-3xl bg-black/10 p-3"
          >
            <div className="rounded-3xl bg-background/95 px-6 py-4 text-center shadow-lg">
              <div className="text-3xl font-black">Bravo !</div>
              <div className="my-3"><Etoiles n={fin} taille="h-9 w-9" /></div>
              <div className="flex justify-center gap-2">
                <button type="button" onClick={() => commencer(niveau)} className="rounded-full bg-muted px-4 py-2 font-bold">Rejouer</button>
                {niveau < NB_NIVEAUX && (
                  <button type="button" onClick={() => commencer(niveau + 1)} className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-br ${couleur} px-4 py-2 font-bold text-white`}>
                    Niveau suivant <ChevronRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
