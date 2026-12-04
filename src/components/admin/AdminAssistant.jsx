import React, { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Save, ThumbsDown, ThumbsUp } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import EntityCrud from "@/components/admin/EntityCrud";
import AdminDocumentsAssistant from "@/components/admin/AdminDocumentsAssistant";
import { construireExport, nomExport } from "@/lib/exportAssistant";
import { confirmFr } from "@/lib/confirmFr";
import { estNatif } from "@/lib/chayConversation";
import { partagerTexte } from "@/lib/partage";

// 1.4.11 : contrôle total de l'assistant biblique (Admin › Verset › Assistant biblique).
//  Fiches       : questions → réponses de l'Église ; « Brouillon » n'est jamais utilisé, « Publié » oui ;
//  Sans réponse : questions posées sans fiche (anonymes), les plus demandées en haut ; « Répondre » ouvre une
//                 fiche pré-remplie (c'est l'entraînement de l'assistant) ;
//  Avis 👎      : réponses jugées mauvaises, pour écrire une fiche ;
//  Documents    : 1.4.13 : documents (Word, PDF, texte…) sur lesquels l'assistant s'appuie pour formuler ses réponses ;
//  Réglages     : mode strict, Bible, dictionnaire, sujets réservés et leur message.

const LANGUE = { fr: "FR", en: "EN", es: "ES" };
const quand = (iso) => {
  const d = new Date(iso || 0);
  return Number.isNaN(d.getTime()) || !iso ? "" : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};

function Onglets({ actif, onChange, compte }) {
  const liste = [
    ["fiches", "Fiches"],
    ["questions", `Sans réponse${compte.questions ? ` · ${compte.questions}` : ""}`],
    ["avis", `Avis 👎${compte.avis ? ` · ${compte.avis}` : ""}`],
    ["documents", "Documents"],
    ["reglages", "Réglages"],
  ];
  return (
    <div role="tablist" className="mb-4 grid grid-cols-2 gap-1.5 rounded-[20px] border border-border bg-card/80 p-1.5 sm:grid-cols-5">
      {liste.map(([cle, label]) => (
        <button
          key={cle}
          type="button"
          role="tab"
          aria-selected={actif === cle}
          onClick={() => onChange(cle)}
          className={`rounded-[14px] px-2 py-2 text-sm font-bold transition ${actif === cle ? "brand-gradient text-white" : "text-foreground/70 hover:bg-muted"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Questions({ onRepondre, onChange }) {
  const { toast } = useToast();
  const [rows, setRows] = useState(null);
  const charger = useCallback(async () => {
    const r = await base44.entities.AssistantQuestion.filter({ statut: "nouvelle" }, "-nombre", 200).catch(() => []);
    setRows(Array.isArray(r) ? r : []);
    onChange?.();
  }, [onChange]);
  useEffect(() => { charger(); }, [charger]);
  if (!rows) return <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin text-primary" />;
  if (!rows.length) return <p className="py-10 text-center text-foreground/60">Aucune question en attente. L'assistant a une fiche pour tout ce qu'on lui a demandé.</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm text-foreground/60">Posées par les membres et les visiteurs (anonymes), sans fiche de l'Église. Les plus demandées en haut.</p>
      {rows.map((q) => (
        <div key={q.id} className="rounded-2xl border border-border bg-card p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold">{q.texte}</p>
              <p className="mt-0.5 text-xs text-foreground/55">Demandée {q.nombre} fois · {LANGUE[q.langue] || "FR"}{q.derniere ? ` · dernière : ${quand(q.derniere)}` : ""}</p>
            </div>
            <span className="shrink-0 rounded-full bg-[#FF57B2] px-2.5 py-0.5 text-xs font-black text-white">{q.nombre}</span>
          </div>
          <div className="mt-2.5 flex justify-end gap-2">
            <button
              type="button"
              onClick={async () => {
                await base44.entities.AssistantQuestion.update(q.id, { statut: "ignoree" }).catch((e) => toast({ title: "Erreur", description: e.message, variant: "destructive" }));
                charger();
              }}
              className="rounded-full bg-muted px-3 py-1.5 text-xs font-bold"
            >
              Ignorer
            </button>
            <button type="button" onClick={() => onRepondre(q)} className="rounded-full brand-gradient px-3 py-1.5 text-xs font-black text-white">
              Répondre
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Avis({ onEcrire, onChange }) {
  const [rows, setRows] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const charger = useCallback(async () => {
    const r = await base44.entities.AssistantAvis.filter({ avis: "bas", traite: false }, "-created_date", 200).catch(() => []);
    setRows(Array.isArray(r) ? r : []);
    onChange?.();
  }, [onChange]);
  useEffect(() => { charger(); }, [charger]);
  if (!rows) return <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin text-primary" />;
  if (!rows.length) return <p className="py-10 text-center text-foreground/60">Aucun avis 👎 à traiter.</p>;
  return (
    <div className="space-y-2">
      {rows.map((a) => (
        <div key={a.id} className="rounded-2xl border border-border bg-card p-3.5">
          <p className="font-bold">« {a.question} »</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-foreground/60">
            <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" /> {a.commentaire ? `« ${a.commentaire} »` : "sans commentaire"} · {LANGUE[a.langue] || "FR"} · {quand(a.created_date || a.created)}
            {a.fiche && ` · fiche : ${a.fiche}`}
          </p>
          {ouvert === a.id && a.resume && <p className="mt-2 rounded-xl bg-muted p-2.5 text-xs leading-relaxed text-foreground/75">{a.resume}</p>}
          <div className="mt-2.5 flex flex-wrap justify-end gap-2">
            {a.resume && (
              <button type="button" onClick={() => setOuvert(ouvert === a.id ? null : a.id)} className="rounded-full bg-muted px-3 py-1.5 text-xs font-bold">
                {ouvert === a.id ? "Masquer la réponse" : "Voir la réponse"}
              </button>
            )}
            <button
              type="button"
              onClick={async () => { await base44.entities.AssistantAvis.update(a.id, { traite: true }).catch(() => {}); charger(); }}
              className="rounded-full bg-muted px-3 py-1.5 text-xs font-bold"
            >
              Traité
            </button>
            <button
              type="button"
              onClick={async () => { await base44.entities.AssistantAvis.update(a.id, { traite: true }).catch(() => {}); onEcrire(a); charger(); }}
              className="rounded-full brand-gradient px-3 py-1.5 text-xs font-black text-white"
            >
              Écrire une fiche
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Interrupteur({ titre, aide, valeur, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5">
      <span className="min-w-0">
        <span className="block font-bold">{titre}</span>
        <span className="block text-xs text-foreground/60">{aide}</span>
      </span>
      <input type="checkbox" role="switch" checked={valeur} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span aria-hidden="true" className={`relative h-7 w-12 shrink-0 rounded-full transition ${valeur ? "bg-[#4A6CFE]" : "bg-foreground/20"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${valeur ? "left-6" : "left-1"}`} />
      </span>
    </label>
  );
}

function Reglages() {
  const { toast } = useToast();
  const [r, setR] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    base44.entities.AssistantReglage.list("-updated_date", 1)
      .then((rows) => setR(rows?.[0] || { strict: false, sans_bible: false, sans_dictionnaire: false, sujets: "", message_reserve: "" }))
      .catch(() => setR({ strict: false, sans_bible: false, sans_dictionnaire: false, sujets: "", message_reserve: "" }));
  }, []);
  if (!r) return <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin text-primary" />;
  const maj = (k) => (v) => setR((o) => ({ ...o, [k]: v }));
  const enregistrer = async () => {
    setEnvoi(true);
    const { strict, sans_bible, sans_dictionnaire, sujets, message_reserve } = r;
    const data = { strict: !!strict, sans_bible: !!sans_bible, sans_dictionnaire: !!sans_dictionnaire, sujets: sujets || "", message_reserve: message_reserve || "" };
    try {
      const rec = r.id ? await base44.entities.AssistantReglage.update(r.id, data) : await base44.entities.AssistantReglage.create(data);
      setR(rec || { ...r, ...data });
      toast({ title: "Réglages enregistrés", description: "Ils s'appliquent à la prochaine ouverture de l'assistant." });
    } catch (e) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    } finally {
      setEnvoi(false);
    }
  };
  return (
    <div className="space-y-2.5">
      <p className="text-sm text-foreground/60">Ce que l'assistant a le droit de dire.</p>
      <Interrupteur titre="Mode strict" aide="Répond uniquement avec les fiches publiées. Sinon : « Pas encore de réponse validée », et la question vous est transmise." valeur={!!r.strict} onChange={maj("strict")} />
      <Interrupteur titre="Recherche dans la Bible" aide="Rédige à partir des versets quand il n'y a pas de fiche." valeur={!r.sans_bible} onChange={(v) => maj("sans_bible")(!v)} />
      <Interrupteur titre="Dictionnaire Westphal" aide="Ajoute la définition du dictionnaire (français)." valeur={!r.sans_dictionnaire} onChange={(v) => maj("sans_dictionnaire")(!v)} />
      <div className="rounded-2xl border border-border bg-card p-3.5">
        <label htmlFor="assistant-sujets" className="block font-bold">Sujets réservés</label>
        <p className="mb-2 text-xs text-foreground/60">Un sujet par ligne (ex. dîme, divorce, fin du monde). Sans fiche publiée, l'assistant ne répond pas lui-même : il affiche le message ci-dessous.</p>
        <textarea id="assistant-sujets" rows={4} value={r.sujets || ""} onChange={(e) => maj("sujets")(e.target.value)} maxLength={3000}
          className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        <label htmlFor="assistant-message" className="mt-3 block text-sm font-bold">Message pour ces sujets</label>
        <textarea id="assistant-message" rows={3} value={r.message_reserve || ""} onChange={(e) => maj("message_reserve")(e.target.value)} maxLength={1000}
          placeholder="Pour cette question, parlez-en à un responsable de l'Église Chay."
          className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
      </div>
      <button type="button" onClick={enregistrer} disabled={envoi} className="flex w-full items-center justify-center gap-2 rounded-full brand-gradient px-5 py-3 font-black text-white disabled:opacity-60">
        {envoi ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer les réglages
      </button>
    </div>
  );
}

// 1.4.13 : « Télécharger pour l'entraînement » : questions sans réponse, avis, fiches et réglages dans un fichier
// à transmettre ; ensuite, les questions et avis exportés sont marqués comme traités (ils quittent les listes).
// Une question reposée plus tard revient dans « Sans réponse » (le serveur la remet à « nouvelle »).
function Exporter({ onFait }) {
  const { toast } = useToast();
  const [occupe, setOccupe] = useState(false);
  const exporter = async () => {
    setOccupe(true);
    try {
      const [questions, avis, fiches, reglages] = await Promise.all([
        base44.entities.AssistantQuestion.filter({ statut: "nouvelle" }, "-nombre", 1000),
        base44.entities.AssistantAvis.filter({ traite: false }, "-created_date", 1000),
        base44.entities.AssistantNote.list("order", 1000),
        base44.entities.AssistantReglage.list("-updated_date", 1).catch(() => []),
      ]);
      const contenu = construireExport({ questions: questions || [], avis: avis || [], fiches: fiches || [], reglages: reglages?.[0] || null });
      const texte = JSON.stringify(contenu, null, 2);
      const nom = nomExport();
      if (estNatif()) {
        await partagerTexte({ titre: nom, texte });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([texte], { type: "application/json" }));
        a.download = nom;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      }
      const n = (questions?.length || 0) + (avis?.length || 0);
      if (!n) { toast({ title: "Fichier téléchargé", description: "Aucune nouvelle question ni nouvel avis à marquer." }); return; }
      const ok = await confirmFr({
        title: "Marquer comme traité ?",
        message: `Le fichier « ${nom} » contient ${questions.length} question(s) sans réponse et ${avis.length} avis. Une fois le fichier bien enregistré, marquez-les comme traités : ils quitteront les listes.`,
        confirmLabel: "Marquer comme traité",
      });
      if (!ok) return;
      await Promise.all([
        ...questions.map((q) => base44.entities.AssistantQuestion.update(q.id, { statut: "repondue" }).catch(() => {})),
        ...avis.map((a) => base44.entities.AssistantAvis.update(a.id, { traite: true }).catch(() => {})),
      ]);
      toast({ title: "Marqué comme traité", description: `${questions.length} question(s) et ${avis.length} avis.` });
      onFait?.();
    } catch (e) {
      toast({ title: "Export impossible", description: e?.message || "Réessayez avec une connexion.", variant: "destructive" });
    } finally {
      setOccupe(false);
    }
  };
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3">
      <p className="min-w-0 flex-1 text-sm text-foreground/70">
        <span className="block font-bold text-foreground">Entraîner l'assistant</span>
        Téléchargez questions, avis, fiches et réglages en un fichier à transmettre. Les questions et avis téléchargés sont ensuite marqués comme traités.
      </p>
      <button type="button" onClick={exporter} disabled={occupe}
        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#4A6CFE] to-[#FF57B2] px-4 py-2 text-sm font-black text-white disabled:opacity-50">
        {occupe ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />}
        Télécharger pour l'entraînement
      </button>
    </div>
  );
}

export default function AdminAssistant({ section }) {
  const [onglet, setOnglet] = useState("fiches");
  const [nouveau, setNouveau] = useState(null);
  const [compte, setCompte] = useState({ questions: 0, avis: 0 });
  const [version, setVersion] = useState(0); // recharge les listes après un export
  const compter = useCallback(async () => {
    const [q, a] = await Promise.all([
      base44.entities.AssistantQuestion.filter({ statut: "nouvelle" }, "-nombre", 200).catch(() => []),
      base44.entities.AssistantAvis.filter({ avis: "bas", traite: false }, "-created_date", 200).catch(() => []),
    ]);
    setCompte({ questions: q?.length || 0, avis: a?.length || 0 });
  }, []);
  useEffect(() => { compter(); }, [compter]);

  const ouvrirFiche = (question, langue) => {
    setOnglet("fiches");
    setNouveau({ cle: `${Date.now()}`, valeurs: { question, langue: langue || "fr", statut: "brouillon" } });
  };

  return (
    <div>
      <p className="mb-3 text-sm text-foreground/60">
        Tout ce que l'assistant explique passe par ici. Une fiche « Publié » est utilisée en premier, une fiche « Brouillon » jamais.
      </p>
      <Exporter onFait={() => { compter(); setVersion((v) => v + 1); }} />
      <Onglets actif={onglet} onChange={setOnglet} compte={compte} />
      {onglet === "fiches" && (
        <>
          <p className="mb-2 flex items-center gap-1 text-xs text-foreground/55">
            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" /> <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" /> avis des membres sur chaque fiche.
          </p>
          <EntityCrud
            entity="AssistantNote"
            fields={section.fields}
            listColumns={section.listColumns}
            sort={section.sort}
            detailField={section.detailField}
            nouveau={nouveau}
            libelle={(n) => `${n.statut === "publie" ? "✅ Publié" : "📝 Brouillon"} · ${n.question} · ${LANGUE[n.langue] || "FR"} · 👍 ${n.pouce_haut || 0} · 👎 ${n.pouce_bas || 0}`}
          />
        </>
      )}
      {onglet === "questions" && <Questions key={version} onChange={compter} onRepondre={(q) => ouvrirFiche(q.texte, q.langue)} />}
      {onglet === "avis" && <Avis key={version} onChange={compter} onEcrire={(a) => ouvrirFiche(a.question, a.langue)} />}
      {onglet === "documents" && <AdminDocumentsAssistant />}
      {onglet === "reglages" && <Reglages />}
    </div>
  );
}
