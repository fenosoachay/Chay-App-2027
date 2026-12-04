import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useBackHandler } from "@/hooks/useBackHandler";
import { initiales } from "@/lib/menuEglise";
import { etatFiche, profilOuvrable } from "@/lib/enService";
import PageEglise, { AttenteEglise, VideEglise } from "@/components/eglise/PageEglise";

// Nom affiché : champ `name` (StaffMember) ; prenom/nom gardés en secours.
const nomDe = (s) => s?.name || [s?.prenom, s?.nom].filter(Boolean).join(" ");

// Menu ☰ > « En service » (StaffMember, géré dans Admin › Personnel). 1.4.13 : dessinée comme le site chay.fr.
// Une personne associée à un compte et « disponible » (son choix, dans le message de Chay) : son profil s'ouvre et
// on peut lui écrire. Sinon son profil n'apparaît pas (le serveur ne donne même pas son compte).
export default function StaffView() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const [items, setItems] = useState(null);
  const [fermee, setFermee] = useState(null); // fiche d'une personne qu'on ne peut pas contacter ici

  useEffect(() => {
    base44.entities.StaffMember.list("order", 100)
      .then((rows) => setItems(Array.isArray(rows) ? rows : []))
      .catch(() => setItems([]));
  }, []);
  useBackHandler(fermee !== null, () => setFermee(null));

  const ouvrir = (s) => (profilOuvrable(s) ? navigate(`/profile/${s.user_id}`) : setFermee(s));
  // Admin : ce que la personne a répondu (les membres voient seulement « Disponible » ou « Non joignable ici »).
  const etatAdmin = (s) => (!s.user_id ? "Aucun compte associé" : s.disponibilite === "disponible" ? "Disponible" : s.disponibilite === "indisponible" ? "Pas disponible" : "Pas encore répondu");

  return (
    <PageEglise surtitre="À votre service" titre="En service" intro="Les responsables qui servent l'Église Chay.">
      <p className="eglise-explication">
        <b>Qui sont-ils ?</b> Les responsables de l'Église Chay. Avant de les contacter, nous vous prions de bien vouloir vérifier leur disponibilité : seules les personnes indiquées <b>disponibles</b> peuvent être jointes depuis cette section, en touchant leur nom.
      </p>
      {items === null ? <AttenteEglise /> : !items.length ? <VideEglise>Aucune personne pour le moment.</VideEglise> : (
        <div className="eglise-grille">
          {items.map((s) => {
            const etat = etatFiche(s);
            return (
              <button key={s.id} type="button" onClick={() => ouvrir(s)} className={`eglise-personne ${etat === "disponible" ? "" : "est-indisponible"}`}>
                <span className="eglise-avatar">
                  {s.photo_url ? <img src={s.photo_url} alt="" className="h-full w-full object-cover" /> : initiales(nomDe(s))}
                </span>
                <span className="eglise-nom">{nomDe(s)}</span>
                {s.role && <span className="eglise-role">{s.role}</span>}
                <span className={`eglise-etat ${etat === "disponible" ? "ok" : "non"}`}>
                  {admin ? etatAdmin(s) : etat === "disponible" ? "Disponible" : "Non joignable ici"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <Dialog open={fermee !== null} onOpenChange={(v) => !v && setFermee(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">{nomDe(fermee)}</DialogTitle>
            <DialogDescription>
              {fermee?.role ? `${fermee.role}. ` : ""}Cette personne ne peut pas être contactée depuis cette section. Pour joindre l'Église, écrivez-nous depuis la page Contact.
            </DialogDescription>
          </DialogHeader>
          <button
            type="button"
            onClick={() => { setFermee(null); navigate("/contact"); }}
            className="mt-2 w-full rounded-full bg-primary px-5 py-3 font-bold text-primary-foreground"
          >
            Nous contacter
          </button>
        </DialogContent>
      </Dialog>
    </PageEglise>
  );
}