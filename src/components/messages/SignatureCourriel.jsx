// 1.4.22 — Signature des réponses e-mail (conversations chay@chay.fr) : partie personnelle écrite ici par chaque
// membre relié à une adresse @chay.fr, puis bloc fixe de l'église ajouté par le serveur (route signatureCourriel).
import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

export default function SignatureCourriel({ onFermer }) {
  const [etat, setEtat] = useState(null); // { signature, defaut, fixe, adresse }
  const [texte, setTexte] = useState("");
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    let actif = true;
    base44.functions.invoke("signatureCourriel", {})
      .then((r) => { if (!actif) return; const d = r?.data || r; setEtat(d); setTexte(d.signature || ""); })
      .catch((e) => { if (actif) setErreur(e?.message || "Signature indisponible."); });
    return () => { actif = false; };
  }, []);

  const enregistrer = async () => {
    setEnCours(true); setErreur(""); setInfo("");
    try {
      const r = await base44.functions.invoke("signatureCourriel", { signature: texte });
      const d = r?.data || r;
      setEtat(d); setTexte(d.signature || "");
      setInfo("Signature enregistrée.");
    } catch (e) {
      setErreur(e?.message || "Signature non enregistrée. Réessayez.");
    } finally {
      setEnCours(false);
    }
  };

  const perso = texte.trim() || etat?.defaut || "";
  return (
    <div className="mx-auto mb-2 w-full max-w-3xl rounded-2xl border border-border bg-card p-3 text-sm shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-bold">Ma signature e-mail</p>
        <button type="button" onClick={onFermer} className="rounded-full px-2 py-1 text-xs font-semibold text-foreground/60 hover:bg-muted">Fermer</button>
      </div>
      {!etat && !erreur && <p className="text-foreground/60">Chargement…</p>}
      {etat && (
        <>
          <label className="mb-1 block text-xs font-semibold text-foreground/70" htmlFor="signature-courriel">
            Partie personnelle (nom, rôle, téléphone…) — ajoutée à vos réponses envoyées depuis {etat.adresse}
          </label>
          <textarea
            id="signature-courriel"
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder={etat.defaut || "Votre prénom"}
            className="w-full rounded-xl border border-border bg-background p-2 text-sm"
          />
          <p className="mt-2 text-xs font-semibold text-foreground/70">Aperçu à la fin de chaque réponse :</p>
          <pre className="mt-1 whitespace-pre-wrap rounded-xl bg-muted/60 p-2 font-body text-xs leading-relaxed text-foreground/80">{`-- \n${perso ? `${perso}\n\n` : ""}${etat.fixe}`}</pre>
          <button type="button" disabled={enCours} onClick={enregistrer} className="mt-2 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground disabled:opacity-50">
            Enregistrer
          </button>
        </>
      )}
      {info && <p role="status" className="mt-2 text-xs text-emerald-700">{info}</p>}
      {erreur && <p role="alert" className="mt-2 text-xs text-red-600">{erreur}</p>}
    </div>
  );
}
