import React, { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { TOUTES_VERSIONS } from "@/lib/bibleConstants";
import { NIVEAUX_VERSION, VERSION_TOUJOURS, chargerAcces } from "@/lib/bibleAcces";

// 1.4.16 : Admin › Multimédia › Verset › Versions de la Bible. Pour chaque version : à partir de quel niveau elle
// apparaît dans la liste de lecture (et la 2e version) et dans le comparateur. Fiche BibleReglage cle « versions ».

const MODES = [
  { cle: "lecture", titre: "Liste de lecture" },
  { cle: "comparateur", titre: "Comparateur" },
];

export default function AdminVersionsBible() {
  const { toast } = useToast();
  const [fiche, setFiche] = useState(undefined);
  const [acces, setAcces] = useState({});
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    chargerAcces()
      .then(({ fiche: f, acces: a }) => { setFiche(f); setAcces(a); })
      .catch((e) => {
        setFiche(null);
        toast({ title: "Réglages introuvables", description: e?.status === 404 ? "La migration 1.4.16 n'a pas encore été faite sur le serveur." : "Vérifiez la connexion.", variant: "destructive" });
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const valeur = (id, mode) => acces[id]?.[mode] || "tous";
  const changer = (id, mode, v) => setAcces((a) => ({ ...a, [id]: { lecture: valeur(id, "lecture"), comparateur: valeur(id, "comparateur"), [mode]: v } }));

  const enregistrer = async () => {
    setOccupe(true);
    const propre = Object.fromEntries(TOUTES_VERSIONS.filter((v) => v.id !== VERSION_TOUJOURS)
      .map((v) => [v.id, { lecture: valeur(v.id, "lecture"), comparateur: valeur(v.id, "comparateur") }]));
    try {
      const data = { cle: "versions", valeur: JSON.stringify(propre) };
      const r = fiche ? await base44.entities.BibleReglage.update(fiche.id, data) : await base44.entities.BibleReglage.create(data);
      setFiche(r);
      toast({ title: "Versions enregistrées", description: "Les membres verront le changement à la prochaine ouverture de la Bible." });
    } catch (e) {
      toast({ title: "Enregistrement impossible", description: e?.message || "Réessayez.", variant: "destructive" });
    } finally {
      setOccupe(false);
    }
  };

  if (fiche === undefined) return <div className="py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      <p className="text-sm text-foreground/70">
        Choisissez à partir de quel niveau chaque version est proposée. « Masquée » : personne ne la voit (sauf les admins).
        La Louis Segond reste toujours visible pour tous. Le niveau d'un compte se règle dans Équipe › Gérer les membres.
      </p>
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-foreground/60">
              <th className="px-3 py-2 font-semibold">Version</th>
              {MODES.map((m) => <th key={m.cle} className="px-3 py-2 font-semibold">{m.titre}</th>)}
            </tr>
          </thead>
          <tbody>
            {TOUTES_VERSIONS.map((v) => (
              <tr key={v.id} className="border-b border-border last:border-b-0">
                <td className="px-3 py-2 font-medium">{v.label}</td>
                {MODES.map((m) => (
                  <td key={m.cle} className="px-3 py-2">
                    {v.id === VERSION_TOUJOURS ? (
                      <span className="text-xs text-foreground/50">Tous (toujours)</span>
                    ) : (
                      <select value={valeur(v.id, m.cle)} onChange={(e) => changer(v.id, m.cle, e.target.value)} aria-label={`${v.label} : ${m.titre}`}
                        className={`w-full rounded-lg border border-border bg-background px-2 py-1.5 text-sm ${valeur(v.id, m.cle) === "masquee" ? "text-destructive" : ""}`}>
                        {NIVEAUX_VERSION.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
                      </select>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end">
        <button type="button" onClick={enregistrer} disabled={occupe} className="inline-flex items-center gap-1.5 rounded-full bg-[#f5b93a] px-4 py-2 text-sm font-bold text-[#1a1206] disabled:opacity-40">
          {occupe ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer
        </button>
      </div>
    </div>
  );
}
