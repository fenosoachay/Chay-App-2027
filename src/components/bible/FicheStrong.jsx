import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { chargerLexique, chargerVersetsStrong, decouperStrong, occurrences } from "@/lib/strong";

// 1.4.15 : fiche d'un numéro Strong (mot touché dans la Bible Darby) : mot d'origine, prononciation, définition
// de Strong (traduite en français), mots de la Darby qui le rendent, et les versets où il paraît (toucher : y aller).
// Mots de la Darby dans le champ « e » (pas « k ») : les anciennes APK affichaient « k » sous « Traduit en anglais par ».
export default function FicheStrong({ strong, mot, onOpenChange, books, onAller }) {
  const [entree, setEntree] = useState(null);
  const [liste, setListe] = useState(null);
  const ouvert = Boolean(strong);

  useEffect(() => {
    if (!strong) return undefined;
    let vivant = true;
    setEntree(null); setListe(null);
    chargerLexique().then((l) => vivant && setEntree(l?.[strong] || false)).catch(() => vivant && setEntree(false));
    chargerVersetsStrong().then((d) => vivant && setListe(occurrences(d, strong))).catch(() => vivant && setListe([]));
    return () => { vivant = false; };
  }, [strong]);

  const nomLivre = (id) => books?.find((b) => b.id === id)?.name || id;
  const hebreu = strong?.startsWith("H");

  return (
    <Drawer open={ouvert} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[88dvh]">
        <DrawerHeader className="shrink-0">
          <DrawerTitle className="flex items-baseline gap-2">
            <span>« {mot} »</span>
            <span className="font-chiffres text-sm text-primary">{strong}</span>
          </DrawerTitle>
          <DrawerDescription>{hebreu ? "Mot hébreu (Ancienne Alliance)" : "Mot grec (Nouvelle Alliance)"} · Bible Darby</DrawerDescription>
        </DrawerHeader>
        <div className="space-y-4 overflow-y-auto px-4 pb-[calc(var(--sa-bottom)+1rem)]">
          {entree === null && <p className="flex items-center gap-2 text-sm text-foreground/60"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>}
          {entree === false && <p className="text-sm text-foreground/60">Ce numéro n'est pas dans le dictionnaire de Strong.</p>}
          {entree && (
            <div className="rounded-2xl border border-border p-4">
              <p className="text-3xl font-bold leading-tight" dir={hebreu ? "rtl" : "ltr"} lang={hebreu ? "he" : "grc"}>{entree.l}</p>
              <p className="mt-1 text-sm text-foreground/70">{entree.t}{entree.p ? ` · se prononce « ${entree.p} »` : ""}</p>
              {entree.d && <p className="mt-3 text-sm"><span className="font-bold">Définition : </span>{entree.d}</p>}
              {entree.e && <p className="mt-2 text-sm text-foreground/75"><span className="font-bold">Employé dans la Darby : </span>{entree.e}</p>}
              {entree.o && <p className="mt-2 text-xs text-foreground/60">Origine : {entree.o}</p>}
            </div>
          )}
          <div>
            <p className="mb-2 text-sm font-bold">{liste ? `Dans la Bible Darby : ${liste.length}${liste.length >= 400 ? "+" : ""} verset${liste.length > 1 ? "s" : ""}` : "Versets…"}</p>
            <ul className="space-y-1.5">
              {(liste || []).slice(0, 200).map((o) => (
                <li key={`${o.bookId}-${o.chapter}-${o.verse}`}>
                  <button type="button" onClick={() => onAller(o)} className="w-full rounded-xl border border-border px-3 py-2 text-left text-sm hover:bg-muted">
                    <span className="font-chiffres font-bold text-primary">{nomLivre(o.bookId)} {o.chapter}:{o.verse}</span>{" "}
                    {decouperStrong(o.texte).map((m, i) => (m.strong === strong ? <mark key={i} className="rounded bg-[#f5b93a]/40 px-0.5 text-inherit">{m.texte}</mark> : <span key={i}>{m.texte}</span>))}
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-[0.7rem] text-foreground/50">Dictionnaire de Strong (1890, domaine public), données Open Scriptures (CC BY-SA), traduit en français.</p>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
