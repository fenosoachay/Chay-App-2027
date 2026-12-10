import React, { useEffect, useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { useToast } from "@/components/ui/use-toast";
import { TOUTES_VERSIONS, fichierVersion } from "@/lib/bibleConstants";
import { getLocalChapterVerses } from "@/lib/localBible";
import { useAccesVersions } from "@/lib/bibleAcces";

// 1.4.15 : comparateur : les versets choisis dans toutes les versions (fichiers de l'app, hors connexion).
export default function ComparateurVersets({ open, onOpenChange, bookId, bookName, chapter, numeros, versionActive }) {
  const { toast } = useToast();
  const [lignes, setLignes] = useState(null);
  const { acces, visible } = useAccesVersions(); // 1.4.16 : versions permises au comparateur selon le niveau
  const ref = `${bookName || ""} ${chapter}:${numeros.length > 1 ? `${numeros[0]}-${numeros[numeros.length - 1]}` : numeros[0] || ""}`;

  useEffect(() => {
    if (!open || !bookId || !numeros.length) return undefined;
    let vivant = true;
    setLignes(null);
    const ordre = TOUTES_VERSIONS.filter((v) => v.id === versionActive || visible(v.id, "comparateur")).sort((a, b) => (a.id === versionActive ? -1 : b.id === versionActive ? 1 : 0));
    Promise.all(ordre.map(async (v) => {
      try {
        const versets = await getLocalChapterVerses(fichierVersion(v.id), bookId, chapter);
        const texte = versets.filter((x) => numeros.includes(x.number)).map((x) => (numeros.length > 1 ? `${x.number}. ${x.text}` : x.text)).join(" ");
        return { v, texte };
      } catch { return { v, texte: "" }; }
    })).then((r) => { if (vivant) setLignes(r.filter((x) => x.texte)); });
    return () => { vivant = false; };
  }, [open, bookId, chapter, numeros.join(","), versionActive, acces]); // eslint-disable-line react-hooks/exhaustive-deps

  const copier = async (l) => {
    try { await navigator.clipboard.writeText(`${ref} (${l.v.court || l.v.label})\n${l.texte}`); toast({ title: "Copié" }); } catch { toast({ title: "Copie impossible" }); }
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88dvh]">
        <DrawerHeader className="shrink-0">
          <DrawerTitle className="font-chiffres">{ref}</DrawerTitle>
          <DrawerDescription>{lignes ? `${lignes.length} versions` : "Comparaison des versions"}</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-2 overflow-y-auto px-4 pb-[calc(var(--sa-bottom)+1rem)]">
          {!lignes && <p className="flex items-center gap-2 py-6 text-sm text-foreground/60"><Loader2 className="h-4 w-4 animate-spin" /> Ouverture des versions…</p>}
          {lignes?.map((l) => (
            <div key={l.v.id} className={`rounded-2xl border p-3 ${l.v.id === versionActive ? "border-primary/50 bg-primary/5" : "border-border"}`}>
              <div className="mb-1 flex items-center gap-2">
                <span className="text-xs font-extrabold text-primary">{l.v.label}</span>
                <button type="button" onClick={() => copier(l)} aria-label={`Copier (${l.v.label})`} className="ml-auto grid h-8 w-8 place-items-center rounded-full hover:bg-muted"><Copy className="h-4 w-4" /></button>
              </div>
              <p className="text-[1.02rem] leading-relaxed text-foreground/85">{l.texte}</p>
            </div>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
