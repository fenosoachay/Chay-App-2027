// 1.4.26 — Journal dans le profil (maquette A) : « Écrire dans mon journal… » sur son propre profil, puis les
// publications que l'on a le droit de voir (le serveur filtre selon la confidentialité). ?publication=<id> (lien d'une
// notification) : la publication est mise en évidence.
import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2, PenLine } from "lucide-react";
import Avatar from "@/components/messages/Avatar";
import { useToast } from "@/components/ui/use-toast";
import { confirmFr } from "@/lib/confirmFr";
import { choixPour, listerJournal, signalerJournal, supprimerJournal } from "@/lib/journal";
import JournalCarte from "@/components/journal/JournalCarte";
import JournalEditeur from "@/components/journal/JournalEditeur";

export default function JournalProfil({ auteurId, nom, photo, estMoi, utilisateur }) {
  const { toast } = useToast();
  const [params] = useSearchParams();
  const cible = params.get("publication");
  const [pubs, setPubs] = useState([]);
  const [suite, setSuite] = useState(false);
  const [choix, setChoix] = useState(() => choixPour(utilisateur));
  const [chargement, setChargement] = useState(true);
  const [plus, setPlus] = useState(false);
  const [erreur, setErreur] = useState("");
  const [editeur, setEditeur] = useState(null); // null | { publication? }
  const estAdmin = utilisateur?.role === "admin";

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur("");
    try {
      const r = await listerJournal(auteurId);
      setPubs(r?.publications || []);
      setSuite(Boolean(r?.suite));
      if (r?.choix?.length) setChoix(r.choix);
    } catch (e) {
      setErreur(e?.message || "Journal indisponible.");
    } finally {
      setChargement(false);
    }
  }, [auteurId]);
  useEffect(() => { charger(); }, [charger]);

  // Lien d'une notification : on fait défiler jusqu'à la publication.
  useEffect(() => {
    if (!cible || chargement) return;
    const t = setTimeout(() => document.getElementById(`publication-${cible}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 200);
    return () => clearTimeout(t);
  }, [cible, chargement]);

  const voirPlus = async () => {
    const dernier = pubs[pubs.length - 1];
    if (!dernier) return;
    setPlus(true);
    try {
      const r = await listerJournal(auteurId, dernier.created);
      setPubs((l) => [...l, ...(r?.publications || []).filter((p) => !l.some((x) => x.id === p.id))]);
      setSuite(Boolean(r?.suite));
    } catch (e) {
      toast({ title: "Journal", description: e?.message, variant: "destructive" });
    } finally {
      setPlus(false);
    }
  };

  const supprimer = async (p) => {
    if (!(await confirmFr("Supprimer cette publication ? Elle disparaîtra pour tout le monde."))) return;
    try {
      await supprimerJournal(p.id);
      setPubs((l) => l.filter((x) => x.id !== p.id));
    } catch (e) {
      toast({ title: "Suppression impossible", description: e?.message, variant: "destructive" });
    }
  };
  const signaler = async (p) => {
    if (!(await confirmFr("Signaler cette publication aux responsables de l'église ?"))) return;
    try {
      await signalerJournal(p.id, "");
      toast({ title: "Publication signalée", description: "Les responsables de l'église sont prévenus." });
    } catch (e) {
      toast({ title: "Signalement impossible", description: e?.message, variant: "destructive" });
    }
  };

  if (!estMoi && !chargement && !erreur && !pubs.length) return null; // rien à montrer chez quelqu'un d'autre

  return (
    <section className="mt-8 space-y-3" aria-label="Journal">
      <h2 className="text-sm font-bold uppercase tracking-wide text-foreground/50">Journal</h2>
      {estMoi && (
        <button type="button" onClick={() => setEditeur({})} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left hover:bg-muted">
          <Avatar name={nom} src={photo} size={36} />
          <span className="flex-1 text-sm text-foreground/55">Écrire dans mon journal…</span>
          <PenLine className="h-5 w-5 text-primary" />
        </button>
      )}
      {chargement ? (
        <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-foreground/40" /></div>
      ) : erreur ? (
        <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600">{erreur} <button type="button" onClick={charger} className="font-bold underline">Réessayer</button></p>
      ) : !pubs.length ? (
        <p className="py-2 text-sm text-foreground/50">Votre journal est vide : écrivez votre première publication.</p>
      ) : (
        pubs.map((p) => (
          <JournalCarte
            key={p.id}
            pub={p}
            nom={nom}
            photo={photo}
            estAuteur={estMoi}
            estAdmin={estAdmin}
            surligne={cible === p.id}
            onModifier={() => setEditeur({ publication: p })}
            onSupprimer={() => supprimer(p)}
            onSignaler={() => signaler(p)}
          />
        ))
      )}
      {suite && (
        <button type="button" onClick={voirPlus} disabled={plus} className="mx-auto flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50">
          {plus && <Loader2 className="h-4 w-4 animate-spin" />} Voir plus
        </button>
      )}
      {editeur && (
        <JournalEditeur
          choix={choix}
          publication={editeur.publication || null}
          onFermer={() => setEditeur(null)}
          onPublie={(pub, modifie) => {
            if (!pub) { charger(); return; }
            setPubs((l) => (modifie ? l.map((x) => (x.id === pub.id ? pub : x)) : [pub, ...l]));
            toast({ title: modifie ? "Publication modifiée" : "Publié dans votre journal" });
          }}
        />
      )}
    </section>
  );
}
