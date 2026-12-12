import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, Wand2, Timer, Save, Plus, Trash2, FileText, Search, Upload, Check, X, Lock, Unlock, Copy } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { ANIMATIONS_KARAOKE, ANIMATION_DEFAUT, FONDS_KARAOKE, cssFond, depuisMinutes, dupliquerLignes, enMinutes, lireAnimation, lireFond, proposerTemps } from "@/lib/karaoke";
import ListeTriable from "@/components/media/ListeTriable";
import ChoixAnimationKaraoke from "@/components/admin/ChoixAnimationKaraoke";
import { lignesParole } from "@/lib/texteHtml";
import { FORMATS_PAROLES, chercherPistes, lignesDepuisFichier } from "@/lib/importParoles";

// 1.4.15 : Admin › Multimédia › Karaoké. Un karaoké par chant, indépendant des Paroles (une parole peut servir de
// point de départ, sans jamais être modifiée). Chaque ligne : début en minutes:secondes et texte, modifiables,
// ajoutées ou supprimées à la main. « Proposer les temps » répartit les lignes sur la durée du chant.
// Fond en dégradé par chant, ou le fond par défaut (enregistrement musique_id « defaut »).

function ChoixFond({ valeur, onChange }) {
  const c = valeur || FONDS_KARAOKE[0].couleurs;
  const changer = (i, v) => { const n = [...c]; n[i] = v; onChange(n); };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {FONDS_KARAOKE.map((f) => (
          <button key={f.nom} type="button" onClick={() => onChange(f.couleurs)} title={f.nom} aria-label={`Fond ${f.nom}`}
            className={`h-9 w-14 rounded-lg border-2 ${c.join() === f.couleurs.join() ? "border-foreground" : "border-transparent"}`} style={{ background: cssFond(f.couleurs) }} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {c.map((x, i) => <input key={i} type="color" value={x} onChange={(e) => changer(i, e.target.value)} aria-label={`Couleur ${i + 1}`} className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent" />)}
        {c.length < 3
          ? <button type="button" onClick={() => onChange([...c, "#ffffff"])} className="rounded-full border border-border px-2 py-1 font-bold">+ 3e couleur</button>
          : <button type="button" onClick={() => onChange(c.slice(0, 2))} className="rounded-full border border-border px-2 py-1 font-bold">− 3e couleur</button>}
        <span className="ml-1 inline-block h-8 flex-1 min-w-[6rem] rounded-lg" style={{ background: cssFond(c) }} aria-hidden="true" />
      </div>
    </div>
  );
}

// 1.4.17 : chaque ligne a une clé stable (glisser-déposer au cadenas, lignes cochées pour la copie).
let compteur = 0;
const nouvelleCle = () => `l${Date.now().toString(36)}${(compteur += 1)}`;
const ligne = (temps = "", texte = "") => ({ cle: nouvelleCle(), temps, texte });
const vide = () => ligne();

export default function AdminKaraoke() {
  const { toast } = useToast();
  const [pistes, setPistes] = useState(null);
  const [karaokes, setKaraokes] = useState([]);
  const [paroles, setParoles] = useState([]);
  const [defaut, setDefaut] = useState(null); // enregistrement « defaut »
  const [fondDefaut, setFondDefaut] = useState(null);
  const [pisteId, setPisteId] = useState("");
  const [titre, setTitre] = useState("");
  const [fond, setFond] = useState(null); // null = fond par défaut
  const [animation, setAnimation] = useState(""); // "" = animation par défaut
  const [animationDefaut, setAnimationDefaut] = useState(ANIMATION_DEFAUT);
  const [lignes, setLignes] = useState([]);
  const [duree, setDuree] = useState(0);
  const [joue, setJoue] = useState(false);
  const [maintenant, setMaintenant] = useState(0);
  const [occupe, setOccupe] = useState(false);
  const audio = useRef(null);
  const fichier = useRef(null);
  const [recherche, setRecherche] = useState("");
  // 1.4.17 : cadenas ouvert = on glisse les lignes pour changer leur place ; lignes cochées = à dupliquer.
  const [deplacement, setDeplacement] = useState(false);
  const [choisies, setChoisies] = useState(() => new Set());

  useEffect(() => {
    Promise.all([
      base44.entities.MusicTrack.list("title", 1000).catch(() => []),
      base44.entities.Karaoke.list("-updated_date", 1000).catch(() => []),
      base44.entities.Paroles.list("title", 500).catch(() => []),
    ]).then(([p, k, pa]) => {
      setPistes((p || []).filter((x) => x.audio_url));
      const d = (k || []).find((x) => x.musique_id === "defaut") || null;
      setDefaut(d);
      setFondDefaut(lireFond(d?.fond));
      setAnimationDefaut(lireAnimation(d?.animation) || ANIMATION_DEFAUT);
      setKaraokes((k || []).filter((x) => x.musique_id !== "defaut"));
      setParoles((pa || []).filter((x) => x.body));
    });
  }, []);

  const piste = useMemo(() => pistes?.find((p) => p.id === pisteId) || null, [pistes, pisteId]);
  const existant = useMemo(() => karaokes.find((k) => k.musique_id === pisteId) || null, [karaokes, pisteId]);

  const choisir = (id) => {
    audio.current?.pause();
    setPisteId(id);
    setMaintenant(0);
    const k = karaokes.find((x) => x.musique_id === id);
    const p = pistes.find((x) => x.id === id);
    setTitre(k?.titre || p?.title || "");
    setFond(lireFond(k?.fond));
    setAnimation(lireAnimation(k?.animation));
    setDuree(Number(p?.duration_seconds) || 0);
    let l = [];
    try { l = JSON.parse(k?.lignes || "[]"); } catch { l = []; }
    setLignes(Array.isArray(l) && l.length ? l.map((x) => ligne(x.t === null || x.t === undefined ? "" : enMinutes(x.t), String(x.texte || ""))) : []);
    setChoisies(new Set());
    setDeplacement(false);
  };

  const importer = (id) => {
    const p = paroles.find((x) => x.id === id);
    if (!p) return;
    if (lignes.some((l) => l.texte.trim()) && !globalThis.confirm?.("Remplacer les lignes actuelles par cette parole ?")) return;
    setLignes(lignesParole(p.body).map((texte) => ligne("", texte)));
    setChoisies(new Set());
  };
  // 1.4.16 : paroles depuis un fichier (.txt, .docx, .odt) : une ligne du fichier = une ligne, l'admin met les temps.
  const importerFichier = async (f) => {
    if (!f) return;
    try {
      const l = lignesDepuisFichier(f.name, new Uint8Array(await f.arrayBuffer()));
      if (!l.length) { toast({ title: "Aucune ligne trouvée", description: "Le fichier semble vide.", variant: "destructive" }); return; }
      if (lignes.some((x) => x.texte.trim()) && !globalThis.confirm?.(`Remplacer les lignes actuelles par les ${l.length} lignes du fichier ?`)) return;
      setLignes(l.map((texte) => ligne("", texte)));
      setChoisies(new Set());
      toast({ title: `${l.length} lignes importées`, description: "Il reste à mettre les temps (⏱ pendant l'écoute, ou « Proposer les temps »)." });
    } catch (e) {
      toast({ title: "Import impossible", description: e?.message || "Fichier illisible.", variant: "destructive" });
    }
  };
  const proposer = () => {
    if (!duree) { toast({ title: "Durée du chant inconnue", description: "Touchez ▶ une seconde, puis réessayez." }); return; }
    if (lignes.some((l) => l.temps.trim()) && !globalThis.confirm?.("Remplacer tous les temps par des propositions ?")) return;
    const t = proposerTemps(lignes.map((l) => l.texte), duree);
    setLignes((ls) => ls.map((l, i) => ({ ...l, temps: enMinutes(t[i]) })));
  };
  const maj = (i, champ, v) => setLignes((ls) => ls.map((l, k) => (k === i ? { ...l, [champ]: v } : l)));
  const inserer = (i) => setLignes((ls) => [...ls.slice(0, i + 1), vide(), ...ls.slice(i + 1)]);
  const retirer = (i) => setLignes((ls) => ls.filter((_, k) => k !== i));
  const cocher = (cle) => setChoisies((s) => { const n = new Set(s); if (n.has(cle)) n.delete(cle); else n.add(cle); return n; });
  const dupliquer = () => {
    const n = lignes.filter((l) => choisies.has(l.cle)).length;
    if (!n) return;
    setLignes((ls) => dupliquerLignes(ls, choisies, nouvelleCle));
    setChoisies(new Set());
    toast({ title: n > 1 ? `${n} lignes dupliquées` : "Ligne dupliquée", description: "Les copies sont juste après, sans temps : mettez-les pendant l'écoute (⏱)." });
  };
  const ecouter = (sec) => {
    const a = audio.current;
    if (!a) return;
    if (sec !== undefined) { a.currentTime = sec; a.play().catch(() => {}); return; }
    if (a.paused) a.play().catch(() => {}); else a.pause();
  };

  const secondes = lignes.map((l) => depuisMinutes(l.temps));
  const erreur = lignes.findIndex((l, i) => l.texte.trim() && (secondes[i] === null || (i > 0 && secondes[i - 1] !== null && secondes[i] < secondes[i - 1])));
  const pret = lignes.some((l) => l.texte.trim()) && erreur === -1;

  const enregistrer = async () => {
    if (!pret) return;
    setOccupe(true);
    const data = {
      musique_id: pisteId,
      titre: titre.trim(),
      fond: fond ? fond.join(",") : "",
      animation,
      lignes: JSON.stringify(lignes.filter((l) => l.texte.trim()).map((l, i) => ({ t: depuisMinutes(l.temps), texte: l.texte.trim(), i }))
        .map(({ t, texte }) => ({ t, texte }))),
    };
    try {
      const r = existant ? await base44.entities.Karaoke.update(existant.id, data) : await base44.entities.Karaoke.create(data);
      setKaraokes((k) => [r, ...k.filter((x) => x.musique_id !== pisteId)]);
      toast({ title: "Karaoké enregistré", description: titre || piste?.title });
    } catch {
      toast({ title: "Échec de l'enregistrement", variant: "destructive" });
    } finally { setOccupe(false); }
  };
  const supprimer = async () => {
    if (!existant || !globalThis.confirm?.("Supprimer le karaoké de ce chant ?")) return;
    setOccupe(true);
    try {
      await base44.entities.Karaoke.delete(existant.id);
      setKaraokes((k) => k.filter((x) => x.id !== existant.id));
      setLignes([]);
      toast({ title: "Karaoké supprimé" });
    } catch { toast({ title: "Suppression impossible", variant: "destructive" }); } finally { setOccupe(false); }
  };
  const enregistrerDefaut = async () => {
    setOccupe(true);
    const data = { musique_id: "defaut", titre: "Fond par défaut", lignes: "[]", fond: (fondDefaut || FONDS_KARAOKE[0].couleurs).join(","), animation: animationDefaut };
    try {
      const r = defaut ? await base44.entities.Karaoke.update(defaut.id, data) : await base44.entities.Karaoke.create(data);
      setDefaut(r);
      toast({ title: "Réglages par défaut enregistrés" });
    } catch { toast({ title: "Échec de l'enregistrement", variant: "destructive" }); } finally { setOccupe(false); }
  };

  if (pistes === null) return <p className="text-sm text-foreground/60">Chargement…</p>;
  const faits = new Set(karaokes.map((k) => k.musique_id));
  const resultats = chercherPistes(pistes, recherche, Infinity);

  return (
    <div className="space-y-5">
      <details className="rounded-2xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-bold">Fond et animation par défaut (chants sans choix)</summary>
        <div className="mt-3 space-y-3">
          <ChoixFond valeur={fondDefaut} onChange={setFondDefaut} />
          <p className="pt-1 text-sm font-bold">Animation du texte par défaut</p>
          <ChoixAnimationKaraoke valeur={animationDefaut} onChange={setAnimationDefaut} fond={fondDefaut} />
          <button type="button" onClick={enregistrerDefaut} disabled={occupe} className="rounded-full bg-primary px-4 py-1.5 text-sm font-bold text-primary-foreground disabled:opacity-40">Enregistrer les réglages par défaut</button>
        </div>
      </details>

      {/* 1.4.16 : liste de tous les chants, filtrée par la recherche. */}
      {piste ? (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{faits.has(piste.id) ? "✓ " : ""}{piste.title}{piste.artist ? ` · ${piste.artist}` : ""}</span>
          <button type="button" onClick={() => { audio.current?.pause(); setPisteId(""); setRecherche(""); }} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-bold">
            <X className="h-3.5 w-3.5" /> Changer de chant
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <label className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-foreground/50" />
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un chant (titre ou artiste)" aria-label="Rechercher un chant"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </label>
          <p className="text-xs text-foreground/60">
            {recherche.trim() ? `${resultats.length} chant${resultats.length > 1 ? "s" : ""} trouvé${resultats.length > 1 ? "s" : ""}` : `${pistes.length} chants`} · {faits.size} karaokés déjà faits (✓).
          </p>
          <ul className="max-h-96 divide-y divide-border overflow-y-auto rounded-xl border border-border">
            {resultats.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => choisir(p.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
                  {faits.has(p.id) ? <Check className="h-4 w-4 shrink-0 text-emerald-500" aria-label="Karaoké déjà fait" /> : <span className="w-4 shrink-0" />}
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.title}</span>
                  {p.artist && <span className="shrink-0 truncate text-xs text-foreground/50">{p.artist}</span>}
                </button>
              </li>
            ))}
            {!resultats.length && <li className="px-3 py-2 text-sm text-foreground/60">Aucun chant trouvé.</li>}
          </ul>
        </div>
      )}

      {piste && (
        <>
          <label className="block text-sm font-medium">
            Titre affiché en haut
            <input value={titre} onChange={(e) => setTitre(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2" />
          </label>

          <div className="space-y-2 rounded-2xl border border-border p-3">
            <label className="flex items-center gap-2 text-sm font-bold">
              <input type="checkbox" checked={!fond} onChange={(e) => setFond(e.target.checked ? null : (fondDefaut || FONDS_KARAOKE[0].couleurs))} />
              Utiliser le fond par défaut
            </label>
            {fond && <ChoixFond valeur={fond} onChange={setFond} />}
          </div>

          {/* 1.4.16 : animation du passage d'une phrase à l'autre, avec une démonstration de chacune. */}
          <details className="rounded-2xl border border-border p-3">
            <summary className="cursor-pointer text-sm font-bold">
              Animation du texte : {ANIMATIONS_KARAOKE.find((a) => a.id === animation)?.nom || `par défaut (${ANIMATIONS_KARAOKE.find((a) => a.id === animationDefaut)?.nom || "Fondu doux"})`}
            </summary>
            <div className="mt-3">
              <ChoixAnimationKaraoke valeur={animation} onChange={setAnimation} fond={fond || fondDefaut} avecDefaut
                nomDefaut={ANIMATIONS_KARAOKE.find((a) => a.id === animationDefaut)?.nom} />
            </div>
          </details>

          <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-background/95 p-3 backdrop-blur">
            <button type="button" onClick={() => ecouter()} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-bold text-primary-foreground">
              {joue ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />} {enMinutes(maintenant)}{duree ? ` / ${enMinutes(Math.round(duree))}` : ""}
            </button>
            <button type="button" onClick={proposer} disabled={!lignes.length} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm font-bold disabled:opacity-40">
              <Wand2 className="h-4 w-4" /> Proposer les temps
            </button>
            <button type="button" onClick={enregistrer} disabled={!pret || occupe} className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#f5b93a] px-3 py-1.5 text-sm font-bold text-[#1a1206] disabled:opacity-40">
              <Save className="h-4 w-4" /> Enregistrer
            </button>
            <audio
              ref={audio}
              src={piste.audio_url}
              preload="metadata"
              onLoadedMetadata={(e) => { if (e.currentTarget.duration && Number.isFinite(e.currentTarget.duration)) setDuree(e.currentTarget.duration); }}
              onTimeUpdate={(e) => setMaintenant(Math.round(e.currentTarget.currentTime * 10) / 10)}
              onPlay={() => setJoue(true)}
              onPause={() => setJoue(false)}
              className="hidden"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <FileText className="h-4 w-4 text-foreground/60" />
            <select value="" onChange={(e) => importer(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2">
              <option value="">Partir d'une parole (facultatif)…</option>
              {paroles.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
            <button type="button" onClick={() => fichier.current?.click()} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-sm font-bold">
              <Upload className="h-4 w-4" /> Importer un fichier
            </button>
            <input ref={fichier} type="file" accept={FORMATS_PAROLES} className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; importerFichier(f); }} />
          </div>
          <p className="-mt-3 text-xs text-foreground/60">Fichier .txt, Word (.docx) ou LibreOffice (.odt), déjà mis en lignes : chaque ligne devient une ligne du karaoké, les lignes vides sont ignorées.</p>

          <p className="text-xs text-foreground/60">
            Temps en minutes:secondes (ex. 1:05). ⏱ prend le moment de l'écoute, ▶ écoute depuis la ligne (le même bouton met en pause).
            {erreur >= 0 ? ` Ligne ${erreur + 1} : temps manquant ou avant la ligne précédente.` : ""}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setDeplacement((d) => !d)} disabled={lignes.length < 2}
              title={deplacement ? "Fermer le cadenas" : "Ouvrir le cadenas pour changer la place des lignes"}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-bold disabled:opacity-40 ${deplacement ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>
              {deplacement ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />} {deplacement ? "Terminé" : "Changer la place"}
            </button>
            {!deplacement && (
              <button type="button" onClick={dupliquer} disabled={!choisies.size}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm font-bold disabled:opacity-40">
                <Copy className="h-4 w-4" /> Dupliquer{choisies.size ? ` (${choisies.size})` : ""}
              </button>
            )}
            {!deplacement && choisies.size > 0 && (
              <button type="button" onClick={() => setChoisies(new Set())} className="text-xs font-bold text-foreground/60 underline">Tout décocher</button>
            )}
            {!deplacement && !choisies.size && <span className="text-xs text-foreground/55">Cochez une ou plusieurs lignes pour les dupliquer.</span>}
          </div>

          {deplacement ? (
            <ListeTriable
              id="karaoke-lignes"
              items={lignes.map((l) => ({ ...l, id: l.cle }))}
              onReorder={(liste) => setLignes(liste.map(({ id, ...l }) => l))}
              className="space-y-1.5"
              rowClassName="!rounded-xl !p-1.5"
              renderRow={(l, i) => (
                <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                  <span className="w-6 shrink-0 text-right text-xs text-foreground/50">{i + 1}</span>
                  <span className="w-12 shrink-0 font-mono text-xs text-foreground/60">{l.temps || "—"}</span>
                  <span className="min-w-0 flex-1 truncate">{l.texte || <em className="text-foreground/40">(vide)</em>}</span>
                </div>
              )}
            />
          ) : (
          <ol className="space-y-1.5">
            {lignes.map((l, i) => {
              const s = secondes[i];
              const enCours = s !== null && maintenant >= s && (secondes[i + 1] == null || maintenant < secondes[i + 1]);
              return (
                <li key={l.cle} className={`flex flex-wrap items-center gap-1.5 rounded-xl border px-2 py-1.5 sm:flex-nowrap ${i === erreur ? "border-destructive" : enCours ? "border-primary bg-primary/10" : "border-border"}`}>
                  <input type="checkbox" checked={choisies.has(l.cle)} onChange={() => cocher(l.cle)} aria-label={`Choisir la ligne ${i + 1} (dupliquer)`}
                    className="h-4 w-4 shrink-0 accent-[#f5b93a]" />
                  <input value={l.temps} onChange={(e) => maj(i, "temps", e.target.value)} inputMode="decimal" placeholder="0:00" aria-label={`Début de la ligne ${i + 1}`}
                    className="w-[4.5rem] shrink-0 rounded-lg border border-border bg-background px-1.5 py-1 text-center font-mono text-sm" />
                  <button type="button" onClick={() => maj(i, "temps", enMinutes(maintenant))} title="Prendre le moment de l'écoute" aria-label="Maintenant" className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted"><Timer className="h-4 w-4" /></button>
                  {/* 1.4.17 : le même bouton met en pause la ligne en cours d'écoute. */}
                  <button type="button" onClick={() => { if (joue && enCours) ecouter(); else if (s !== null) ecouter(s); }} disabled={s === null}
                    title={joue && enCours ? "Pause" : "Écouter depuis cette ligne"} aria-label={joue && enCours ? "Pause" : "Écouter depuis cette ligne"}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted disabled:opacity-30">{joue && enCours ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
                  <input value={l.texte} onChange={(e) => maj(i, "texte", e.target.value)} placeholder="Texte de la ligne" aria-label={`Texte de la ligne ${i + 1}`}
                    className="order-last min-w-0 basis-full rounded-lg border border-border bg-background px-2 py-1 text-sm sm:order-none sm:basis-auto sm:flex-1" />
                  <button type="button" onClick={() => inserer(i)} title="Ajouter une ligne en dessous" aria-label="Ajouter une ligne en dessous" className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-muted"><Plus className="h-4 w-4" /></button>
                  <button type="button" onClick={() => retirer(i)} title="Supprimer la ligne" aria-label="Supprimer la ligne" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-destructive hover:bg-muted"><Trash2 className="h-4 w-4" /></button>
                </li>
              );
            })}
          </ol>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setLignes((ls) => [...ls, vide()])} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm font-bold"><Plus className="h-4 w-4" /> Ajouter une ligne</button>
            {existant && <button type="button" onClick={supprimer} disabled={occupe} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-destructive px-3 py-1.5 text-sm font-bold text-destructive"><Trash2 className="h-4 w-4" /> Supprimer le karaoké</button>}
          </div>
        </>
      )}
    </div>
  );
}
