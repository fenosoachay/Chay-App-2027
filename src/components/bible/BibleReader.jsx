import React, { useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
  StickyNote,
  Undo2,
} from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useAccesVersions, VERSION_TOUJOURS } from "@/lib/bibleAcces";
import { VERSIONS, couleurSurlignage, fichierVersion, highlightHex, sigleVersion } from "@/lib/bibleConstants";
import { useTheme } from "@/hooks/useTheme";
import BarreVersets from "@/components/bible/BarreVersets";
import VerseActionsSheet from "@/components/bible/VerseActionsSheet";
import ReferencesSheet from "@/components/bible/ReferencesSheet";
import ReaderSearchBox from "@/components/bible/ReaderSearchBox";
import ChoixVersion from "@/components/bible/ChoixVersion";
import ComparateurVersets from "@/components/bible/ComparateurVersets";
import FicheStrong from "@/components/bible/FicheStrong";
import { chapitreStrong, decouperStrong } from "@/lib/strong";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";
import { enqueue, queueSize } from "@/lib/offlineQueue";
import useReadingProgress from "@/hooks/useReadingProgress";
import { derniereLecture } from "@/lib/readingProgress";
import ResumeReadingButton from "@/components/bible/ResumeReadingButton";
import { readLocalAnnotations, saveLocalAnnotation, clearLocalAnnotations } from "@/lib/localAnnotations";
import { getLocalBooks, getLocalChapterVerses } from "@/lib/localBible";
import { parseReference } from "@/lib/bibleBookRefs";

// Les textes (FR et MG) viennent exclusivement des fichiers locaux
// public/data/bibles : aucune API distante, lecture possible hors ligne.
const ALL_VERSIONS = Object.values(VERSIONS).flat();
const langOfVersion = (versionId) => ALL_VERSIONS.find((v) => v.id === versionId)?.lang || "fr";
const bookPickerLabel = (book) => ({
  ...book,
  displayName: book.id === "1TH" ? "1 Thess." : book.id === "2TH" ? "2 Thess." : book.name,
});
const normalizeBookSearch = (value) =>
  value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase();

export default function BibleReader({ onBack, onDemanderAssistant }) {
  const { toast } = useToast();
  const { resolved: themeResolved } = useTheme();
  const isDarkMode = themeResolved === "dark";
  const { user, isLocalMode } = useAuth();
  const didInitRef = useRef(false);
  // Ouverture : ?ref=… (verset du jour, concordance…) ; sinon la dernière lecture (1.3.41 : avant, toujours Jean 1,
  // et ce Jean 1 écrasait aussitôt la dernière lecture enregistrée).
  const [ouverture] = useState(() => {
    const q = new URLSearchParams(window.location.search);
    const parLien = Boolean(q.get("ref"));
    return { parLien, derniere: parLien ? null : derniereLecture(isLocalMode ? null : user), translation: q.get("translation") };
  });
  // Langue et version initiales : ?translation=… (lien depuis la concordance), sinon celle de la dernière lecture.
  const initialVersion = (() => {
    const t = ouverture.translation || ouverture.derniere?.versionId;
    return ALL_VERSIONS.some((v) => v.id === t) ? t : "fra_lsg";
  })();
  const [lang, setLang] = useState(langOfVersion(initialVersion));
  const [selectedVersion, setSelectedVersion] = useState(initialVersion);
  // 1.4.15 : plusieurs versions (domaine public) : fichier lu, 2e version sous chaque verset, comparateur.
  const fichier = fichierVersion(selectedVersion);
  const [choixVersionOuvert, setChoixVersionOuvert] = useState(false);
  const [comparerOuvert, setComparerOuvert] = useState(false);
  const [seconde, setSecondeEtat] = useState(() => { try { return localStorage.getItem("chay_bible_seconde") || null; } catch { return null; } });
  const setSeconde = (id) => { setSecondeEtat(id); try { if (id) localStorage.setItem("chay_bible_seconde", id); else localStorage.removeItem("chay_bible_seconde"); } catch { /* rien */ } };
  const [versetsSeconde, setVersetsSeconde] = useState({});
  // 1.4.15 : numéros Strong (Bible Darby) : mots touchables → mot hébreu ou grec.
  const [strongActif, setStrongActifEtat] = useState(() => { try { return localStorage.getItem("chay_bible_strong") === "1"; } catch { return false; } });
  const setStrongActif = (v) => { setStrongActifEtat(v); try { localStorage.setItem("chay_bible_strong", v ? "1" : "0"); } catch { /* rien */ } };
  const [versetsStrong, setVersetsStrong] = useState({});
  const [ficheStrong, setFicheStrong] = useState(null); // { strong, mot }
  const avecStrong = fichier === "fr_darby" && strongActif;
  const [books, setBooks] = useState([]);
  const [selectedBookId, setSelectedBookId] = useState(() =>
    ouverture.derniere?.versionId === initialVersion ? ouverture.derniere.book : "JHN");
  const [selectedChapter, setSelectedChapter] = useState(() =>
    ouverture.derniere?.versionId === initialVersion ? Number(ouverture.derniere.chapter) || 1 : 1);
  const [verses, setVerses] = useState([]);
  const [pendingRef, setPendingRef] = useState(() =>
    new URLSearchParams(window.location.search).get("ref")
  );
  // 1.4.37 : surlignage seulement pour un verset demandé (lien ?verse=, recherche, notification). Retour au dernier
  // verset lu (ouverture, « Reprendre la lecture ») : on y va, sans surligner.
  const sansSurlignageRef = useRef(false);
  const [pendingVerse, setPendingVerse] = useState(() => {
    const v = new URLSearchParams(window.location.search).get("verse");
    if (v) return Number(v);
    const d = ouverture.derniere;
    const dernier = d?.versionId === initialVersion && Number(d.verse) > 1 ? Number(d.verse) : null;
    if (dernier) sansSurlignageRef.current = true;
    return dernier;
  });
  const [highlightVerse, setHighlightVerse] = useState(null);

  // Sheet (modal) du sélecteur de livres : grille de cases, comme les chapitres.
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const [bookSearch, setBookSearch] = useState("");

  const [booksStatus, setBooksStatus] = useState("loading");
  const [chapterStatus, setChapterStatus] = useState("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const [annotations, setAnnotations] = useState({});
  const [selected, setSelected] = useState([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  // Références croisées (1.3.26) : fenêtre ouverte, et passage d'où l'on vient (bouton « Revenir à … »).
  const [refsOuvert, setRefsOuvert] = useState(false);
  const [retourRef, setRetourRef] = useState(null);
  // Saut vers un passage : le verset n'est visé qu'une fois SON chapitre chargé (sinon il viserait l'ancien).
  const [saut, setSaut] = useState(null);
  const [charge, setCharge] = useState(""); // « livre:chapitre » dont les versets sont affichés
  useEffect(() => {
    if (!saut || chapterStatus !== "ready" || charge !== `${saut.bookId}:${saut.chapter}`) return;
    setPendingVerse(saut.verse);
    setSaut(null);
  }, [saut, chapterStatus, charge]);
  // Sheet (modal) du sélecteur de chapitres : même pattern que le sélecteur de livre.
  const [chapterPickerOpen, setChapterPickerOpen] = useState(false);
  // 1.4.9 : sélecteur de versets (à côté du chapitre) ; le verset choisi revient à 1 à chaque changement de chapitre.
  const [versePickerOpen, setVersePickerOpen] = useState(false);
  const [versetChoisi, setVersetChoisi] = useState(null);
  useEffect(() => { setVersetChoisi(null); }, [selectedBookId, selectedChapter]);

  // Catalogue des 66 livres de la langue choisie, lu depuis le fichier local.
  // Les ids de livres sont identiques en FR et MG (GEN, EXO… REV) : le livre
  // et le chapitre en cours sont donc conservés lors d'un changement de langue.
  useEffect(() => {
    let alive = true;
    const resolveInitial = (loaded) => {
      let nextBookId = loaded.find((b) => b.id === selectedBookId)?.id || loaded.find((b) => b.id === "JHN")?.id || loaded[0].id;
      // Premier chargement : chapitre de la dernière lecture (ou 1) ; ensuite (changement de langue) on le garde.
      let nextChapter = selectedChapter;
      if (pendingRef) {
        const parsed = parseReference(pendingRef, loaded);
        if (parsed) {
          nextBookId = parsed.bookId;
          nextChapter = parsed.chapter;
          if (parsed.verse) setPendingVerse(parsed.verse);
        }
        setPendingRef(null);
      }
      const maxChapter = loaded.find((b) => b.id === nextBookId)?.numberOfChapters || 1;
      didInitRef.current = true;
      return { nextBookId, nextChapter: Math.min(Math.max(nextChapter, 1), maxChapter) };
    };

    async function loadBooks() {
      setBooksStatus("loading");
      setErrorMessage("");
      try {
        const loaded = await getLocalBooks(fichier);
        if (!alive) return;
        const { nextBookId, nextChapter } = resolveInitial(loaded);
        setBooks(loaded);
        setSelectedBookId(nextBookId);
        setSelectedChapter(nextChapter);
        setBooksStatus("ready");
      } catch (e) {
        if (!alive) return;
        setBooksStatus("error");
        setErrorMessage(e.message || "Lecture du fichier biblique impossible.");
      }
    }
    loadBooks();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fichier]);

  const selectedBook = useMemo(() => books.find((b) => b.id === selectedBookId) || null, [books, selectedBookId]);

  // Livres du catalogue, avec leur rang canonique (order 1..39 = Ancienne
  // Alliance, 40..66 = Nouvelle Alliance).
  const livresAvecAlliance = useMemo(
    () => books.map((b) => ({ ...b, alliance: b.order <= 39 ? "OT" : "NT" })),
    [books]
  );
  const otBooks = useMemo(() => livresAvecAlliance.filter((b) => b.alliance === "OT"), [livresAvecAlliance]);
  const ntBooks = useMemo(() => livresAvecAlliance.filter((b) => b.alliance === "NT"), [livresAvecAlliance]);
  const filteredBookLists = useMemo(() => {
    const query = normalizeBookSearch(bookSearch.trim());
    const filterBooks = (list) => list
      .map(bookPickerLabel)
      .filter((book) =>
        !query ||
        normalizeBookSearch(book.name).includes(query) ||
        normalizeBookSearch(book.displayName).includes(query)
      );
    return [
      { label: "Ancienne Alliance", list: filterBooks(otBooks) },
      { label: "Nouvelle Alliance", list: filterBooks(ntBooks) },
    ];
  }, [bookSearch, ntBooks, otBooks]);
  const chapterNumbers = useMemo(() => {
    const count = selectedBook?.numberOfChapters || 1;
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [selectedBook]);

  useEffect(() => {
    if (booksStatus !== "ready" || !selectedBookId || !selectedChapter) return;
    // Livre présent dans le catalogue mais sans aucun texte dans le fichier
    // source : on le signale au lieu de tenter une lecture.
    if (selectedBook && selectedBook.numberOfChapters === 0) {
      setVerses([]);
      setChapterStatus("missing");
      return;
    }
    let alive = true;
    async function loadChapter() {
      setChapterStatus("loading");
      setVerses([]);
      setErrorMessage("");
      try {
        // Texte lu depuis le fichier biblique local (aucune requête API).
        const loaded = await getLocalChapterVerses(fichier, selectedBookId, selectedChapter);
        if (!alive) return;
        if (loaded.length === 0) throw new Error("Aucun verset trouvé pour ce chapitre.");
        setVerses(loaded);
        setCharge(`${selectedBookId}:${selectedChapter}`);
        setChapterStatus("ready");
      } catch (e) {
        if (!alive) return;
        setChapterStatus("error");
        setErrorMessage(e.message || "Lecture du texte biblique impossible.");
      }
    }
    loadChapter();
    loadAnnotations();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booksStatus, fichier, selectedVersion, selectedBookId, selectedChapter, selectedBook]);

  useEffect(() => {
    if (!avecStrong || !selectedBookId || !selectedChapter) { setVersetsStrong({}); return undefined; }
    let vivant = true;
    chapitreStrong(selectedBookId, selectedChapter).then((m) => vivant && setVersetsStrong(m)).catch(() => vivant && setVersetsStrong({}));
    return () => { vivant = false; };
  }, [avecStrong, selectedBookId, selectedChapter]);

  // 2e version : mêmes livre et chapitre, affichée sous chaque verset.
  useEffect(() => {
    const autre = seconde && seconde !== selectedVersion ? seconde : null;
    if (!autre || !selectedBookId || !selectedChapter) { setVersetsSeconde({}); return undefined; }
    let vivant = true;
    getLocalChapterVerses(fichierVersion(autre), selectedBookId, selectedChapter)
      .then((l) => { if (vivant) setVersetsSeconde(Object.fromEntries(l.map((v) => [v.number, v.text]))); })
      .catch(() => { if (vivant) setVersetsSeconde({}); });
    return () => { vivant = false; };
  }, [seconde, selectedVersion, selectedBookId, selectedChapter]);

  const savedProgress = useReadingProgress({
    versionId: selectedVersion, bookId: selectedBookId, chapter: selectedChapter,
    ready: chapterStatus === "ready", user, isLocalMode, memoriserOuverture: !ouverture.parLien,
  });
  const resumeBook = savedProgress && books.find((b) => b.id === savedProgress.book);
  const isAlreadyThere = savedProgress && savedProgress.book === selectedBookId && savedProgress.chapter === selectedChapter;
  const resumeReading = () => {
    setSelectedBookId(savedProgress.book);
    setSelectedChapter(savedProgress.chapter);
    sansSurlignageRef.current = savedProgress.verse > 1;
    setPendingVerse(savedProgress.verse > 1 ? savedProgress.verse : null);
  };

  // Surligne temporairement le verset ciblé après navigation depuis la recherche.
  useEffect(() => {
    if (chapterStatus !== "ready" || pendingVerse == null) return;
    const v = pendingVerse;
    setPendingVerse(null);
    const el = document.getElementById(`verse-${v}`);
    if (sansSurlignageRef.current) {
      sansSurlignageRef.current = false;
      if (el) el.scrollIntoView({ block: "center" });
      return undefined;
    }
    setHighlightVerse(v);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = setTimeout(() => setHighlightVerse(null), 3500);
    return () => clearTimeout(t);
  }, [chapterStatus, pendingVerse]);

  const loadAnnotations = async () => {
    if (isLocalMode || !user?.id) { setAnnotations({}); return; }
    if (!selectedVersion || !selectedBookId || !selectedChapter) return;
    const local = readLocalAnnotations(selectedVersion, selectedBookId, selectedChapter);
    if (!navigator.onLine) { setAnnotations(local); return; }
    const anns = await base44.entities.BibleAnnotation.filter(
      { translation_id: selectedVersion, book_id: selectedBookId, chapter: selectedChapter },
      "-verse", 200
    ).catch(() => []);
    const map = {};
    (Array.isArray(anns) ? anns : []).forEach((a) => { map[a.verse] = a; });
    // Tant que des actions attendent l'envoi, on garde la copie locale par-dessus.
    if (queueSize() > 0) Object.keys(local).forEach((v) => { map[v] = { ...(map[v] || {}), ...local[v] }; });
    else clearLocalAnnotations(selectedVersion, selectedBookId, selectedChapter);
    setAnnotations(map);
  };

  const toggleVerse = (n) => setSelected((prev) => prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n]);
  const selectedVerses = selected.map((n) => verses.find((v) => v.number === n)).filter(Boolean).sort((a, b) => a.number - b.number);

  const copySelected = async () => {
    if (selectedVerses.length === 0) return;
    try {
      await navigator.clipboard.writeText(selectedVerses.map((v) => `${v.number}. ${v.text}`).join("\n"));
      toast({ title: `${selectedVerses.length} verset(s) copié(s)` });
    } catch { toast({ title: "Copie impossible" }); }
  };

  const upsertMany = async (data) => {
    if (isLocalMode || !user?.id) { toast({ title: 'Connexion requise' }); return; }
    if (selectedVerses.length === 0) return;
    if (!navigator.onLine) {
      selectedVerses.forEach((v) => {
        saveLocalAnnotation(selectedVersion, selectedBookId, selectedChapter, v.number, data);
        enqueue("annotation", { translation_id: selectedVersion, book_id: selectedBookId, chapter: selectedChapter, verse: v.number, data });
      });
      await loadAnnotations();
      setSelected([]);
      setSheetOpen(false);
      toast({ title: "Enregistré sur l'appareil", description: "Envoi automatique au retour de la connexion." });
      return;
    }
    try {
      await Promise.all(selectedVerses.map(async (v) => {
        const existing = annotations[v.number];
        if (existing) await base44.entities.BibleAnnotation.update(existing.id, data);
        else await base44.entities.BibleAnnotation.create({
          translation_id: selectedVersion, book_id: selectedBookId, chapter: selectedChapter, verse: v.number,
          highlight_color: null, note: null, ...data,
        });
      }));
      await loadAnnotations();
      setSelected([]);
      setSheetOpen(false);
    } catch (e) { toast({ title: "Erreur", description: e.message, variant: "destructive" }); }
  };
  const onHighlight = (colorId) => upsertMany({ highlight_color: colorId });
  const onNote = async (text) => {
    await upsertMany({ note: text.trim() || null });
    toast({ title: "Note enregistrée" });
  };
  const onRemove = async () => upsertMany({ highlight_color: null });

  useEffect(() => { setSelected([]); setSheetOpen(false); }, [selectedVersion, selectedBookId, selectedChapter]);

  // 1.4.16 : version (ou 2e version) plus permise à ce niveau de compte : retour à la Louis Segond / une seule version.
  const { acces: accesVersions, enLigne, visible: versionPermise } = useAccesVersions();
  useEffect(() => {
    if (!versionPermise(selectedVersion, "lecture")) choisirVersion(VERSION_TOUJOURS);
    if (seconde && !versionPermise(seconde, "lecture")) setSeconde(null);
  }, [accesVersions, enLigne, user?.id, isLocalMode]); // eslint-disable-line react-hooks/exhaustive-deps

  function choisirVersion(id) {
    setLang(Object.keys(VERSIONS).find((l) => VERSIONS[l].some((v) => v.id === id)) || "fr");
    setSelectedVersion(id);
    if (seconde === id) setSeconde(null);
  }

  function goToPreviousChapter() {
    if (selectedChapter > 1) { setSelectedChapter((v) => v - 1); return; }
    const idx = books.findIndex((b) => b.id === selectedBookId);
    if (idx > 0) { setSelectedBookId(books[idx - 1].id); setSelectedChapter(books[idx - 1].numberOfChapters); }
  }
  function goToNextChapter() {
    const total = selectedBook?.numberOfChapters || 1;
    if (selectedChapter < total) { setSelectedChapter((v) => v + 1); return; }
    const idx = books.findIndex((b) => b.id === selectedBookId);
    if (idx < books.length - 1) { setSelectedBookId(books[idx + 1].id); setSelectedChapter(1); }
  }

  const currentBookIndex = books.findIndex((b) => b.id === selectedBookId);
  const isFirstChapter = currentBookIndex === 0 && selectedChapter === 1;
  const isLastChapter = currentBookIndex === books.length - 1 && selectedChapter === selectedBook?.numberOfChapters;

  // Ouvre un résultat de recherche dans le lecteur, sur le bon chapitre, et
  // surligne temporairement le verset.
  function openSearchResult({ bookId, chapter, verse }) {
    if (!bookId) return;
    setSelectedBookId(bookId);
    setSelectedChapter(chapter);
    setPendingVerse(verse ?? null);
  }

  return (
    <main className="mx-auto max-w-5xl px-3 py-4 md:px-8 md:py-10">
      <div className="mb-4 flex items-center gap-2">
        <button onClick={onBack} className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-primary hover:bg-primary/10">
          <ChevronLeft className="h-5 w-5" /> Retour
        </button>
      </div>

      {/* 1.4.9 : bandeau « La Bible » : la Bible ouverte dans la lumière (photo fournie par l'église, sans croix),
          fondue dans le fond de la page à gauche pour que le titre reste lisible, en clair comme en sombre. */}
      <header className="relative -mx-3 mb-4 h-[150px] overflow-hidden border-y border-primary/25 md:mx-0 md:rounded-3xl md:border">
        {/* Photo sombre en mode sombre ; version éclaircie (lumière sur fond crème) en mode clair. */}
        <img
          src="/assets/bible-banniere.jpg"
          alt=""
          aria-hidden="true"
          decoding="async"
          className="absolute right-0 top-0 hidden h-full w-[62%] object-cover object-right [mask-image:linear-gradient(90deg,transparent,#000_40%)] dark:block md:w-[45%]"
        />
        <img
          src="/assets/bible-banniere-clair.jpg"
          alt=""
          aria-hidden="true"
          decoding="async"
          className="absolute right-0 top-0 h-full w-[62%] object-cover object-right [mask-image:linear-gradient(90deg,transparent,#000_40%)] dark:hidden md:w-[45%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: "linear-gradient(90deg, hsl(var(--background)) 38%, hsl(var(--background) / 0.7) 52%, hsl(var(--background) / 0) 72%)" }}
        />
        <div className="relative flex h-full items-center gap-3.5 px-4 md:px-6">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle,rgba(255,190,90,0.35),transparent_70%)]">
            <BookOpen className="h-8 w-8 text-primary" strokeWidth={1.7} />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-[2rem] font-black leading-none text-foreground">La Bible</h1>
            <p className="mt-1.5 text-sm text-foreground/75">
              {VERSIONS[lang]?.find((v) => v.id === selectedVersion)?.label}
            </p>
          </div>
        </div>
      </header>

      {/* Sur téléphone : bord à bord (pas de fond marron à gauche ni à droite). */}
      <section className="-mx-3 overflow-hidden border-y border-border bg-card shadow-sm md:mx-0 md:rounded-3xl md:border">
        <div className="border-b border-border bg-muted/50 px-3 py-3 md:px-6">
          {booksStatus === "loading" && (
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" /> Chargement des livres…
            </div>
          )}
          {booksStatus === "error" && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-destructive">{errorMessage}</p>
              <button onClick={() => window.location.reload()} className="inline-flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-sm font-bold text-primary-foreground">
                <RefreshCw className="h-4 w-4" /> Réessayer
              </button>
            </div>
          )}
          {booksStatus === "ready" && (
            <div className="flex flex-nowrap gap-2">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setChoixVersionOuvert(true)}
                aria-label="Choisir la version de la Bible"
                className="inline-flex flex-1 min-w-0 items-center justify-center gap-1 rounded-full border border-border bg-card px-3 py-2 text-xs font-bold transition hover:bg-muted"
              >
                <span className="truncate">{sigleVersion(selectedVersion)}{seconde && seconde !== selectedVersion ? ` + ${sigleVersion(seconde)}` : ""}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              </button>
              {fichier === "fr_darby" && (
                <button type="button" onClick={() => setStrongActif(!strongActif)} aria-pressed={strongActif} title="Numéros Strong : toucher un mot pour voir l'hébreu ou le grec"
                  className={`shrink-0 rounded-full border px-3 py-2 text-xs font-bold transition ${strongActif ? "border-[#f5b93a] bg-[#f5b93a] text-[#1a1206]" : "border-border bg-card hover:bg-muted"}`}>
                  Strong
                </button>
              )}
              {/* Sélecteur de livres : bouton trigger + sheet (modal) contenant
                  une grille de cases, comme le sélecteur de chapitres. */}
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={bookPickerOpen}
                onClick={() => setBookPickerOpen(true)}
                className="inline-flex flex-[2] min-w-0 items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-xs font-bold transition hover:bg-muted"
              >
                <span className="flex-1 truncate text-left">{selectedBook?.name || "Livre"}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-foreground/50" />
              </button>

              <Drawer
                open={bookPickerOpen}
                onOpenChange={(open) => {
                  setBookPickerOpen(open);
                  if (!open) setBookSearch("");
                }}
              >
                <DrawerContent className="max-h-[85vh]">
                  <DrawerHeader className="text-left">
                    <DrawerTitle>Livre</DrawerTitle>
                    <DrawerDescription>
                      Ancienne Alliance ({otBooks.length}) · Nouvelle Alliance ({ntBooks.length})
                    </DrawerDescription>
                  </DrawerHeader>
                  <div className="px-4 pb-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        type="search"
                        value={bookSearch}
                        onChange={(event) => setBookSearch(event.target.value)}
                        placeholder="Rechercher un livre…"
                        aria-label="Rechercher un livre de la Bible"
                        className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                  <div className="overflow-y-auto overscroll-contain px-4 pb-6 max-h-[60vh]">
                    {filteredBookLists.map(({ label, list }) => list.length > 0 && (
                      <div key={label} className="mb-4 last:mb-0">
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-primary">
                          {label}
                        </h3>
                        <div
                          role="listbox"
                          aria-label={`Choisir un livre — ${label}`}
                          className="grid grid-cols-3 gap-2 sm:grid-cols-4"
                        >
                          {list.map((b) => {
                            const isActive = b.id === selectedBookId;
                            return (
                              <button
                                key={b.id}
                                type="button"
                                role="option"
                                aria-selected={isActive}
                                onClick={() => {
                                  setSelectedBookId(b.id);
                                  setSelectedChapter(1);
                                  setBookPickerOpen(false);
                                }}
                                className={`flex h-12 items-center justify-center rounded-sm px-1 text-center text-sm font-bold leading-tight transition ${
                                  isActive
                                    ? "bg-primary text-primary-foreground shadow-sm"
                                    : "border border-border bg-card text-foreground/80 hover:bg-primary/10 hover:text-primary"
                                }`}
                              >
                                {b.displayName}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    {filteredBookLists.every(({ list }) => list.length === 0) && (
                      <p className="py-6 text-center text-sm text-muted-foreground">
                        Aucun livre ne correspond à cette recherche.
                      </p>
                    )}
                  </div>
                </DrawerContent>
              </Drawer>
            </div>
          )}
        </div>

        {/* Sélecteur de chapitres : bouton trigger + sheet (modal) identique au
            sélecteur de livre, contenant une grille de carrés scrollables.
            1.4.9 : à côté, le bouton « Verset » mène directement au verset voulu (plus besoin de défiler). */}
        {booksStatus === "ready" && (
          <div className="border-b border-border px-3 py-3 md:px-6">
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { cle: "chapitre", titre: "Chapitre", valeur: selectedChapter, ouvert: chapterPickerOpen, ouvrir: () => setChapterPickerOpen(true) },
                { cle: "verset", titre: "Verset", valeur: versetChoisi ?? 1, ouvert: versePickerOpen, ouvrir: () => setVersePickerOpen(true), inactif: chapterStatus !== "ready" },
              ].map((b) => (
                <button
                  key={b.cle}
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={b.ouvert}
                  aria-label={`${b.titre} ${b.valeur}`}
                  disabled={b.inactif}
                  onClick={b.ouvrir}
                  // 1.4.16 : même pilule, même taille et même police que « Darby » et « Psaumes ».
                  className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-card px-4 py-2.5 text-left text-xs font-bold transition hover:bg-muted disabled:opacity-50"
                >
                  <span className="min-w-0 flex-1 truncate tabular-nums">
                    {b.titre} {b.valeur}
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-foreground/50" />
                </button>
              ))}
            </div>

            <Drawer open={versePickerOpen} onOpenChange={setVersePickerOpen}>
              <DrawerContent className="max-h-[85vh]">
                <DrawerHeader className="text-left">
                  <DrawerTitle>Verset</DrawerTitle>
                  <DrawerDescription>
                    {selectedBook?.name} {selectedChapter} — {verses.length} verset{verses.length > 1 ? "s" : ""}
                  </DrawerDescription>
                </DrawerHeader>
                <div className="overflow-y-auto overscroll-contain px-4 pb-6 max-h-[60vh]">
                  <div role="listbox" aria-label="Choisir un verset" className="grid grid-cols-5 justify-items-center gap-2 sm:grid-cols-6">
                    {verses.map(({ number: n }) => {
                      const isActive = n === versetChoisi;
                      return (
                        <button
                          key={n}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onClick={() => {
                            setVersetChoisi(n);
                            setVersePickerOpen(false);
                            // Le tiroir se referme d'abord, puis on va au verset (il brille un instant).
                            setTimeout(() => setPendingVerse(n), 250);
                          }}
                          className={`font-chiffres flex h-11 w-11 items-center justify-center rounded-sm text-sm font-bold tabular-nums transition ${
                            isActive
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "border border-border bg-card text-foreground/80 hover:bg-primary/10 hover:text-primary"
                          }`}
                        >
                          {n}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </DrawerContent>
            </Drawer>

            <Drawer open={chapterPickerOpen} onOpenChange={setChapterPickerOpen}>
              <DrawerContent className="max-h-[85vh]">
                <DrawerHeader className="text-left">
                  <DrawerTitle>Chapitre</DrawerTitle>
                  <DrawerDescription>
                    {selectedBook?.name} — {chapterNumbers.length} chapitre
                    {chapterNumbers.length > 1 ? "s" : ""}
                  </DrawerDescription>
                </DrawerHeader>
                <div className="overflow-y-auto overscroll-contain px-4 pb-6 max-h-[60vh]">
                  <div
                    role="listbox"
                    aria-label="Choisir un chapitre"
                    className="grid grid-cols-5 justify-items-center gap-2 sm:grid-cols-6"
                  >
                    {chapterNumbers.map((c) => {
                      const isActive = c === selectedChapter;
                      return (
                        <button
                          key={c}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onClick={() => {
                            setSelectedChapter(c);
                            setChapterPickerOpen(false);
                          }}
                          className={`font-chiffres flex h-11 w-11 items-center justify-center rounded-sm text-sm font-bold tabular-nums transition ${
                            isActive
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "border border-border bg-card text-foreground/80 hover:bg-primary/10 hover:text-primary"
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </DrawerContent>
            </Drawer>
          </div>
        )}

        {booksStatus === "ready" && resumeBook && !isAlreadyThere && (
          <ResumeReadingButton
            bookName={resumeBook.name} chapter={savedProgress.chapter} verse={savedProgress.verse}
            onResume={resumeReading}
          />
        )}

        {booksStatus === "ready" && (
          <ReaderSearchBox lang={lang} onSelect={openSearchResult} />
        )}

        {booksStatus === "ready" && (
          <div className="border-b border-border px-5 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-foreground">{selectedBook?.name} {selectedChapter}</h2>
              </div>
              {chapterStatus === "loading" && (
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Chargement</span>
              )}
            </div>
          </div>
        )}

        <div className="min-h-[52vh] px-4 py-5 md:px-10 md:py-9">
          {chapterStatus === "loading" && (
            <div className="flex min-h-[42vh] flex-col items-center justify-center gap-3 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm font-medium">Chargement du chapitre…</p>
            </div>
          )}
          {chapterStatus === "missing" && (
            <div className="flex min-h-[42vh] flex-col items-center justify-center gap-3 text-center">
              <AlertTriangle className="h-9 w-9 text-primary" />
              <div>
                <p className="font-bold text-foreground/80">
                  Le texte de « {selectedBook?.name} » est absent du fichier biblique fourni.
                </p>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">
                  Ce livre sera disponible dès que le fichier biblique sera complété.
                </p>
              </div>
            </div>
          )}
          {chapterStatus === "error" && (
            <div className="flex min-h-[42vh] flex-col items-center justify-center gap-4 text-center">
              <AlertTriangle className="h-9 w-9 text-primary" />
              <div>
                <p className="font-bold text-foreground/80">Impossible de charger ce chapitre.</p>
                <p className="mt-2 max-w-md text-sm text-muted-foreground">{errorMessage}</p>
              </div>
              <button onClick={() => window.location.reload()} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 font-bold text-primary-foreground">
                <RefreshCw className="h-4 w-4" /> Réessayer
              </button>
            </div>
          )}
          {chapterStatus === "ready" && (
            <article className="mx-auto max-w-3xl">
              <div className="texte-lecture selectable space-y-3 text-[1.25rem] leading-[1.6] text-foreground/80">
                {verses.map((verse) => {
                  const ann = annotations[verse.number];
                  const hl = couleurSurlignage(ann?.highlight_color); // 1.4.15 : couleurs libres (cercle chromatique)
                  const isSelected = selected.includes(verse.number);
                  const isHighlighted = highlightVerse === verse.number;
                  return (
                    <p
                      key={verse.number}
                      id={`verse-${verse.number}`}
                      onClick={() => toggleVerse(verse.number)}
                      className={`cursor-pointer rounded px-0.5 transition hover:bg-muted ${isHighlighted ? "bg-primary/25" : ""}`}
                    >
                      <sup className="font-chiffres mr-1.5 text-xs font-bold text-primary">{verse.number}</sup>
                      <span className={`rounded px-0.5 ${isSelected ? "bg-primary/25" : ""}`} style={!isSelected && hl ? { backgroundColor: highlightHex(hl, isDarkMode) } : undefined}>
                        {avecStrong && versetsStrong[verse.number]
                          ? decouperStrong(versetsStrong[verse.number]).map((m, k) => (m.strong
                            ? <span key={k} role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); setFicheStrong({ strong: m.strong, mot: m.texte }); }}
                                className="cursor-pointer underline decoration-[#EF9F27] decoration-dotted underline-offset-4">{m.texte}</span>
                            : <React.Fragment key={k}>{m.texte}</React.Fragment>))
                          : verse.text}
                      </span>
                      {ann?.note && <StickyNote className="inline h-3.5 w-3.5 text-primary ml-1 align-middle" />}
                      {versetsSeconde[verse.number] && (
                        <span className="mt-1 mb-1.5 block border-l-2 border-[#EF9F27] pl-2.5 text-[1.05rem] leading-snug text-foreground/60">
                          {versetsSeconde[verse.number]}
                        </span>
                      )}
                    </p>
                  );
                })}
              </div>

              <div className="mt-10 flex items-center justify-between border-t border-border pt-5">
                <button onClick={goToPreviousChapter} disabled={isFirstChapter} className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-30">
                  <ChevronLeft className="h-5 w-5" /> Précédent
                </button>
                <button onClick={goToNextChapter} disabled={isLastChapter} className="inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-bold text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-30">
                  Suivant <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </article>
          )}
        </div>
      </section>

      <ReferencesSheet
        open={refsOuvert} onOpenChange={setRefsOuvert} lang={lang} books={books} livre={selectedBook}
        chapitre={selectedChapter} versets={selectedVerses.map((v) => v.number)}
        onOuvrir={(r) => {
          const cible = books.find((b) => b.order === r.b);
          if (!cible) return;
          const v0 = selectedVerses[0]?.number || 1;
          setRetourRef({ bookId: selectedBookId, chapter: selectedChapter, verse: v0, label: `${selectedBook?.name || ""} ${selectedChapter}:${v0}` });
          setRefsOuvert(false);
          setSelected([]);
          setSelectedBookId(cible.id);
          setSelectedChapter(r.c);
          setSaut({ bookId: cible.id, chapter: r.c, verse: r.v });
        }}
      />

      {retourRef && selected.length === 0 && (
        <div className="fixed left-0 right-0 z-30 flex justify-center px-4 bottom-[88px] md:bottom-6">
          <button
            type="button"
            onClick={() => {
              const r = retourRef;
              setRetourRef(null);
              setSelectedBookId(r.bookId);
              setSelectedChapter(r.chapter);
              setSaut({ bookId: r.bookId, chapter: r.chapter, verse: r.verse });
            }}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-background/95 px-4 py-2.5 text-sm font-bold shadow-lg backdrop-blur-xl"
          >
            <Undo2 className="h-4 w-4 text-primary" /> Revenir à {retourRef.label}
          </button>
        </div>
      )}

      <ChoixVersion
        open={choixVersionOuvert} onOpenChange={setChoixVersionOuvert} versionId={selectedVersion}
        onChoisir={choisirVersion} seconde={seconde} onSeconde={setSeconde}
      />
      <FicheStrong
        strong={ficheStrong?.strong} mot={ficheStrong?.mot} books={books}
        onOpenChange={(o) => { if (!o) setFicheStrong(null); }}
        onAller={(o) => { setFicheStrong(null); openSearchResult(o); }}
      />
      <ComparateurVersets
        open={comparerOuvert} onOpenChange={setComparerOuvert} bookId={selectedBookId} bookName={selectedBook?.name}
        chapter={selectedChapter} numeros={selectedVerses.map((v) => v.number).sort((a, b) => a - b)} versionActive={selectedVersion}
      />
      <VerseActionsSheet
        open={sheetOpen} onOpenChange={setSheetOpen} verses={selectedVerses} annotations={annotations}
        onHighlight={onHighlight} onNote={onNote} onRemove={onRemove}
      />

      {selected.length > 0 && (
        <BarreVersets
          isLocalMode={isLocalMode}
          onSurligner={() => setSheetOpen(true)}
          onReferences={() => setRefsOuvert(true)}
          onComparer={() => setComparerOuvert(true)}
          onCopier={copySelected}
          onAnnuler={() => setSelected([])}
          onAssistant={onDemanderAssistant ? () => {
            const n = selectedVerses.map((v) => v.number);
            const debut = Math.min(...n);
            const fin = Math.min(Math.max(...n), debut + 4);
            setSelected([]);
            onDemanderAssistant(`${selectedBookId}.${selectedChapter}.${debut}${fin > debut ? `-${fin}` : ""}`);
          } : null}
        />
      )}
    </main>
  );
}
