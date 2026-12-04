import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import PageEglise, { AttenteEglise, PhotosEglise, TexteEglise, VideEglise } from "@/components/eglise/PageEglise";
import DeclarationFoi from "@/components/eglise/DeclarationFoi";

// Pages de texte éditables par l'admin (Vision, But, Confession), dessinées comme le site chay.fr (1.4.13).
// La Confession de foi affiche la Déclaration de foi du site (Admin › Site chay.fr), et cette page en secours.
const SURTITRES = { vision: "Notre vision", but: "Notre mission", confession: "Ce que nous croyons" };

export default function PageTexteView({ cle, title }) {
  if (cle === "confession") return <DeclarationFoi secours={<PageTexte cle={cle} title={title} />} />;
  return <PageTexte cle={cle} title={title} />;
}

function PageTexte({ cle, title }) {
  const [fiche, setFiche] = useState(undefined);
  useEffect(() => {
    base44.entities.PageTexte.filter({ cle }, "-updated_date", 1)
      .then((rows) => setFiche((Array.isArray(rows) && rows[0]) || null))
      .catch(() => setFiche(null));
  }, [cle]);

  return (
    <PageEglise surtitre={SURTITRES[cle]} titre={fiche?.title || title}>
      {fiche === undefined ? <AttenteEglise /> : !fiche ? <VideEglise>{title} sera bientôt publié.</VideEglise> : (
        <>
          <TexteEglise html={fiche.body || ""} />
          <PhotosEglise photos={fiche.photos || []} />
        </>
      )}
    </PageEglise>
  );
}