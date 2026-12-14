import React, { useEffect, useMemo, useState } from "react";
import { FileText, Loader2, Mail, Send, UserX } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";

// 1.4.17 : Admin › Équipe › Annonce par e-mail. Les admins écrivent un e-mail (sujet + message), le relisent dans
// l'aperçu, se l'envoient pour essai, puis l'envoient à tous en un clic (pocketbase/pb_hooks/annonce_email.pb.js,
// lots d'une minute). Message simple : ligne vide = paragraphe, **gras**. Modèle prêt : comptes inactifs.
const appeler = (corps) => base44.functions.invoke("annonceEmail", corps).then((r) => r.data);
const nouvelleCle = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
const dateFr = (iso) => {
  const d = new Date(String(iso || "").replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** Aperçu fidèle à l'e-mail envoyé (même découpage que le serveur, texte échappé par React). */
function Apercu({ sujet, message, bouton }) {
  const blocs = message.replace(/\r\n?/g, "\n").split(/\n\s*\n+/).map((b) => b.trim()).filter(Boolean);
  const ligne = (texte, k) => texte.split(/(\*\*[^*\n]+\*\*)/g).map((m, i) => (/^\*\*[^*\n]+\*\*$/.test(m) ? <strong key={`${k}-${i}`}>{m.slice(2, -2)}</strong> : <React.Fragment key={`${k}-${i}`}>{m}</React.Fragment>));
  return (
    <div className="rounded-2xl bg-white p-5 text-[15px] leading-relaxed text-[#27272a] shadow-inner">
      <p className="mb-3 text-lg font-bold">{sujet || "(sujet)"}</p>
      {blocs.length ? blocs.map((b, i) => (
        <p key={i} className="mb-3">{b.split("\n").map((l, j) => <React.Fragment key={j}>{j > 0 && <br />}{ligne(l, `${i}-${j}`)}</React.Fragment>)}</p>
      )) : <p className="text-[#a1a1aa]">(message)</p>}
      {bouton && <span className="mt-2 inline-block rounded-full bg-gradient-to-r from-[#4A6CFE] via-[#8A56E2] to-[#FF57B2] px-6 py-2.5 text-sm font-bold text-white">Ouvrir Chay</span>}
    </div>
  );
}

export default function AdminAnnonceEmail() {
  const { toast } = useToast();
  const [etat, setEtat] = useState(null);
  const [sujet, setSujet] = useState("");
  const [message, setMessage] = useState("");
  const [bouton, setBouton] = useState(true);
  const [important, setImportant] = useState(false);
  const [occupe, setOccupe] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  const [cle, setCle] = useState(nouvelleCle); // un même e-mail ne part qu'une fois, même après un double clic

  const charger = () => appeler({ action: "etat" }).then(setEtat).catch((e) => {
    setEtat({ erreur: e?.status === 404 ? "Le serveur n'a pas encore la version 1.4.17 (hooks à installer)." : (e?.message || "Page indisponible.") });
  });
  useEffect(() => { charger(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pret = sujet.trim().length >= 3 && message.trim().length >= 10;
  const nb = important ? etat?.tous : etat?.destinataires;
  const enCours = useMemo(() => (etat?.envois || []).some((e) => e.statut === "en_cours"), [etat]);
  useEffect(() => {
    if (!enCours) return undefined;
    const t = setInterval(charger, 20000);
    return () => clearInterval(t);
  }, [enCours]); // eslint-disable-line react-hooks/exhaustive-deps

  const changer = (setter) => (e) => { setter(e.target.value); setConfirmer(false); setCle(nouvelleCle()); };
  const modeleInactifs = () => {
    if ((sujet || message) && !globalThis.confirm?.("Remplacer le texte actuel par le modèle « Comptes inactifs » ?")) return;
    setSujet(etat.modele.sujet);
    setMessage(etat.modele.message);
    setBouton(true);
    setImportant(true);
    setConfirmer(false);
    setCle(nouvelleCle());
  };

  const envoyer = async (action) => {
    setOccupe(action);
    try {
      const r = await appeler({ action, sujet, message, bouton, important, cle });
      if (action === "essai") toast({ title: "E-mail d'essai envoyé", description: `À ${r.a}. Relisez-le avant l'envoi à tous.` });
      else {
        toast({ title: "Envoi à tous lancé", description: `${r.destinataires} destinataires, par lots d'une minute.` });
        setSujet(""); setMessage(""); setImportant(false); setBouton(true); setCle(nouvelleCle());
      }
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
  if (!etat.inactivite || !etat.modele) return <p className="rounded-2xl border border-destructive/40 p-4 text-sm text-destructive">Réponse du serveur inattendue : réinstallez les hooks 1.4.17.</p>;
  const b = etat.inactivite.bilan || {};

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-2xl border border-border p-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="flex-1 text-sm font-bold">Nouvel e-mail à tous les comptes</p>
          <button type="button" onClick={modeleInactifs} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-bold">
            <FileText className="h-3.5 w-3.5" /> Modèle : comptes inactifs
          </button>
        </div>
        <label className="block text-sm font-semibold">Sujet
          <input value={sujet} onChange={changer(setSujet)} maxLength={150} placeholder="Ex. : Chay : nouveautés de décembre"
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 font-normal" />
        </label>
        <label className="block text-sm font-semibold">Message
          <textarea value={message} onChange={changer(setMessage)} rows={10} maxLength={20000}
            placeholder={"Bonjour,\n\nVotre message…\n\n(ligne vide = nouveau paragraphe ; **mot** = gras)"}
            className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 font-normal leading-relaxed" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={bouton} onChange={(e) => { setBouton(e.target.checked); setCle(nouvelleCle()); }} className="h-4 w-4 accent-[#f5b93a]" />
          Bouton « Ouvrir Chay » à la fin (ouvre l'application sur le téléphone)
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={important} onChange={(e) => { setImportant(e.target.checked); setConfirmer(false); setCle(nouvelleCle()); }} className="mt-0.5 h-4 w-4 accent-[#f5b93a]" />
          <span>Message important (conditions d'utilisation, sécurité) : l'envoyer aussi à ceux qui ont coupé les e-mails dans leurs paramètres.</span>
        </label>

        <p className="pt-1 text-xs font-bold uppercase tracking-wide text-foreground/50">Aperçu</p>
        <Apercu sujet={sujet} message={message} bouton={bouton} />

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" onClick={() => envoyer("essai")} disabled={!pret || !!occupe} className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-bold disabled:opacity-40">
            {occupe === "essai" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} M'envoyer un essai
          </button>
          {!confirmer ? (
            <button type="button" onClick={() => setConfirmer(true)} disabled={!pret || !!occupe} className="inline-flex items-center gap-1.5 rounded-full bg-[#f5b93a] px-4 py-2 text-sm font-bold text-[#1a1206] disabled:opacity-40">
              <Send className="h-4 w-4" /> Envoyer à tous
            </button>
          ) : (
            <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#f5b93a] px-3 py-1.5 text-sm">
              Envoyer à {nb ?? "tous les"} compte{nb === 1 ? "" : "s"} ?
              <button type="button" onClick={() => envoyer("tous")} disabled={!!occupe} className="rounded-full bg-[#f5b93a] px-3 py-1 font-bold text-[#1a1206]">
                {occupe === "tous" ? <Loader2 className="h-4 w-4 animate-spin" /> : "Oui, envoyer"}
              </button>
              <button type="button" onClick={() => setConfirmer(false)} className="font-bold">Annuler</button>
            </span>
          )}
        </div>
        <p className="text-xs text-foreground/55">
          {etat.destinataires} compte{etat.destinataires > 1 ? "s" : ""} reçoivent les e-mails
          {etat.tous > etat.destinataires ? ` (${etat.tous} avec ceux qui les ont coupés, pour un message important)` : ""}.
        </p>
      </section>

      {!!etat.envois?.length && (
        <section className="rounded-2xl border border-border p-4">
          <p className="mb-2 text-sm font-bold">Envois récents</p>
          <ul className="divide-y divide-border text-sm">
            {etat.envois.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
                <span className="min-w-0 flex-1 truncate font-semibold">{e.sujet}</span>
                <span className="text-xs text-foreground/60">{dateFr(e.date)}</span>
                <span className={`text-xs font-bold ${e.statut === "en_cours" ? "text-primary" : "text-foreground/70"}`}>
                  {e.statut === "en_cours" ? `En cours : ${e.envoyes} envoyés, ${e.restants} restants` : `${e.envoyes} envoyé${e.envoyes > 1 ? "s" : ""}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-border p-4 text-sm leading-relaxed">
        <p className="flex items-center gap-2 font-bold"><UserX className="h-4 w-4" /> Comptes inactifs (automatique)</p>
        <p className="mt-1 text-foreground/75">
          À partir du <strong>{new Date(etat.inactivite.debut).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</strong>, un compte dont
          l'application n'a pas été ouverte depuis <strong>{etat.inactivite.jours} jours</strong> est supprimé automatiquement. Un e-mail d'alerte part
          une semaine avant, un autre juste après ; à la 3e suppression, l'adresse ne peut plus s'inscrire. Les administrateurs ne sont jamais concernés. Au plus 50 suppressions par jour.
        </p>
        <p className="mt-2 text-xs text-foreground/60">
          Simulation {b.avant_debut ? "" : "au premier jour"} (rien n'est supprimé) : {b.actifs ?? 0} actif{b.actifs > 1 ? "s" : ""}, {b.alertes ?? 0} alerte{b.alertes > 1 ? "s" : ""} à envoyer, {b.a_supprimer ?? 0} à supprimer.
        </p>
      </section>
    </div>
  );
}
