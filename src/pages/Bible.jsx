import React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BookMarked, BookOpen, Headphones, Search, Sparkles, StickyNote } from "lucide-react";
import BibleReader from "@/components/bible/BibleReader";
import BibleDictionary from "@/components/bible/BibleDictionary";
import BibleConcordance from "@/components/bible/BibleConcordance";
import BibleNotes from "@/components/bible/BibleNotes";
import SagesseAudio from "@/components/bible/SagesseAudio";
import AssistantBiblique from "@/components/bible/AssistantBiblique";
import { hasNavigationOrigin } from "@/lib/backNavigation";
import { VERSIONS } from "@/lib/bibleConstants";
import useDictionarySubtitle from "@/hooks/useDictionarySubtitle";

// Les trois blocs sont décrits dans l'URL (?view=reader|dictionary|concordance)
// et non dans un useState : chaque bloc pousse donc une entrée d'historique et
// le bouton retour du téléphone revient au menu Bible, au lieu de sauter
// directement à l'accueil.
const VIEWS = ["reader", "dictionary", "concordance", "notes", "sagesse", "assistant"];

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
        {/* Ordre (1.3.8) : Lire la Bible, Sagesse en audio, Dictionnaire, Concordance, Mes notes. */}
        <button
          onClick={() => openView("reader")}
          className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm transition hover:shadow-md"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl brand-gradient text-white shadow-sm transition group-hover:scale-105">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="text-left">
            <h2 className="text-sm font-bold text-foreground">Lire la Bible</h2>
            <p className="text-[0.75rem] text-muted-foreground">Français & Malagasy</p>
          </div>
        </button>

        <button
          onClick={() => openView("sagesse")}
          className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm transition hover:shadow-md"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl brand-gradient text-white shadow-sm transition group-hover:scale-105">
            <Headphones className="h-5 w-5" />
          </div>
          <div className="text-left">
            <h2 className="text-sm font-bold text-foreground">Sagesse en audio</h2>
            <p className="text-[0.75rem] text-muted-foreground">Proverbes, Ecclésiaste & Hébreux à écouter</p>
          </div>
        </button>

        <button
          onClick={() => openView("dictionary")}
          className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm transition hover:shadow-md"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground shadow-sm transition group-hover:scale-105">
            <BookMarked className="h-5 w-5" />
          </div>
          <div className="text-left">
            <h2 className="text-sm font-bold text-foreground">Dictionnaire</h2>
            <p className="text-[0.75rem] text-muted-foreground">{dictionarySubtitle}</p>
          </div>
        </button>

        <button
          onClick={() => openView("concordance")}
          className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm transition hover:shadow-md"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl brand-gradient text-white shadow-sm transition group-hover:scale-105">
            <Search className="h-5 w-5" />
          </div>
          <div className="text-left">
            <h2 className="text-sm font-bold text-foreground">Concordance</h2>
            <p className="text-[0.75rem] text-muted-foreground">Tous les mots de la Bible</p>
          </div>
        </button>

        <button
          onClick={() => openView("notes")}
          className="group flex items-center gap-3 rounded-2xl border border-border bg-card p-3 shadow-sm transition hover:shadow-md"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground shadow-sm transition group-hover:scale-105">
            <StickyNote className="h-5 w-5" />
          </div>
          <div className="text-left">
            <h2 className="text-sm font-bold text-foreground">Mes notes</h2>
            <p className="text-[0.75rem] text-muted-foreground">Surlignages, notes & favoris</p>
          </div>
        </button>

        {/* 1.4.11 : assistant biblique hors connexion, en dernier (sous Mes notes). */}
        <button
          onClick={() => openView("assistant")}
          className="group flex items-center gap-3 rounded-2xl border border-[#d6aa5a]/50 bg-card p-3 shadow-sm transition hover:shadow-md"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#e9c37a] to-[#c8923a] text-[#2a1a05] shadow-sm transition group-hover:scale-105">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="text-left">
            <h2 className="text-sm font-bold text-foreground">Assistant biblique</h2>
            <p className="text-[0.75rem] text-muted-foreground">Posez vos questions · hors connexion</p>
          </div>
        </button>
      </div>
    </main>
  );
}