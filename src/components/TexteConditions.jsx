import React from "react";

// Conditions d'utilisation de l'Application Chay : texte complet, affiché à l'inscription (lien dans la case à
// cocher) et sur la page /conditions. Une seule source pour les deux.
export default function TexteConditions() {
  return (
    <div className="space-y-3 text-sm text-foreground/80 selectable">
      <p>
        En créant un compte sur l'Application Chay, vous acceptez les
        présentes conditions d'utilisation.
      </p>
      <p>
        Vous vous engagez à publier des commentaires respectueux, à ne
        pas diffuser de contenu injurieux, diffamatoire ou contraire à
        l'esprit de la communauté chrétienne de l'Église Chay.
      </p>
      <p>
        Les informations de profil et contenus que vous fournissez sont
        traités par les services techniques utilisés pour faire
        fonctionner l'application et ses notifications. La position
        précise est facultative et n'est enregistrée que si vous
        l'autorisez. N'ajoutez pas d'informations sensibles que vous ne
        souhaitez pas partager avec les personnes autorisées à consulter
        votre profil. Pour demander l'accès ou la suppression de vos
        données, contactez l'équipe CHAY.
      </p>
      <p>
        La modération se réserve le droit de retirer tout contenu
        inapproprié et de suspendre les comptes ne respectant pas la
        charte.
      </p>
      {/* 1.4.17 : suppression automatique des comptes inactifs (pocketbase/pb_hooks/lib/inactivite.js). */}
      <p>
        Comptes inactifs : à partir du 11 janvier 2027, un compte dont
        l'application n'a pas été ouverte pendant 30 jours est supprimé
        automatiquement, avec ses données. Un e-mail d'alerte prévient le
        membre une semaine avant la suppression, puis un autre une fois le
        compte supprimé. Il suffit d'ouvrir l'application au moins une fois
        tous les 30 jours pour garder son compte. Après une suppression, il
        est possible de créer un nouveau compte ; à la 3e suppression pour
        inactivité, l'adresse e-mail ne peut plus créer de compte. Les comptes
        des responsables (administrateurs) ne sont pas concernés.
      </p>
    </div>
  );
}
