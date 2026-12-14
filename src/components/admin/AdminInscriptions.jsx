// 1.4.20 — Administration › Équipe › Inscriptions à valider.
// Valider : e-mail « Félicitations » + message de bienvenue, le compte devient un vrai membre.
// Refuser : e-mail poli, puis le compte est supprimé (la personne pourra se réinscrire plus tard).
import React, { useCallback, useEffect, useState } from "react";
import { Check, Loader2, MapPin, Phone, RefreshCw, UserCheck, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const nom = (i) => [i.first_name, i.last_name].map((x) => String(x || "").trim()).filter(Boolean).join(" ") || "Sans nom";
const date = (v) => {
  const d = new Date(String(v || "").replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
};

function Ligne({ titre, valeur }) {
  if (!valeur) return null;
  return <p className="text-sm"><span className="text-foreground/55">{titre} : </span>{valeur}</p>;
}

export default function AdminInscriptions({ onChange }) {
  const { toast } = useToast();
  const [items, setItems] = useState(null);
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(null); // id en cours de décision
  const [aRefuser, setARefuser] = useState(null);

  const charger = useCallback(async () => {
    setErreur("");
    try {
      const r = await base44.functions.invoke("inscriptionsEnAttente", {});
      setItems(Array.isArray(r?.data?.items) ? r.data.items : []);
    } catch (e) {
      setErreur(e?.message || "Liste indisponible.");
      setItems([]);
    }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const decider = async (i, decision) => {
    setEnCours(i.id);
    try {
      const r = await base44.functions.invoke("deciderInscription", { user_id: i.id, decision });
      const mail = r?.data?.email_envoye === false ? " (l'e-mail n'a pas pu partir)" : "";
      toast(decision === "valider"
        ? { title: `${nom(i)} est validé(e)`, description: `E-mail de félicitations envoyé${mail}.` }
        : { title: "Inscription refusée", description: `${nom(i)} a reçu un e-mail poli${mail} ; le compte est supprimé.` });
      setItems((l) => (l || []).filter((x) => x.id !== i.id));
      onChange?.();
    } catch (e) {
      toast({ title: "Action impossible", description: e?.message || "Réessayez.", variant: "destructive" });
      charger();
    } finally {
      setEnCours(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold">Inscriptions à valider</h2>
          <p className="text-sm text-foreground/60">Chaque inscription doit être validée avant de devenir un vrai compte.</p>
        </div>
        <button type="button" onClick={charger} aria-label="Actualiser" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-border hover:bg-muted">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {erreur && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{erreur}</p>}
      {items === null && <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>}
      {items && !items.length && !erreur && (
        <div className="rounded-[1.5rem] border border-border bg-card p-8 text-center">
          <UserCheck className="mx-auto h-8 w-8 text-primary" />
          <p className="mt-2 font-bold">Aucune inscription en attente</p>
          <p className="text-sm text-foreground/60">Vous recevrez une notification à la prochaine.</p>
        </div>
      )}

      {(items || []).map((i) => (
        <article key={i.id} className="rounded-[1.5rem] border border-border bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-lg font-extrabold">{nom(i)}</p>
              <p className="truncate text-sm text-foreground/60">{i.email}</p>
            </div>
            <span className="shrink-0 text-xs text-foreground/50">{date(i.created)}</span>
          </div>
          <div className="mt-3 space-y-1">
            {(i.city || i.country) && <p className="flex items-center gap-1.5 text-sm"><MapPin className="h-3.5 w-3.5 text-foreground/50" />{[i.city, i.country].filter(Boolean).join(", ")}</p>}
            {i.phone && <p className="flex items-center gap-1.5 text-sm"><Phone className="h-3.5 w-3.5 text-foreground/50" />{i.phone}</p>}
            <Ligne titre="Église" valeur={i.church} />
            <Ligne titre="Baptisé(e)" valeur={i.baptized ? "Oui" : ""} />
            <Ligne titre="Connaît Chay depuis" valeur={i.known_chay_since} />
            <Ligne titre="Parcours spirituel" valeur={i.spiritual_journey} />
            <Ligne titre="Présentation" valeur={i.bio} />
          </div>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={enCours === i.id}
              onClick={() => setARefuser(i)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-red-500/40 px-4 py-2.5 text-sm font-bold text-red-600 transition active:scale-95 disabled:opacity-50"
            >
              <X className="h-4 w-4" /> Refuser
            </button>
            <button
              type="button"
              disabled={enCours === i.id}
              onClick={() => decider(i, "valider")}
              className="inline-flex flex-[1.4] items-center justify-center gap-1.5 rounded-full bg-[#2BB673] px-4 py-2.5 text-sm font-bold text-white transition active:scale-95 disabled:opacity-50"
            >
              {enCours === i.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Valider
            </button>
          </div>
        </article>
      ))}

      <AlertDialog open={Boolean(aRefuser)} onOpenChange={(o) => { if (!o) setARefuser(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Refuser l'inscription de {aRefuser ? nom(aRefuser) : ""} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Un e-mail poli lui sera envoyé, puis son compte sera supprimé. Cette action ne peut pas être annulée
              (la personne pourra se réinscrire plus tard).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => { const i = aRefuser; setARefuser(null); if (i) decider(i, "refuser"); }}
            >
              Refuser et supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
