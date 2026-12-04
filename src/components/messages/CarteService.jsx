import React, { useEffect, useState } from "react";
import { Ban, Check, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

// 1.4.13 : boutons sous le message de « Chay » qui demande à une personne d'En service si les membres peuvent la
// contacter depuis cette section. Son choix actuel est coché ; elle peut changer d'avis quand elle veut.
const CHOIX = [
  { cle: "disponible", disponible: true, Icone: Check, teinte: "#2fbf9f", titre: "Disponible", sous: "Les membres voient mon profil et peuvent m'écrire" },
  { cle: "indisponible", disponible: false, Icone: Ban, teinte: "#FF57B2", titre: "Pas disponible", sous: "Mon profil reste caché dans En service" },
];

export default function CarteService() {
  const [etat, setEtat] = useState({ charge: true, disponibilite: "", fiches: [] });
  const [envoi, setEnvoi] = useState("");
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    let actif = true;
    base44.functions.invoke("serviceMoi", {})
      .then((r) => { if (actif) setEtat({ charge: false, disponibilite: r?.data?.disponibilite || "", fiches: r?.data?.fiches || [] }); })
      .catch(() => { if (actif) setEtat((e) => ({ ...e, charge: false })); });
    return () => { actif = false; };
  }, []);

  const choisir = async (c) => {
    if (envoi) return;
    setEnvoi(c.cle);
    setErreur("");
    try {
      const r = await base44.functions.invoke("serviceDisponibilite", { disponible: c.disponible });
      setEtat({ charge: false, disponibilite: r?.data?.disponibilite || c.cle, fiches: r?.data?.fiches || etat.fiches });
    } catch (e) {
      setErreur(e?.message || "Choix non enregistré. Réessayez avec une connexion.");
    } finally {
      setEnvoi("");
    }
  };

  if (!etat.charge && !etat.fiches.length) {
    return <p className="mt-2 text-xs text-foreground/60">Vous n'apparaissez plus dans la section En service.</p>;
  }
  return (
    <div className="mt-2 grid w-full gap-2">
      {CHOIX.map((c) => {
        const actuel = etat.disponibilite === c.cle;
        return (
          <button
            key={c.cle}
            type="button"
            onClick={() => choisir(c)}
            aria-pressed={actuel}
            className="flex w-full items-center gap-3 rounded-2xl border bg-card/80 px-3.5 py-3 text-left transition hover:bg-muted active:scale-[0.99]"
            style={{ borderColor: actuel ? c.teinte : undefined, boxShadow: actuel ? `inset 0 0 0 1px ${c.teinte}` : undefined }}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${c.teinte}2e`, color: c.teinte }}>
              {envoi === c.cle ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" /> : <c.Icone className="h-[18px] w-[18px]" aria-hidden="true" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold">{c.titre}</span>
              <span className="block text-xs text-foreground/60">{c.sous}</span>
            </span>
            {actuel && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.teinte }} aria-hidden="true" />}
          </button>
        );
      })}
      <p className="px-1 text-xs text-foreground/60" aria-live="polite">
        {erreur || (etat.charge ? "…" : etat.disponibilite === "disponible" ? "Votre choix : Disponible" : etat.disponibilite === "indisponible" ? "Votre choix : Pas disponible" : "Vous n'avez pas encore choisi : votre profil reste caché.")}
      </p>
    </div>
  );
}
