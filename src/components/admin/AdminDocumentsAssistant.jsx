import React, { useCallback, useEffect, useRef, useState } from "react";
import { FileUp, Loader2, Pencil, Search, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Switch } from "@/components/ui/switch";
import { confirmFr } from "@/lib/confirmFr";
import { ACCEPT, compterMots, extraireTexte, FORMATS, titreDe } from "@/lib/extraireTexte";
import { motsCles, plier } from "@/lib/assistantBiblique";

// 1.4.13 : Admin › Assistant › Documents : des documents (Word, PDF, texte…) pour entraîner l'assistant. Le texte
// est extrait ici, sur l'appareil de l'admin, puis gardé dans AssistantDocument (lisible par les admins seulement).
// Pour une question, le serveur ne renvoie que les phrases utiles ; l'assistant les reprend dans sa réponse,
// sans citer le document.
const TEINTES = { docx: "#3b82f6", odt: "#3b82f6", pdf: "#ef4444", pptx: "#f97316", txt: "#8b8b8b", md: "#8b8b8b", csv: "#8b8b8b", html: "#14b8a6", htm: "#14b8a6", rtf: "#a855f7" };
const quand = (iso) => {
  const d = new Date(iso || 0);
  return Number.isNaN(d.getTime()) || !iso ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
};

function Testeur() {
  const [question, setQuestion] = useState("");
  const [etat, setEtat] = useState(null); // null | "…" | { phrases } | { erreur }
  const tester = async (e) => {
    e.preventDefault();
    const mots = motsCles(question, "fr").map(plier);
    if (!mots.length) return;
    setEtat("…");
    try {
      const r = await base44.functions.invoke("assistantDocuments", { question, mots });
      setEtat({ phrases: r?.data?.phrases || [] });
    } catch (err) {
      setEtat({ erreur: err?.message || "Test impossible." });
    }
  };
  return (
    <form onSubmit={tester} className="mt-5 rounded-2xl border border-border bg-card/80 p-3.5">
      <p className="text-sm font-bold">Tester une question</p>
      <p className="mb-2 text-xs text-foreground/60">Ce que l'assistant reprendra des documents actifs pour cette question.</p>
      <div className="flex gap-2">
        <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ex. : Le baptême est-il nécessaire ?" className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-sm font-bold text-primary-foreground">
          <Search className="h-4 w-4" aria-hidden="true" /> Tester
        </button>
      </div>
      {etat === "…" && <p className="mt-3 text-sm text-foreground/60">Recherche…</p>}
      {etat?.erreur && <p className="mt-3 text-sm text-destructive">{etat.erreur}</p>}
      {etat?.phrases && (etat.phrases.length
        ? <div className="mt-3 space-y-2">{etat.phrases.map((p) => <p key={p} className="rounded-xl bg-muted/60 p-2.5 text-sm leading-relaxed">{p}</p>)}</div>
        : <p className="mt-3 text-sm text-foreground/60">Aucun passage des documents ne répond à cette question.</p>)}
    </form>
  );
}

export default function AdminDocumentsAssistant() {
  const [docs, setDocs] = useState(null);
  const [envois, setEnvois] = useState([]); // [{ nom, etat: "lecture" | "ok" | erreur }]
  const [survol, setSurvol] = useState(false);
  const champ = useRef(null);

  const charger = useCallback(() => {
    base44.entities.AssistantDocument.list("-created_date", 200)
      .then((rows) => setDocs(Array.isArray(rows) ? rows : []))
      .catch(() => setDocs([]));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const ajouter = async (fichiers) => {
    const liste = [...(fichiers || [])];
    if (!liste.length) return;
    setEnvois(liste.map((f) => ({ nom: f.name, etat: "lecture" })));
    for (const [i, f] of liste.entries()) {
      let etat;
      try {
        const { texte, format } = await extraireTexte(f);
        await base44.entities.AssistantDocument.create({ titre: titreDe(f.name), nom_fichier: f.name.slice(0, 300), format, texte, mots: compterMots(texte), actif: true });
        etat = "ok";
      } catch (e) {
        etat = e?.message || "Document non enregistré.";
      }
      setEnvois((l) => l.map((x, j) => (j === i ? { ...x, etat } : x)));
    }
    charger();
  };

  const basculer = async (d, actif) => {
    setDocs((l) => l.map((x) => (x.id === d.id ? { ...x, actif } : x)));
    try { await base44.entities.AssistantDocument.update(d.id, { actif }); } catch { charger(); }
  };
  const renommer = async (d) => {
    const titre = window.prompt("Nom du document", d.titre); // eslint-disable-line no-alert
    if (!titre || !titre.trim() || titre === d.titre) return;
    await base44.entities.AssistantDocument.update(d.id, { titre: titre.trim().slice(0, 200) }).catch(() => {});
    charger();
  };
  const supprimer = async (d) => {
    const ok = await confirmFr({ title: "Supprimer ce document ?", message: `« ${d.titre} » ne servira plus à l'assistant. Cette action est définitive.`, confirmLabel: "Supprimer" });
    if (!ok) return;
    await base44.entities.AssistantDocument.delete(d.id).catch(() => {});
    charger();
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => { e.preventDefault(); setSurvol(false); ajouter(e.dataTransfer.files); }}
        className={`rounded-[20px] border-2 border-dashed p-5 text-center transition ${survol ? "border-primary bg-primary/10" : "border-primary/50 bg-primary/5"}`}
      >
        <FileUp className="mx-auto h-7 w-7 text-primary" aria-hidden="true" />
        <p className="mt-1.5 font-bold">Ajouter des documents</p>
        <p className="text-xs text-foreground/60">Word (.docx), PDF, texte (.txt, .md), OpenDocument (.odt), PowerPoint (.pptx), page web (.html), RTF</p>
        <button type="button" onClick={() => champ.current?.click()} className="mt-3 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">Choisir des fichiers</button>
        <input ref={champ} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { ajouter(e.target.files); e.target.value = ""; }} />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-foreground/60">
        L'assistant s'appuie sur les documents actifs pour formuler ses réponses, sans les citer. Ils ne sont visibles que par les admins ; les membres ne voient que les phrases reprises dans les réponses (avec une connexion internet). Les fiches de l'Église restent prioritaires.
      </p>

      {envois.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {envois.map((x) => (
            <li key={x.nom} className="flex items-center gap-2 text-sm">
              {x.etat === "lecture" ? <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" /> : <span aria-hidden="true">{x.etat === "ok" ? "✅" : "⚠️"}</span>}
              <span className="min-w-0 flex-1 truncate font-semibold">{x.nom}</span>
              <span className={`shrink-0 text-xs ${x.etat === "ok" ? "text-emerald-600" : x.etat === "lecture" ? "text-foreground/60" : "text-destructive"}`}>
                {x.etat === "lecture" ? "Lecture…" : x.etat === "ok" ? "Ajouté" : x.etat}
              </span>
            </li>
          ))}
        </ul>
      )}

      {docs === null ? <Loader2 className="mt-5 h-6 w-6 animate-spin text-primary" /> : !docs.length ? (
        <p className="mt-5 text-sm text-foreground/60">Aucun document pour le moment.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card/80 p-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[10px] font-black uppercase" style={{ background: `${TEINTES[d.format] || "#888"}26`, color: TEINTES[d.format] || "#888" }}>{d.format || "?"}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{d.titre}</span>
                <span className="block text-xs text-foreground/60">
                  {FORMATS[d.format] || "Document"} · {(d.mots || 0).toLocaleString("fr-FR")} mots · {d.actif ? `ajouté le ${quand(d.created_date || d.created)}` : "désactivé"}
                </span>
              </span>
              <button type="button" onClick={() => renommer(d)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-muted" aria-label={`Renommer ${d.titre}`}><Pencil className="h-4 w-4" /></button>
              <button type="button" onClick={() => supprimer(d)} className="grid h-9 w-9 place-items-center rounded-full text-destructive hover:bg-destructive/10" aria-label={`Supprimer ${d.titre}`}><Trash2 className="h-4 w-4" /></button>
              <Switch checked={Boolean(d.actif)} onCheckedChange={(v) => basculer(d, v)} aria-label={d.actif ? "Désactiver" : "Activer"} />
            </li>
          ))}
        </ul>
      )}
      <Testeur />
    </div>
  );
}
