import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BookMarked, BookOpen, Headphones, Lightbulb, Map as MapIcon, Search, Sparkles, StickyNote } from "lucide-react";
import BibleReader from "@/components/bible/BibleReader";
import BibleDictionary from "@/components/bible/BibleDictionary";
import BibleConcordance from "@/components/bible/BibleConcordance";
import BibleNotes from "@/components/bible/BibleNotes";
import SagesseAudio from "@/components/bible/SagesseAudio";
import AssistantBiblique from "@/components/bible/AssistantBiblique";
import ConseilsLecture from "@/components/bible/ConseilsLecture";
import CartesBibliques from "@/components/bible/CartesBibliques";
import { hasNavigationOrigin } from "@/lib/backNavigation";
import { VERSIONS } from "@/lib/bibleConstants";
import useDictionarySubtitle from "@/hooks/useDictionarySubtitle";

// Les trois blocs sont décrits dans l'URL (?view=reader|dictionary|concordance)
// et non dans un useState : chaque bloc pousse donc une entrée d'historique et
// le bouton retour du téléphone revient au menu Bible, au lieu de sauter
// directement à l'accueil.
const VIEWS = ["reader", "dictionary", "concordance", "notes", "sagesse", "assistant", "conseils", "cartes"];

// 1.4.16 : une couleur par module (fond teinté + icône de la même couleur), dans l'ordre de la page.
const MODULES = [
  { view: "conseils", titre: "Conseils de lecture", sous: "Bien lire et méditer la Parole", Icon: Lightbulb, teinte: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400", bord: "border-emerald-500/30" },
  { view: "reader", titre: "Lire la Bible", sous: "Français, malgache et anglais", Icon: BookOpen, teinte: "brand-gradient text-white" },
  { view: "sagesse", titre: "Sagesse en audio", sous: "Proverbes, Ecclésiaste & Hébreux à écouter", Icon: Headphones, teinte: "bg-teal-500/15 text-teal-600 dark:text-teal-300" },
  { view: "dictionary", titre: "Dictionnaire", sous: null, Icon: BookMarked, teinte: "bg-amber-500/15 text-amber-600 dark:text-amber-300" },
  { view: "concordance", titre: "Concordance", sous: "Tous les mots de la Bible", Icon: Search, teinte: "bg-sky-500/15 text-sky-600 dark:text-sky-300" },
  { view: "notes", titre: "Mes notes", sous: "Surlignages, notes & favoris", Icon: StickyNote, teinte: "bg-orange-500/15 text-orange-600 dark:text-orange-300" },
  { view: "cartes", titre: "Cartes bibliques", sous: "Prochainement disponible", Icon: MapIcon, teinte: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300", bientot: true },
  { view: "assistant", titre: "Assistant biblique", sous: "Posez vos questions · hors connexion", Icon: Sparkles, teinte: "bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05]", bord: "border-[#d6aa5a]/50" },
];

export default function Bible() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const dictionarySubtitle = useDictionarySubtitle();

  const viewParam = searchParams.get("view");
  const view = VIEWS.includes(viewParam)
    ? viewParam
    : // Arrivée directe sur un verset (lien ?ref=…) sans ?view= : lecteur.
      searchParams.get("ref")
      ? "reader"
      : "home";

  // Only pop when this view was opened from inside the app; direct links return
  // to the Bible module menu instead of leaving the app.
  const goBack = () => {
    const openedInApp =
      hasNavigationOrigin(window.history.state, "chayBibleView") ||
      hasNavigationOrigin(window.history.state, "chayBibleVerse");
    if (viewParam && openedInApp) {
      navigate(-1);
    }
    else setSearchParams({}, { replace: true });
  };

  const openView = (v) => {
    if (view === v) return;
    navigate(`/bible?view=${v}`, {
      replace: false,
      state: { chayBibleView: true },
    });
  };

  // Ouvre un verset trouvé par la concordance dans le lecteur, dans la bonne
  // langue (le lecteur lit ?translation=, ?ref= et ?verse=).
  const openVerse = (lang, { bookId, chapter, verse }) => {
    setSearchParams(
      {
        view: "reader",
        translation: VERSIONS[lang][0].id,
        ref: `${bookId} ${chapter}`,
        verse: String(verse),
      },
      { state: { chayBibleVerse: true } }
    );
  };

  // 1.4.13 : « Demander à l'assistant » depuis le lecteur : l'assistant explique le passage choisi.
  const demanderAssistant = (code) => navigate(`/bible?view=assistant&expliquer=${encodeURIComponent(code)}`, { state: { chayBibleView: true } });
  if (view === "reader") return <BibleReader onBack={goBack} onDemanderAssistant={demanderAssistant} />;
  if (view === "dictionary") return <BibleDictionary onBack={goBack} />;
  if (view === "concordance") return <BibleConcordance onBack={goBack} onOpenVerse={openVerse} />;
  if (view === "notes") return <BibleNotes onBack={goBack} />;
  if (view === "sagesse") return <SagesseAudio onBack={goBack} />;
  if (view === "conseils") return <ConseilsLecture onBack={goBack} />;
  if (view === "cartes") return <CartesBibliques onBack={goBack} />;
  if (view === "assistant") {
    return (
      <AssistantBiblique
        onBack={goBack}
        onOpenVerse={openVerse}
        expliquer={searchParams.get("expliquer") || ""}
      />
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-4 md:px-8 md:py-10">
      <header className="mb-5 flex items-center gap-2.5">
        <div className="rounded-xl bg-primary/10 p-2">
          <BookOpen className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-foreground">La Bible</h1>
          <p className="text-xs text-muted-foreground">Choisissez un module pour commencer</p>
        </div>
      </header>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map(({ view: v, titre, sous, Icon, teinte, bord, bientot }) => (
          <button
            key={v}
            onClick={() => openView(v)}
            className={`group flex items-center gap-3 rounded-2xl border bg-card p-3 shadow-sm transition hover:shadow-md ${bord || "border-border"}`}
          >
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm transition group-hover:scale-105 ${teinte}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <h2 className="text-sm font-bold text-foreground">{titre}</h2>
              <p className="text-[0.75rem] text-muted-foreground">{sous ?? dictionarySubtitle}</p>
            </div>
            {bientot && <span className="shrink-0 rounded-full border border-indigo-500/40 px-2 py-0.5 text-[0.7rem] font-bold text-indigo-700 dark:text-indigo-300">Bientôt</span>}
          </button>
        ))}
      </div>
    </main>
  );
}