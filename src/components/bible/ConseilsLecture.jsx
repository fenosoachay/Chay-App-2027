import React, { useEffect, useMemo, useState } from "react";
import DOMPurify from "dompurify";
import { ChevronLeft, Lightbulb, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { decouperConseils } from "@/lib/conseilsLecture";

// 1.4.16 : Bible › Conseils de lecture : les textes de l'admin (Admin › Multimédia › Verset › Conseils de lecture,
// collection ConseilLecture), dans l'ordre choisi ; chaque texte a son titre, son introduction et ses fiches.
// Design « fiches colorées » : fond de couleur transparent (comme les cartes de Multimédia › Versets),
// titres en Poppins, texte en Lora (police à empattements, fichier local : marche hors connexion).

function elementsDepuisHtml(html) {
  const propre = DOMPurify.sanitize(String(html || ""));
  const doc = new DOMParser().parseFromString(`<div>${propre}</div>`, "text/html");
  const racine = doc.body.firstElementChild;
  if (!racine) return [];
  return Array.from(racine.childNodes).map((n) => {
    if (n.nodeType === 3) return { tag: "p", html: `<p>${n.textContent}</p>`, texte: n.textContent || "" };
    if (n.nodeType !== 1) return null;
    const lignes = n.innerHTML.replace(/<br\s*\/?>/gi, "\n");
    const tmp = doc.createElement("div");
    tmp.innerHTML = lignes;
    return { tag: n.tagName.toLowerCase(), html: n.outerHTML, texte: tmp.textContent || "" };
  }).filter(Boolean);
}

function Fiche({ fiche }) {
  const sombre = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  const c = fiche.couleur;
  const style = {
    background: `rgba(${c.rgb}, ${sombre ? 0.14 : 0.1})`,
    borderColor: `rgba(${c.rgb}, ${sombre ? 0.3 : 0.25})`,
  };
  const couleurTitre = sombre ? c.titreSombre : c.titre;
  if (fiche.type === "verset") {
    return (
      <figure className="chay-conseil rounded-2xl border p-4 backdrop-blur-md" style={style}>
        <blockquote className="font-lecture whitespace-pre-line text-[1.05rem] italic leading-relaxed text-foreground/90">{fiche.texte}</blockquote>
        {fiche.reference && <figcaption className="mt-2 font-[Poppins] text-xs font-bold" style={{ color: couleurTitre }}>{fiche.reference}</figcaption>}
      </figure>
    );
  }
  return (
    <section className="chay-conseil rounded-2xl border p-4 backdrop-blur-md" style={style}>
      {fiche.titre && <h2 className="mb-1.5 font-[Poppins] text-base font-bold leading-snug" style={{ color: couleurTitre }}>{fiche.titre}</h2>}
      <div className="font-lecture text-[0.98rem] leading-relaxed text-foreground/85" dangerouslySetInnerHTML={{ __html: fiche.html.join("") }} />
    </section>
  );
}

function Texte({ texte, seul }) {
  const contenu = useMemo(() => decouperConseils(elementsDepuisHtml(texte.body)), [texte.body]);
  return (
    <article className="space-y-3">
      {!seul && texte.title && <h2 className="pt-2 font-[Poppins] text-xl font-bold leading-tight text-foreground">{texte.title}</h2>}
      {contenu.intro.length > 0 && (
        <div className="chay-conseil font-lecture text-[1.02rem] leading-relaxed text-foreground/80" dangerouslySetInnerHTML={{ __html: contenu.intro.join("") }} />
      )}
      {contenu.fiches.map((f, i) => <Fiche key={i} fiche={f} />)}
    </article>
  );
}

export default function ConseilsLecture({ onBack }) {
  const [textes, setTextes] = useState(undefined);
  useEffect(() => {
    base44.entities.ConseilLecture.list("order", 100)
      .then((rows) => setTextes((Array.isArray(rows) ? rows : []).filter((r) => r.body)))
      .catch(() => setTextes([]));
  }, []);
  const seul = textes?.length === 1;

  return (
    <main className="mx-auto max-w-3xl px-4 py-4 md:px-8 md:py-10">
      <div className="mb-4 flex items-center gap-2">
        <button onClick={onBack} className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-primary hover:bg-primary/10">
          <ChevronLeft className="h-5 w-5" /> Retour
        </button>
      </div>
      <header className="mb-5">
        <p className="flex items-center gap-1.5 font-[Poppins] text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          <Lightbulb className="h-4 w-4" /> Conseils de lecture
        </p>
        <h1 className="mt-1 font-[Poppins] text-2xl font-bold leading-tight text-foreground">{seul ? textes[0].title : "Conseils de lecture"}</h1>
      </header>

      {textes === undefined ? (
        <div className="py-16 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /></div>
      ) : !textes.length ? (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-foreground/60">Les conseils de lecture seront prochainement publiés.</p>
      ) : (
        <div className="space-y-8">
          {textes.map((x) => <Texte key={x.id} texte={x} seul={seul} />)}
        </div>
      )}
    </main>
  );
}
