import React, { useEffect, useState } from "react";
import { Loader2, Mail, Send } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";

// 1.4.17 : Admin › Équipe › Comptes inactifs. Règle : 30 jours sans ouvrir l'app -> suppression directe, puis
// e-mail automatique (pas d'avertissement ; admins jamais concernés), à partir du 11 janvier 2027. Ici : bilan (simulation,
// rien n'est supprimé) et annonce de la règle par e-mail : essai à soi, puis envoi à tous (une seule fois).
const appeler = (action) => base44.functions.invoke("inactivite", { action }).then((r) => r.data);

const dateFr = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default function AdminInactivite() {
  const { toast } = useToast();
  const [etat, setEtat] = useState(null);
  const [occupe, setOccupe] = useState("");
  const [confirmer, setConfirmer] = useState(false);

  const charger = () => appeler("bilan").then(setEtat).catch((e) => {
    setEtat({ erreur: e?.status === 404 ? "Le serveur n'a pas encore la version 1.4.17 (hooks à installer)." : (e?.message || "Bilan indisponible.") });
  });
  useEffect(() => { charger(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const agir = async (action) => {
    setOccupe(action);
    try {
      const r = await appeler(action);
      if (action === "essai") toast({ title: "E-mail d'essai envoyé", description: `À ${r.a}. Relisez-le avant l'envoi à tous.` });
      else toast({ title: "Envoi à tous lancé", description: `${r.destinataires} destinataires, par lots d'une minute.` });
      setConfirmer(false);
      charger();
    } catch (e) {
      toast({ title: "Échec", description: e?.message || "Réessayez.", variant: "destructive" });
    } finally {
      setOccupe("");
    }
  };

  if (!etat) return <div className="py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /></div>;
  if (etat.erreur) return <p className="rounded-2xl border border-destructive/40 p-4 text-sm text-destructive">{etat.erreur}</p>;

  const b = etat.bilan || {};
  const envoi = etat.envoi;
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border p-4 text-sm leading-relaxed">
        <p className="font-bold">La règle</p>
        <p className="mt-1 text-foreground/75">
          À partir du <strong>{dateFr(etat.debut)}</strong>, un compte dont l'application n'a pas été ouverte depuis <strong>{etat.jours} jours</strong> est
          supprimé automatiquement, sans avertissement ; un e-mail prévient le membre juste après.
          Les administrateurs ne sont jamais concernés. Au plus 50 suppressions par jour.
        </p>
      </section>

      <section className="rounded-2xl border border-border p-4">
        <p className="text-sm font-bold">Bilan {b.avant_debut ? "" : "au premier jour"} (simulation : rien n'est supprimé)</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {[["Actifs", b.actifs], ["À supprimer", b.a_supprimer]].map(([l, n]) => (
            <div key={l} className="rounded-xl bg-muted/60 p-3"><p className="text-xs text-foreground/60">{l}</p><p className="text-xl font-bold">{n ?? 0}</p></div>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-border p-4">
        <p className="text-sm font-bold">Annoncer la règle à tous les membres</p>
        {envoi ? (
          <p className="text-sm text-foreground/75">
            {envoi.statut === "termine" ? "Annonce envoyée" : "Envoi en cours"} : {envoi.envoyes} e-mail{envoi.envoyes > 1 ? "s" : ""} envoyé{envoi.envoyes > 1 ? "s" : ""}
            {envoi.restants ? `, ${envoi.restants} restant${envoi.restants > 1 ? "s" : ""}` : ""}.
          </p>
        ) : (
          <>
            <p className="text-sm text-foreground/70">Envoyez-vous d'abord l'e-mail d'essai pour le relire, puis envoyez-le à tous (une seule fois).</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => agir("essai")} disabled={!!occupe} className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-bold disabled:opacity-40">
                {occupe === "essai" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} M'envoyer l'e-mail d'essai
              </button>
              {!confirmer ? (
                <button type="button" onClick={() => setConfirmer(true)} disabled={!!occupe} className="inline-flex items-center gap-1.5 rounded-full bg-[#f5b93a] px-4 py-2 text-sm font-bold text-[#1a1206] disabled:opacity-40">
                  <Send className="h-4 w-4" /> Envoyer à tous
                </button>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#f5b93a] px-3 py-1.5 text-sm">
                  Envoyer à tous les comptes ?
                  <button type="button" onClick={() => agir("tous")} disabled={!!occupe} className="rounded-full bg-[#f5b93a] px-3 py-1 font-bold text-[#1a1206]">
                    {occupe === "tous" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Oui, envoyer"}
                  </button>
                  <button type="button" onClick={() => setConfirmer(false)} className="font-bold">Annuler</button>
                </span>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
