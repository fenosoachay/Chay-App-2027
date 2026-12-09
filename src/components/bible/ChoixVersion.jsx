import React from "react";
import { Check, Columns2, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { VERSIONS } from "@/lib/bibleConstants";

// 1.4.15 : choix de la version (toutes du domaine public, dans l'app : hors ligne) et lecture à 2 versions.
const GROUPES = [
  { titre: "Français · domaine public", liste: () => VERSIONS.fr },
  { titre: "Autres langues", liste: () => [...VERSIONS.mg, ...VERSIONS.en] },
];

function Liste({ actif, onChoisir, sauf }) {
  return GROUPES.map((g) => (
    <div key={g.titre} className="mb-3">
      <p className="mb-1 px-1 text-xs font-bold uppercase tracking-wide text-foreground/50">{g.titre}</p>
      <ul className="overflow-hidden rounded-2xl border border-border">
        {g.liste().filter((v) => v.id !== sauf).map((v) => (
          <li key={v.id}>
            <button type="button" onClick={() => onChoisir(v.id)} aria-pressed={actif === v.id}
              className={`flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left text-sm last:border-b-0 ${actif === v.id ? "bg-primary/10 font-bold" : "hover:bg-muted"}`}>
              <span className="min-w-0 flex-1">{v.label}</span>
              {actif === v.id && <Check className="h-4 w-4 shrink-0 text-primary" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  ));
}

export default function ChoixVersion({ open, onOpenChange, versionId, onChoisir, seconde, onSeconde }) {
  const [mode, setMode] = React.useState("principale");
  React.useEffect(() => { if (open) setMode("principale"); }, [open]);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88dvh]">
        <DrawerHeader className="shrink-0">
          <DrawerTitle>{mode === "principale" ? "Version de la Bible" : "Deuxième version"}</DrawerTitle>
          <DrawerDescription>{mode === "principale" ? "Toutes sont disponibles hors connexion." : "Affichée sous chaque verset."}</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-[calc(var(--sa-bottom)+1rem)]">
          {mode === "principale" ? (
            <>
              <Liste actif={versionId} onChoisir={(id) => { onChoisir(id); onOpenChange(false); }} />
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setMode("seconde")} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-bold hover:bg-muted">
                  <Columns2 className="h-4 w-4 text-primary" /> {seconde ? "Changer la 2e version" : "Lire à 2 versions"}
                </button>
                {seconde && (
                  <button type="button" onClick={() => { onSeconde(null); onOpenChange(false); }} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-bold hover:bg-muted">
                    <X className="h-4 w-4" /> Une seule version
                  </button>
                )}
              </div>
            </>
          ) : (
            <Liste actif={seconde} sauf={versionId} onChoisir={(id) => { onSeconde(id); onOpenChange(false); }} />
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
