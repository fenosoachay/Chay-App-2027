// 1.4.18 — Administration › Annonce fête : période, texte qui défile, jusqu'à 5 décorations, emplacements,
// public ; aperçu en direct. Synchronisé avec le site chay.fr (www/site/chay.js lit la même collection).
import React, { useEffect, useMemo, useState } from "react";
import { Copy, Loader2, Pencil, PartyPopper, Plus, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import DecorationsFete from "@/components/fete/DecorationsFete";
import TexteFete from "@/components/fete/TexteFete";
import { DECORATIONS, MAX_DECORATIONS, nettoyerDecorations } from "@/lib/decorationsFete";
import { etatFete, LIEUX_DECO, POSITIONS_TEXTE, STYLES_TEXTE } from "@/lib/fetes";
import { rechargerFetes } from "@/hooks/useFete";
import { AUDIENCES } from "@/lib/audience";

const ETATS = {
  en_cours: ["En cours", "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"],
  programmee: ["Programmée", "bg-blue-500/15 text-blue-600 dark:text-blue-400"],
  terminee: ["Terminée", "bg-muted text-foreground/60"],
  desactivee: ["Désactivée", "bg-muted text-foreground/50"],
};
const VIDE = {
  titre: "", debut: "", fin: "", actif: true, texte: "", vitesse: "normale", style_texte: "or",
  positions_texte: ["haut", "site"], decorations: [], intensite: "moyenne", vitesse_deco: "normale",
  zone: "fond", lieux_deco: ["accueil", "site"], audience: "tous",
};

// Dates : champ « datetime-local » (heure du téléphone) <-> ISO enregistré par le serveur.
const versChamp = (v) => {
  const d = new Date(String(v || "").replace(" ", "T"));
  if (!Number.isFinite(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const versIso = (v) => (v ? new Date(v).toISOString() : "");
const datesFr = (f) => {
  const o = { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" };
  const d = (v) => new Date(String(v || "").replace(" ", "T")).toLocaleString("fr-FR", o);
  return `${d(f.debut)} → ${d(f.fin)}`;
};

function Puces({ options, valeurs, onChange, max }) {
  const basculer = (v) => {
    if (valeurs.includes(v)) onChange(valeurs.filter((x) => x !== v));
    else if (!max || valeurs.length < max) onChange([...valeurs, v]);
  };
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          onClick={() => basculer(v)}
          className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${valeurs.includes(v) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Choix({ options, valeur, onChange }) {
  return <Puces options={options} valeurs={[valeur]} onChange={(l) => onChange(l.find((x) => x !== valeur) || valeur)} />;
}

const Bloc = ({ titre, aide, children }) => (
  <div className="space-y-2">
    <div className="text-sm font-bold">{titre}</div>
    {aide && <p className="text-xs text-foreground/55">{aide}</p>}
    {children}
  </div>
);

function Apercu({ f }) {
  const deco = nettoyerDecorations(f.decorations);
  const devant = f.zone === "devant";
  const fete = { ...f, texte: f.texte || "Joyeux Noël à tous !\nArahaba tratry ny Krismasy !" };
  return (
    <div className="relative mx-auto h-[520px] w-full max-w-[300px] overflow-hidden rounded-[2rem] border-4 border-neutral-800 text-white" style={{ background: "radial-gradient(120% 80% at 50% 0%, #241b5a 0%, #16123c 55%, #100d2b 100%)" }}>
      {!devant && <DecorationsFete key={`f-${deco.join()}`} types={deco} intensite={f.intensite} vitesse={f.vitesse_deco} className="absolute inset-0 h-full w-full" />}
      <div className="relative z-[2] px-4 pt-5 text-center">
        {f.positions_texte.includes("haut") && <TexteFete fete={fete} className="mb-3 text-xs" />}
        <div className="text-2xl font-extrabold" style={{ background: "linear-gradient(90deg,#4A6CFE,#8A56E2,#FF57B2)", WebkitBackgroundClip: "text", color: "transparent" }}>ÉGLISE CHAY</div>
        <div className="mt-1 text-xl" style={{ fontFamily: "'Great Vibes', cursive", color: "#FFC21A" }}>The Path of Perfection.</div>
        <div className="mt-1 text-sm font-semibold text-white/85">Shalom</div>
        <div className="mt-4 h-24 rounded-2xl" style={{ background: "linear-gradient(120deg,#4A6CFE,#8A56E2,#FF57B2)" }} />
        <div className="mt-3 h-16 rounded-2xl bg-black/80" />
        <div className="mt-3 h-16 rounded-2xl bg-black/80" />
        <div className="mt-4 flex justify-center gap-2">{[0, 1, 2, 3].map((i) => <span key={i} className="h-8 w-8 rounded-full border border-white/30" />)}</div>
        {f.positions_texte.includes("bas") && <TexteFete fete={fete} className="mt-4 text-xs" />}
      </div>
      {devant && <DecorationsFete key={`d-${deco.join()}`} types={deco} intensite={f.intensite} vitesse={f.vitesse_deco} className="absolute inset-0 z-[3] h-full w-full" />}
    </div>
  );
}

export default function AdminAnnonceFete() {
  const { toast } = useToast();
  const [liste, setListe] = useState(null);
  const [form, setForm] = useState(null); // null : liste ; sinon fête en cours de modification
  const [enCours, setEnCours] = useState(false);
  const maj = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const charger = () => base44.entities.AnnonceFete.list("-debut", 100).then((l) => setListe(l || [])).catch(() => setListe([]));
  useEffect(() => { charger(); }, []);

  const ouvrir = (f, copie = false) => setForm({
    ...VIDE, ...(f || {}),
    id: copie ? undefined : f?.id,
    titre: copie ? `${f.titre} (copie)` : f?.titre || "",
    debut: versChamp(f?.debut), fin: versChamp(f?.fin),
    decorations: nettoyerDecorations(f?.decorations),
    positions_texte: Array.isArray(f?.positions_texte) ? f.positions_texte : VIDE.positions_texte,
    lieux_deco: Array.isArray(f?.lieux_deco) ? f.lieux_deco : VIDE.lieux_deco,
  });

  const enregistrer = async () => {
    if (!form.titre.trim() || !form.debut || !form.fin) {
      toast({ title: "Il manque des informations", description: "Nom, début et fin sont obligatoires.", variant: "destructive" });
      return;
    }
    if (new Date(form.fin) <= new Date(form.debut)) {
      toast({ title: "Période impossible", description: "La fin doit être après le début.", variant: "destructive" });
      return;
    }
    setEnCours(true);
    const { id, ...reste } = form;
    const donnees = {
      titre: reste.titre.trim().slice(0, 100), debut: versIso(reste.debut), fin: versIso(reste.fin), actif: !!reste.actif,
      texte: String(reste.texte || "").slice(0, 2000), vitesse: reste.vitesse, style_texte: reste.style_texte,
      positions_texte: reste.positions_texte, decorations: nettoyerDecorations(reste.decorations), intensite: reste.intensite,
      vitesse_deco: reste.vitesse_deco, zone: reste.zone, lieux_deco: reste.lieux_deco, audience: reste.audience,
    };
    try {
      if (id) await base44.entities.AnnonceFete.update(id, donnees);
      else await base44.entities.AnnonceFete.create(donnees);
      toast({ title: "Annonce fête enregistrée", description: "L'app et le site chay.fr l'afficheront pendant sa période." });
      setForm(null);
      charger();
      rechargerFetes();
    } catch (e) {
      toast({ title: "Enregistrement impossible", description: e?.message || "Réessayez.", variant: "destructive" });
    }
    setEnCours(false);
  };

  const supprimer = async (f) => {
    if (!window.confirm(`Supprimer « ${f.titre} » ?`)) return;
    try { await base44.entities.AnnonceFete.delete(f.id); charger(); rechargerFetes(); } catch (e) {
      toast({ title: "Suppression impossible", description: e?.message || "Réessayez.", variant: "destructive" });
    }
  };

  const optionsDeco = useMemo(() => DECORATIONS.map((fam) => fam), []);

  if (!form) {
    return (
      <section className="rounded-[2rem] border border-border bg-background/40 p-5 md:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <PartyPopper className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold flex-1">Annonce fête</h2>
          <button type="button" onClick={() => ouvrir(null)} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
            <Plus className="h-4 w-4" /> Nouvelle
          </button>
        </div>
        <p className="text-sm text-foreground/60">Texte qui défile et décorations pour une période (Noël, Nouvel an, Pâques…), dans l'app et sur le site chay.fr. Une seule s'affiche à la fois : celle en cours.</p>
        {liste === null ? (
          <div className="py-8 grid place-items-center"><Loader2 className="h-5 w-5 animate-spin" /></div>
        ) : liste.length === 0 ? (
          <p className="py-6 text-center text-sm text-foreground/50">Aucune annonce fête pour le moment.</p>
        ) : (
          <div className="space-y-2">
            {liste.map((f) => {
              const [lib, cls] = ETATS[etatFete(f)];
              return (
                <div key={f.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold truncate">{f.titre}</div>
                    <div className="text-xs text-foreground/55">{datesFr(f)}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{lib}</span>
                  <button type="button" aria-label="Modifier" onClick={() => ouvrir(f)} className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted"><Pencil className="h-4 w-4" /></button>
                  <button type="button" aria-label="Dupliquer" onClick={() => ouvrir(f, true)} className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted"><Copy className="h-4 w-4" /></button>
                  <button type="button" aria-label="Supprimer" onClick={() => supprimer(f)} className="h-9 w-9 grid place-items-center rounded-full hover:bg-muted text-red-500"><Trash2 className="h-4 w-4" /></button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="rounded-[2rem] border border-border bg-background/40 p-5 md:p-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Bloc titre="Nom de la fête">
            <input value={form.titre} onChange={(e) => maj("titre", e.target.value)} placeholder="Noël 2026" className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
          </Bloc>
          <Bloc titre="1 · Période" aide="Elle s'affiche et disparaît toute seule aux dates choisies.">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-foreground/60">Début<input type="datetime-local" value={form.debut} onChange={(e) => maj("debut", e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" /></label>
              <label className="text-xs text-foreground/60">Fin<input type="datetime-local" value={form.fin} onChange={(e) => maj("fin", e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.actif} onChange={(e) => maj("actif", e.target.checked)} /> Active</label>
          </Bloc>
          <Bloc titre="2 · Texte qui défile" aide="Une ligne par langue (facultatif). Les lignes défilent l'une après l'autre.">
            <textarea value={form.texte} onChange={(e) => maj("texte", e.target.value)} rows={3} placeholder={"Joyeux Noël à tous !\nArahaba tratry ny Krismasy !\nMerry Christmas!"} className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" />
            <div className="text-xs text-foreground/60">Où afficher le texte</div>
            <Puces options={POSITIONS_TEXTE} valeurs={form.positions_texte} onChange={(v) => maj("positions_texte", v)} />
            <div className="text-xs text-foreground/60">Vitesse</div>
            <Choix options={[["lente", "Lente"], ["normale", "Normale"], ["rapide", "Rapide"]]} valeur={form.vitesse} onChange={(v) => maj("vitesse", v)} />
            <div className="text-xs text-foreground/60">Style</div>
            <Choix options={STYLES_TEXTE} valeur={form.style_texte} onChange={(v) => maj("style_texte", v)} />
          </Bloc>
          <Bloc titre={`3 · Décorations (${form.decorations.length}/${MAX_DECORATIONS})`} aide="Jusqu'à 5 ensemble. L'aperçu montre le rendu combiné.">
            {optionsDeco.map((fam) => (
              <div key={fam.famille} className="space-y-1.5">
                <div className="text-xs text-foreground/60">{fam.famille}</div>
                <Puces options={fam.liste} valeurs={form.decorations} max={MAX_DECORATIONS} onChange={(v) => maj("decorations", v)} />
              </div>
            ))}
            <div className="text-xs text-foreground/60">Intensité</div>
            <Choix options={[["legere", "Légère"], ["moyenne", "Moyenne"], ["forte", "Forte"]]} valeur={form.intensite} onChange={(v) => maj("intensite", v)} />
            <div className="text-xs text-foreground/60">Vitesse</div>
            <Choix options={[["lente", "Lente"], ["normale", "Normale"], ["rapide", "Rapide"]]} valeur={form.vitesse_deco} onChange={(v) => maj("vitesse_deco", v)} />
            <div className="text-xs text-foreground/60">Zone</div>
            <Choix options={[["fond", "Derrière les cartes"], ["devant", "Devant tout"]]} valeur={form.zone} onChange={(v) => maj("zone", v)} />
            <div className="text-xs text-foreground/60">Où afficher les décorations</div>
            <Puces options={LIEUX_DECO} valeurs={form.lieux_deco} onChange={(v) => maj("lieux_deco", v)} />
          </Bloc>
          <Bloc titre="4 · Pour qui" aide="Le site chay.fr n'affiche que les fêtes pour tout le monde.">
            <Choix options={AUDIENCES.map((a) => [a.value, a.value === "tous" ? "Tout le monde" : a.label])} valeur={form.audience} onChange={(v) => maj("audience", v)} />
          </Bloc>
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={() => setForm(null)} className="flex-1 rounded-full border border-border px-4 py-3 text-sm font-bold">Annuler</button>
            <button type="button" onClick={enregistrer} disabled={enCours} className="flex-1 rounded-full bg-primary px-4 py-3 text-sm font-bold text-primary-foreground disabled:opacity-50 inline-flex items-center justify-center gap-2">
              {enCours && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer
            </button>
          </div>
        </div>
        <div className="lg:sticky lg:top-4 self-start space-y-2">
          <div className="text-sm font-bold text-center">Aperçu</div>
          <Apercu f={form} />
        </div>
      </div>
    </section>
  );
}
