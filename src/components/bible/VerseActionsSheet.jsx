import React, { useState, useEffect } from "react";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";
import { Copy, Trash2, StickyNote } from "lucide-react";
import CercleChromatique from "@/components/bible/CercleChromatique";
import { useToast } from "@/components/ui/use-toast";
import { HIGHLIGHT_COLORS, couleurSurlignage, estCouleurLibre, highlightHex } from "@/lib/bibleConstants";

// 1.4.15 : dernières couleurs libres choisies (cercle chromatique), gardées sur le téléphone.
const CLE_RECENTES = "chay_surlignage_recentes";
const lireRecentes = () => { try { const l = JSON.parse(localStorage.getItem(CLE_RECENTES) || "[]"); return Array.isArray(l) ? l.filter(estCouleurLibre).slice(0, 6) : []; } catch { return []; } };
import { useTheme } from "@/hooks/useTheme";

export default function VerseActionsSheet({
  open,
  onOpenChange,
  verses,
  annotations,
  onHighlight,
  onNote,
  onRemove,
}) {
  const { toast } = useToast();
  const { resolved } = useTheme();
  const isDark = resolved === "dark";
  const [note, setNote] = useState("");
  const [cercle, setCercle] = useState(false);
  const [recentes, setRecentes] = useState(lireRecentes);
  const choisirLibre = (hex) => {
    const l = [hex, ...recentes.filter((x) => x !== hex)].slice(0, 6);
    setRecentes(l);
    try { localStorage.setItem(CLE_RECENTES, JSON.stringify(l)); } catch { /* rien */ }
    setCercle(false);
    onHighlight(hex);
  };
  const count = verses.length;
  const colors = verses.map((v) => annotations[v.number]?.highlight_color);
  const commonColor =
    count && colors.every((c) => c === colors[0]) ? colors[0] : null;

  useEffect(() => {
    setNote(count === 1 ? annotations[verses[0]?.number]?.note || "" : "");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- volontaire : relancé seulement sur ces valeurs
  }, [open, count]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        verses.map((v) => `${v.number}. ${v.text}`).join("\n")
      );
      toast({ title: `${count} verset(s) copié(s)` });
    } catch {
      toast({ title: "Copie impossible" });
    }
  };

  const title =
    count > 1 ? `${count} versets sélectionnés` : `Verset ${verses[0]?.number}`;
  const desc = verses.map((v) => `${v.number} ${v.text}`).join("  ");

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[85dvh]">
        <DrawerHeader className="shrink-0">
          <DrawerTitle className="flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-primary" /> {title}
          </DrawerTitle>
          <DrawerDescription className="leading-relaxed text-foreground/70 max-h-32 overflow-y-auto">
            {desc}
          </DrawerDescription>
        </DrawerHeader>

        <div className="flex-1 overflow-y-auto px-4 space-y-5">
          <div>
            <div className="text-sm font-bold mb-2">Surligner</div>
            <div className="flex flex-wrap gap-3">
              {[...HIGHLIGHT_COLORS, ...recentes.map(couleurSurlignage)].map((c) => (
                <button
                  key={c.id}
                  onClick={() => onHighlight(c.id)}
                  style={{ backgroundColor: highlightHex(c, isDark) }}
                  className={`h-10 w-10 rounded-full transition ${
                    commonColor === c.id
                      ? "ring-2 ring-foreground ring-offset-2 ring-offset-background scale-110"
                      : "hover:scale-110"
                  }`}
                  aria-label={c.libre ? `Couleur ${c.id}` : c.id}
                />
              ))}
              <button
                type="button"
                onClick={() => setCercle((v) => !v)}
                aria-label="Choisir une autre couleur (cercle chromatique)"
                aria-expanded={cercle}
                className={`h-10 w-10 rounded-full transition hover:scale-110 ${cercle ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""}`}
                style={{ background: "conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
              />
            </div>
            {cercle && <div className="mt-4"><CercleChromatique onChoisir={choisirLibre} /></div>}
            {commonColor && (
              <button
                onClick={onRemove}
                className="mt-3 text-sm font-semibold text-foreground/60 hover:text-destructive inline-flex items-center gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" /> Retirer le surlignage
              </button>
            )}
          </div>

          <div>
            <div className="text-sm font-bold mb-2 flex items-center gap-1.5">
              <StickyNote className="h-4 w-4" />{" "}
              {count > 1 ? "Note pour tous les versets" : "Note personnelle"}
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="Votre note…"
              className="w-full rounded-xl border border-border bg-card p-3 text-sm outline-none focus:border-primary resize-none"
            />
          </div>
        </div>

        <div className="shrink-0 border-t border-border bg-background p-4 pb-[calc(var(--sa-bottom)+1rem)] flex flex-col gap-2">
          <button
            onClick={() => onNote(note)}
            className="w-full rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-bold"
          >
            Enregistrer
          </button>
          <button
            onClick={copy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-border py-2.5 text-sm font-bold hover:bg-muted transition"
          >
            <Copy className="h-4 w-4" /> Copier{" "}
            {count > 1 ? `les ${count} versets` : "le verset"}
          </button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}