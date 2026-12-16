import React, { Suspense, lazy, useEffect, useState } from "react";
import { Activity, BookHeart, Baby, Clock, Gamepad2, Hourglass, Loader2, Mail, MapPin, Smartphone, Trash2, UserRound } from "lucide-react";
import { confirmFr } from "@/lib/confirmFr";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// Décembre 2026 : fiche d'un membre (Admin › Gérer les membres, toucher le membre). Tout ce qui le concerne :
// identité, coordonnées, parcours spirituel, compte, activité des 30 derniers jours, appareils, enfants, jeux.
// Données : POST /api/fn/ficheMembre (pocketbase/pb_hooks/niveaux.pb.js). Les sujets de prière et les messages
// privés n'y sont jamais (ils restent anonymes / privés).

const dateFr = (v) => {
  if (!v) return "";
  const d = new Date(String(v).replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
};
const NIVEAUX = { tous: "Utilisateur", membre: "Membre", vip: "VIP" };
const SECTIONS = { accueil: "Accueil", bible: "Bible", multimedia: "Multimédia", communaute: "Communauté", jeux: "Jeux", enfants: "Enfants", messages: "Messages", requetes: "Requêtes", parametres: "Paramètres" };

function Bloc({ icone: Icone, titre, children }) {
  return (
    <section className="rounded-2xl border border-border bg-card/60 p-4">
      <h3 className="mb-2 flex items-center gap-2 text-base font-extrabold"><Icone className="h-4 w-4 text-primary" aria-hidden="true" /> {titre}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">{children}</dl>
    </section>
  );
}
function Ligne({ libelle, valeur }) {
  if (valeur === "" || valeur === null || valeur === undefined) return null;
  return (
    <>
      <dt className="text-foreground/55">{libelle}</dt>
      <dd className="min-w-0 break-words font-semibold">{valeur}</dd>
    </>
  );
}

/** 1.4.20 : jours restants avant la suppression automatique pour inactivité (pb_hooks/lib/inactivite.js). */
function Inactivite({ i }) {
  if (!i) return null;
  if (i.exempte) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-card/60 p-4 text-sm">
        <Hourglass className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <p>Compte administrateur : jamais supprimé automatiquement.</p>
      </div>
    );
  }
  const j = Number(i.jours_restants) || 0;
  const ton = j <= 7 ? "border-red-500/40 bg-red-500/10 text-red-600" : j <= 14 ? "border-amber-500/40 bg-amber-500/10 text-amber-600" : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600";
  return (
    <div className={`rounded-2xl border p-4 ${ton}`}>
      <div className="flex items-center gap-3">
        <Hourglass className="h-6 w-6 shrink-0" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-lg font-extrabold leading-tight">
            {j <= 0 ? "Suppression au prochain passage" : `Suppression dans ${j} jour${j > 1 ? "s" : ""}`}
          </p>
          <p className="text-sm text-foreground/75">
            Si l'app n'est pas ouverte d'ici le {i.date_suppression}.{i.alerte_envoyee ? ` Alerte envoyée le ${i.alerte_envoyee}.` : ""}
          </p>
        </div>
      </div>
      <p className="mt-2 text-xs text-foreground/70">
        Suppressions passées de cette adresse : {i.suppressions_adresse || 0} / {i.max_suppressions || 3}
        {(i.suppressions_adresse || 0) >= (i.max_suppressions || 3) - 1 ? " — à la prochaine, l'adresse sera bloquée." : ""}
      </p>
    </div>
  );
}

// 1.4.24 : carte chargée seulement à l'ouverture d'une fiche qui a une position (Leaflet est lourd).
const CarteUnMembre = lazy(() => import("@/components/admin/CarteUnMembre"));

/** « 16/12/2026 à 14:32 » (heure locale) ; vide si inconnue. */
function dateHeureFr(v) {
  const t = new Date(String(v || "").replace(" ", "T"));
  if (!v || Number.isNaN(t.getTime())) return "";
  return `${t.toLocaleDateString("fr-FR")} à ${t.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

/** 1.4.24 : en tête de fiche : dernière connexion et suppression du compte (confirmée). */
function DerniereConnexion({ fiche, onSupprime }) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const quand = dateHeureFr(fiche.compte.derniere_activite);
  const supprimer = async () => {
    const nom = [fiche.identite.prenom, fiche.identite.nom].filter(Boolean).join(" ") || fiche.contact.email || "ce membre";
    const ok = await confirmFr(`Supprimer définitivement le compte de ${nom} ? Ses messages, son profil et ses données seront effacés. Cette action ne peut pas être annulée.`);
    if (!ok) return;
    setEnCours(true); setErreur("");
    try {
      await base44.functions.invoke("deleteUserAccount", { user_id: fiche.id });
      onSupprime?.(fiche.id);
    } catch (e) {
      setErreur(e?.message || "Suppression impossible.");
      setEnCours(false);
    }
  };
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-4">
      {/* 1.4.26 : date sur toute la largeur, bouton en dessous (avant : côte à côte, la date était coupée lettre par
          lettre sur un téléphone avec une grande police). */}
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-foreground/60">Dernière connexion</p>
          <p className="text-base font-extrabold">{quand || "Jamais (ou avant le suivi)"}</p>
        </div>
      </div>
      <div className="mt-3">
        <button
          type="button"
          onClick={supprimer}
          disabled={enCours}
          className="inline-flex items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm font-bold text-red-600 hover:bg-red-500/20 disabled:opacity-50"
        >
          {enCours ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Supprimer ce membre
        </button>
      </div>
      {erreur && <p role="alert" className="mt-2 text-sm text-red-600">{erreur}</p>}
    </div>
  );
}

export default function FicheMembre({ membreId, onFermer, onSupprime }) {
  const [fiche, setFiche] = useState(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    if (!membreId) return undefined;
    let actif = true;
    setFiche(null);
    setErreur("");
    base44.functions.invoke("ficheMembre", { user_id: membreId })
      .then((r) => { if (actif) setFiche(r?.data?.fiche || null); })
      .catch((e) => { if (actif) setErreur(e?.message || "Fiche indisponible."); });
    return () => { actif = false; };
  }, [membreId]);

  const nom = fiche ? [fiche.identite.prenom, fiche.identite.nom].filter(Boolean).join(" ") || fiche.contact.email : "Membre";
  const p = fiche?.parcours || {};
  return (
    <Dialog open={Boolean(membreId)} onOpenChange={(v) => !v && onFermer()}>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-2xl max-h-[88vh] overflow-y-auto rounded-3xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            {fiche?.identite.photo ? (
              <img src={fiche.identite.photo} alt="" className="h-14 w-14 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-muted"><UserRound className="h-7 w-7 text-foreground/50" /></span>
            )}
            <div className="min-w-0 text-left">
              <DialogTitle className="truncate text-2xl">{nom}</DialogTitle>
              <DialogDescription>
                {fiche ? `${NIVEAUX[fiche.compte.niveau] || "Utilisateur"}${fiche.compte.role === "admin" ? " · Admin" : ""} · inscrit le ${dateFr(fiche.compte.cree)}` : erreur ? "Fiche indisponible" : "Chargement…"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>
        {erreur && <p className="text-sm text-destructive">{erreur}</p>}
        {!fiche && !erreur && <Loader2 className="mx-auto my-8 h-7 w-7 animate-spin text-primary" />}
        {fiche && (
          <div className="space-y-3">
            <DerniereConnexion fiche={fiche} onSupprime={(id) => { onSupprime?.(id); onFermer(); }} />
            <Inactivite i={fiche.inactivite} />
            <Bloc icone={BookHeart} titre="Parcours spirituel">
              <Ligne libelle="Église" valeur={p.eglise} />
              <Ligne libelle="Connaît Chay depuis" valeur={p.connait_chay_depuis} />
              <Ligne libelle="Conversion" valeur={dateFr(p.conversion)} />
              <Ligne libelle="Baptisé(e)" valeur={p.baptise ? `Oui${p.bapteme ? `, le ${dateFr(p.bapteme)}` : ""}` : "Non"} />
              {p.recit && <dd className="col-span-2 mt-1 whitespace-pre-wrap rounded-xl bg-muted/60 p-3 text-sm">{p.recit}</dd>}
            </Bloc>
            <Bloc icone={Mail} titre="Identité et coordonnées">
              <Ligne libelle="E-mail" valeur={fiche.contact.email} />
              <Ligne libelle="Téléphone" valeur={fiche.contact.telephone} />
              <Ligne libelle="Ville" valeur={[fiche.contact.ville, fiche.contact.pays].filter(Boolean).join(", ") || fiche.contact.lieu} />
              <Ligne libelle="Naissance" valeur={[dateFr(fiche.identite.naissance), fiche.identite.lieu_naissance].filter(Boolean).join(" · ")} />
              <Ligne libelle="Genre" valeur={fiche.identite.genre} />
              <Ligne libelle="Présentation" valeur={fiche.identite.bio} />
              <Ligne libelle="Inscription" valeur={fiche.compte.inscription_terminee ? "Terminée" : "Non terminée"} />
            </Bloc>
            {fiche.position && (
              <section className="rounded-2xl border border-border bg-card/60 p-4">
                <h3 className="mb-2 flex items-center gap-2 text-base font-extrabold"><MapPin className="h-4 w-4 text-primary" aria-hidden="true" /> Localisation</h3>
                <Suspense fallback={<div className="grid h-56 place-items-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}>
                  <CarteUnMembre lat={fiche.position.lat} lon={fiche.position.lon} />
                </Suspense>
                <p className="mt-2 text-xs text-foreground/55">
                  {fiche.position.source === "app" ? `Position approximative (à ~5 km près), envoyée par l'app${fiche.position.maj ? ` le ${dateFr(fiche.position.maj)}` : ""}.` : "Ville indiquée à l'inscription (approximative)."}
                </p>
              </section>
            )}
            {fiche.activite && (
              <Bloc icone={Activity} titre="Activité (30 derniers jours)">
                <Ligne libelle="Jours actifs" valeur={String(fiche.activite.jours_actifs)} />
                <Ligne libelle="Temps passé" valeur={`${fiche.activite.minutes} min`} />
                <Ligne libelle="Dernière visite" valeur={dateFr(fiche.activite.dernier_jour)} />
                <Ligne libelle="Rubriques préférées" valeur={(fiche.activite.sections || []).map((x) => SECTIONS[x.section] || x.section).join(", ")} />
                <Ligne libelle="Verset du jour" valeur={fiche.compte.verset_du_jour} />
              </Bloc>
            )}
            {fiche.appareils && (
              <Bloc icone={Smartphone} titre="Appareils">
                <Ligne libelle="Notifications" valeur={`${fiche.appareils.actifs} appareil(s) actif(s) sur ${fiche.appareils.total}`} />
                <Ligne libelle="Dernier contact" valeur={dateFr(fiche.appareils.dernier)} />
              </Bloc>
            )}
            {!!fiche.enfants?.length && (
              <Bloc icone={Baby} titre="Enfants (Chay Enfants)">
                <dd className="col-span-2 flex flex-wrap gap-2">
                  {fiche.enfants.map((x) => <span key={x.pseudo} className="rounded-full bg-muted px-3 py-1 font-semibold">{x.avatar} {x.pseudo}</span>)}
                </dd>
              </Bloc>
            )}
            {fiche.jeux && (
              <Bloc icone={Gamepad2} titre="Jeux (cette semaine)">
                <Ligne libelle="Parties" valeur={String(fiche.jeux.parties_semaine)} />
                <Ligne libelle="Points" valeur={String(fiche.jeux.points_semaine)} />
              </Bloc>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
