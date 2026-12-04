import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { photosHistoire } from "@/lib/menuEglise";
import PageEglise, { AttenteEglise, PhotosEglise, TexteEglise, VideEglise } from "@/components/eglise/PageEglise";

// Menu ☰ > « Histoire de l'église » : texte et photos rédigés par l'admin (collection ChurchHistory, fiche la plus
// récente). 1.4.13 : dessinée comme la page « À propos » du site chay.fr (chapitres numérotés, lettrine).
export default function HistoireEglise() {
  const [fiche, setFiche] = useState(undefined);

  useEffect(() => {
    base44.entities.ChurchHistory.list("-updated_date", 1)
      .then((rows) => setFiche((Array.isArray(rows) && rows[0]) || null))
      .catch(() => setFiche(null));
  }, []);

  return (
    <PageEglise surtitre="Notre histoire" titre={fiche?.title || "Histoire de l'Église"}>
      {fiche === undefined ? <AttenteEglise /> : !fiche ? <VideEglise>L'histoire de l'Église sera bientôt publiée.</VideEglise> : (
        <>
          <TexteEglise html={fiche.body || ""} />
          <PhotosEglise photos={photosHistoire(fiche)} />
        </>
      )}
    </PageEglise>
  );
}
