import React, { useEffect, useMemo, useState } from "react";
import { ChevronRight, Loader2, Lock, Music, Pencil, Plus, Search, Trash2, Unlock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ListeTriable from "@/components/media/ListeTriable";
import { assemblerChants, couleurChant } from "@/lib/chants";
import { plier } from "@/lib/rechercheGlobale";
import ChantsStories from "./ChantsStories";

// 1.4.18 : sous-section « Au programme » de la carte Prochaine réunion (accueil) : les chants de CETTE réunion,
// dans l'ordre, liés aux Paroles. Seulement pour une réunion « avec programme » ; sans réunion, rien. Liste numérotée ; on touche un chant et les chants se lisent comme des stories.
// Les admins choisissent les chants et leur ordre (« Modifier les chants »).

async function chargerChants(reunionId) {
  const lignes = await base44.entities.Chant.filter({ reunion_id: reunionId }, "order", 60).catch(() => []);
  const ids = [...new Set((lignes || []).map((c) => c.parole_id).filter(Boolean))];
  const paroles = await Promise.all(ids.map((id) => base44.entities.Paroles.get(id).catch(() => null)));
  return assemblerChants(lignes, paroles);
}

function EditeurChants({ ouvert, chants, reunionId, onClose, onEnregistre }) {
  const { toast } = useToast();
  const [liste, setListe] = useState([]);
  const [toutes, setToutes] = useState(null);
  const [recherche, setRecherche] = useState("");
  const [cadenas, setCadenas] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (!ouvert) return;
    setListe(chants.map((c) => ({ id: c.id, parole: c.parole })));
    setRecherche("");
    setCadenas(false);
    if (!toutes) base44.entities.Paroles.list("title", 2000).then((r) => setToutes(r || [])).catch(() => setToutes([]));
  }, [ouvert]); // eslint-disable-line react-hooks/exhaustive-deps

  const proposees = useMemo(() => {
    const t = plier(recherche).trim();
    if (!t || !toutes) return [];
    const deja = new Set(liste.map((c) => c.parole.id));
    return toutes.filter((p) => !deja.has(p.id) && plier(p.title).includes(t)).slice(0, 8);
  }, [recherche, toutes, liste]);

  const ajouter = (p) => { setListe((l) => [...l, { id: `nouveau-${p.id}`, parole: p }]); setRecherche(""); };
  const retirer = (id) => setListe((l) => l.filter((c) => c.id !== id));

  const enregistrer = async () => {
    setEnvoi(true);
    try {
      const gardes = new Set(liste.map((c) => c.id));
      await Promise.all(chants.filter((c) => !gardes.has(c.id)).map((c) => base44.entities.Chant.delete(c.id)));
      for (const [k, c] of liste.entries()) {
        if (String(c.id).startsWith("nouveau-")) await base44.entities.Chant.create({ parole_id: c.parole.id, order: k + 1, reunion_id: reunionId });
        else await base44.entities.Chant.update(c.id, { order: k + 1 });
      }
      toast({ title: "Chants enregistrés" });
      onEnregistre();
      onClose();
    } catch (e) {
      toast({ title: "Enregistrement impossible", description: e?.message || "Réessayez.", variant: "destructive" });
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Dialog open={ouvert} onOpenChange={(v) => !v && !envoi && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Au programme</DialogTitle>
          <DialogDescription>Choisissez les chants à chanter, dans l'ordre. Les membres les liront l'un après l'autre.</DialogDescription>
        </DialogHeader>

        <label className="flex items-center gap-2 rounded-full border border-border px-4 py-2">
          <Search className="h-4 w-4 text-foreground/40" aria-hidden="true" />
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Ajouter un chant (titre dans Paroles)…"
            className="min-w-0 flex-1 bg-transparent outline-none" aria-label="Chercher un chant dans Paroles" />
          {toutes === null && <Loader2 className="h-4 w-4 animate-spin" />}
        </label>
        {proposees.length > 0 && (
          <ul className="-mt-1 overflow-hidden rounded-2xl border border-border">
            {proposees.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => ajouter(p)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-muted">
                  <Plus className="h-4 w-4 text-primary" /> <span className="truncate">{p.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {liste.length > 1 && (
          <button type="button" onClick={() => setCadenas((v) => !v)}
            className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold ${cadenas ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>
            {cadenas ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />} {cadenas ? "Terminé" : "Changer l'ordre"}
          </button>
        )}

        {!liste.length ? (
          <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-foreground/55">Aucun chant pour le moment.</p>
        ) : cadenas ? (
          <ListeTriable id="chants-ordre" items={liste} onReorder={setListe} className="space-y-1.5" rowClassName="!rounded-xl !p-2"
            renderRow={(c, k) => (
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: couleurChant(k) }}>{k + 1}</span>
                <span className="truncate">{c.parole.title}</span>
              </div>
            )} />
        ) : (
          <ol className="space-y-1.5">
            {liste.map((c, k) => (
              <li key={c.id} className="flex items-center gap-2 rounded-xl border border-border px-2 py-2 text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: couleurChant(k) }}>{k + 1}</span>
                <span className="min-w-0 flex-1 truncate">{c.parole.title}</span>
                <button type="button" onClick={() => retirer(c.id)} aria-label={`Retirer ${c.parole.title}`} className="grid h-8 w-8 place-items-center rounded-full text-destructive hover:bg-destructive/10">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ol>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={envoi} className="rounded-full px-4 py-2 text-sm font-bold">Annuler</button>
          <button type="button" onClick={enregistrer} disabled={envoi} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground">
            {envoi && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function ChantsSection({ refreshKey, reunion }) {
  const { user } = useAuth();
  const estAdmin = user?.role === "admin";
  const [chants, setChants] = useState(null);
  const [lecture, setLecture] = useState(null); // rang du chant ouvert
  const [edition, setEdition] = useState(false);
  const recharger = () => (reunion?.id ? chargerChants(reunion.id).then(setChants).catch(() => setChants([])) : setChants([]));
  useEffect(() => { recharger(); }, [refreshKey, reunion?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (chants === null || (!chants.length && !estAdmin)) return null;
  return (
    <div className="mt-5 border-t border-border pt-4">
      <div className="mb-3 flex items-center gap-2">
        <Music className="h-4 w-4 text-secondary" aria-hidden="true" />
        <h3 className="flex-1 font-display text-base font-extrabold">Au programme</h3>
        {chants.length > 0 && <span className="text-xs text-foreground/50">{chants.length} chant{chants.length > 1 ? "s" : ""}</span>}
        {estAdmin && (
          <button type="button" onClick={() => setEdition(true)} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-bold hover:border-primary">
            <Pencil className="h-3.5 w-3.5" /> {chants.length ? "Modifier" : "Ajouter"}
          </button>
        )}
      </div>
      {chants.length > 0 ? (
        // 1.4.18 : liste numérotée ; on touche une ligne, les chants se lisent ensuite l'un après l'autre.
        <ol className="overflow-hidden rounded-2xl border border-border">
          {chants.map((c, k) => (
            <li key={c.id} className={k ? "border-t border-border" : ""}>
              <button type="button" onClick={() => setLecture(k)} aria-label={`Chant ${k + 1} : ${c.parole.title}`}
                className="flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-muted/50 active:bg-muted">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: couleurChant(k) }}>{k + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{c.parole.title}</span>
                <ChevronRight className="h-5 w-5 shrink-0 text-foreground/40" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-foreground/50">Aucun chant choisi : touchez « Ajouter ».</p>
      )}
      {lecture !== null && <ChantsStories chants={chants} depart={lecture} onClose={() => setLecture(null)} />}
      {estAdmin && <EditeurChants ouvert={edition} chants={chants} reunionId={reunion.id} onClose={() => setEdition(false)} onEnregistre={recharger} />}
    </div>
  );
}
