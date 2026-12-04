import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { VERSIONS } from "@/lib/bibleConstants";
import { declarationDepuisBlocs, romain, routeReference } from "@/lib/pagesEglise";
import PageEglise, { AttenteEglise } from "@/components/eglise/PageEglise";

// 1.4.13 : Confession de foi = la Déclaration de foi du site chay.fr (blocs SiteBloc de la page « foi », gérés dans
// Admin › Site chay.fr) : une seule saisie pour le site et l'appli. Gardée sur le téléphone pour le hors-connexion.
// Sans blocs (ou serveur injoignable la première fois) : la page « Confession » de l'appli (`secours`).
const CLE = "chay_declaration_foi";
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || "null"); } catch { return null; } };
const ecrire = (v) => { try { localStorage.setItem(CLE, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

export default function DeclarationFoi({ secours }) {
  const navigate = useNavigate();
  const [decl, setDecl] = useState(() => lire() || undefined);
  useEffect(() => {
    let actif = true;
    base44.entities.SiteBloc.filter({ page: "foi" }, "order", 100)
      .then((rows) => {
        if (!actif) return;
        const d = declarationDepuisBlocs(rows);
        setDecl(d);
        if (d) ecrire(d);
      })
      .catch(() => { if (actif) setDecl((x) => x || null); });
    return () => { actif = false; };
  }, []);

  if (decl === null) return secours;
  const version = VERSIONS.fr?.[0]?.id;
  const Ref = ({ r }) => {
    const route = routeReference(r, version);
    return route
      ? <button type="button" className="eglise-ref" onClick={() => navigate(route)}>{r}</button>
      : <span className="eglise-ref">{r}</span>;
  };
  return (
    <PageEglise surtitre={decl?.surtitre || "Ce que nous croyons"} titre="Déclaration de foi" intro={decl?.intro}>
      {decl === undefined ? <AttenteEglise /> : (
        <>
          <ol className="eglise-frise">
            {decl.articles.map((a, i) => (
              <li key={`${i}-${a.titre}`} className="eglise-article">
                <span className="eglise-num" aria-hidden="true">{romain(i + 1)}</span>
                <span className="eglise-petit">Article {romain(i + 1)}</span>
                {a.titre && <h2 className="eglise-h2">{a.titre}</h2>}
                <div className="eglise-carte">
                  <p className="whitespace-pre-line">{a.texte}</p>
                  {a.refs.length > 0 && <div className="eglise-refs">{a.refs.map((r) => <Ref key={r} r={r} />)}</div>}
                </div>
              </li>
            ))}
          </ol>
          {decl.citation && (
            <blockquote className="eglise-citation">
              « {decl.citation.texte} »
              {decl.citation.reference && <cite>{decl.citation.reference}</cite>}
            </blockquote>
          )}
        </>
      )}
    </PageEglise>
  );
}
