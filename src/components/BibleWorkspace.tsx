import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  ListPlus,
  Loader2,
  Monitor,
  Palette,
  Radio,
  Search,
  Sparkles,
  Tv,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type {
  BibleLayoutMode,
  BibleObsBackground,
  BibleProjectionPayload,
  BibleSettings,
  BibleThemeId,
  BibleTranslationCode,
  BibleVerseDisplayItem,
} from '../types/presentation';
import {
  BIBLE_BOOKS,
  BIBLE_FONT_OPTIONS,
  BIBLE_THEMES,
  BIBLE_TRANSLATIONS,
  QUICK_BIBLE_SUGGESTIONS,
  getBibleBookById,
  getBibleTranslationOption,
  type BibleBookMeta,
} from '../utils/bibleData';
import {
  buildBibleProjectionPayload,
  fetchBibleChapter,
  formatBibleReference,
  parseBibleReference,
  searchBibleVerses,
  type BibleSearchHit,
} from '../utils/bibleService';

interface BibleWorkspaceProps {
  settings: BibleSettings;
  liveBible: BibleProjectionPayload | null;
  onUpdateSettings: (patch: Partial<BibleSettings>) => void;
  onProjectBible: (payload: BibleProjectionPayload) => void;
  onSendToSetlist: (params: {
    book: BibleBookMeta;
    chapter: number;
    verses: BibleVerseDisplayItem[];
  }) => void;
  onReturnToSetlistLive: () => void;
  onNotify: (message: string, kind?: 'info' | 'error') => void;
  stepVerseRef?: React.MutableRefObject<((delta: -1 | 1) => void) | null>;
  onOpenQuickSearch: () => void;
  externalJumpRequest?: {
    id: number;
    bookId: number;
    chapter: number;
    verse: number;
    autoProject: boolean;
  } | null;
}

interface RecentBibleRef {
  bookId: number;
  chapter: number;
  verse: number;
  label: string;
}

const RECENT_REFS_KEY = 'luminastage_bible_recent_v1';

function loadRecentRefs(): RecentBibleRef[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(RECENT_REFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentBibleRef[];
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function saveRecentRefs(refs: RecentBibleRef[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(RECENT_REFS_KEY, JSON.stringify(refs.slice(0, 8)));
  } catch {
    // ignore storage errors
  }
}

export function BibleWorkspace({
  settings,
  liveBible,
  onUpdateSettings,
  onProjectBible,
  onSendToSetlist,
  onReturnToSetlistLive,
  onNotify,
  stepVerseRef,
  onOpenQuickSearch,
  externalJumpRequest,
}: BibleWorkspaceProps) {
  const [selectedBookId, setSelectedBookId] = useState<number>(() => liveBible?.bookId ?? 43); // João
  const [selectedChapter, setSelectedChapter] = useState<number>(() => liveBible?.chapter ?? 3);
  const [selectedVerses, setSelectedVerses] = useState<number[]>(() =>
    liveBible ? liveBible.verses.map((v) => v.verse) : [16],
  );
  const [verses, setVerses] = useState<BibleVerseDisplayItem[]>([]);
  const [loadingChapter, setLoadingChapter] = useState<boolean>(false);
  const [chapterNotice, setChapterNotice] = useState<string | null>(null);

  const [testamentFilter, setTestamentFilter] = useState<'ALL' | 'AT' | 'NT'>('ALL');
  const [bookFilter, setBookFilter] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [searchHits, setSearchHits] = useState<BibleSearchHit[] | null>(null);
  const [searching, setSearching] = useState<boolean>(false);
  const [searchOffline, setSearchOffline] = useState<boolean>(false);
  const [showStyleControls, setShowStyleControls] = useState<boolean>(false);
  const [mobilePickerOpen, setMobilePickerOpen] = useState<boolean>(false);
  const [copiedObsUrl, setCopiedObsUrl] = useState<boolean>(false);
  const [recentRefs, setRecentRefs] = useState<RecentBibleRef[]>(() => loadRecentRefs());

  const pendingAutoProjectRef = useRef<{
    bookId: number;
    chapter: number;
    startVerse: number;
    endVerse: number;
  } | null>(null);
  const verseListRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeBook = useMemo(
    () => getBibleBookById(selectedBookId) ?? BIBLE_BOOKS[42], // fallback João
    [selectedBookId],
  );

  const translationOpt = useMemo(
    () => getBibleTranslationOption(settings.translation),
    [settings.translation],
  );

  const filteredBooks = useMemo(() => {
    const q = bookFilter
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    return BIBLE_BOOKS.filter((b) => {
      if (testamentFilter !== 'ALL' && b.testament !== testamentFilter) return false;
      if (!q) return true;
      const normName = b.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return (
        normName.includes(q) ||
        b.abbrev.toLowerCase().includes(q) ||
        b.aliases.some((a) => a.includes(q))
      );
    });
  }, [testamentFilter, bookFilter]);

  const recordRecent = useCallback((book: BibleBookMeta, chapter: number, verse: number) => {
    const entry: RecentBibleRef = {
      bookId: book.id,
      chapter,
      verse,
      label: `${book.abbrev} ${chapter}:${verse}`,
    };
    setRecentRefs((prev) => {
      const next = [
        entry,
        ...prev.filter(
          (r) => !(r.bookId === entry.bookId && r.chapter === entry.chapter && r.verse === entry.verse),
        ),
      ].slice(0, 8);
      saveRecentRefs(next);
      return next;
    });
  }, []);

  const projectVerseList = useCallback(
    (book: BibleBookMeta, chapter: number, targetVerses: BibleVerseDisplayItem[]) => {
      if (targetVerses.length === 0) return;
      const payload = buildBibleProjectionPayload({
        book,
        chapter,
        verses: targetVerses,
        settings,
      });
      onProjectBible(payload);
      recordRecent(book, chapter, targetVerses[0].verse);
    },
    [settings, onProjectBible, recordRecent],
  );

  // Load chapter verses whenever translation, book, or chapter changes
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setLoadingChapter(true);
    setChapterNotice(null);

    fetchBibleChapter(settings.translation, selectedBookId, selectedChapter, controller.signal)
      .then((result) => {
        if (cancelled) return;
        setVerses(result.verses);
        setChapterNotice(result.error ?? null);

        // If user jumped via search bar or quick suggestion, select & project requested verse(s)
        const pending = pendingAutoProjectRef.current;
        if (
          pending &&
          pending.bookId === selectedBookId &&
          pending.chapter === selectedChapter
        ) {
          pendingAutoProjectRef.current = null;
          const matching = result.verses.filter(
            (v) => v.verse >= pending.startVerse && v.verse <= pending.endVerse,
          );
          const toProject =
            matching.length > 0
              ? matching
              : result.verses.length > 0
                ? [result.verses[0]]
                : [];
          if (toProject.length > 0) {
            setSelectedVerses(toProject.map((v) => v.verse));
            const book = getBibleBookById(selectedBookId) ?? activeBook;
            projectVerseList(book, selectedChapter, toProject);
            requestAnimationFrame(() => {
              const el = verseListRef.current?.querySelector(
                `[data-bible-verse="${toProject[0].verse}"]`,
              );
              el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            });
          }
        } else if (
          liveBible &&
          liveBible.bookId === selectedBookId &&
          liveBible.chapter === selectedChapter &&
          liveBible.translationCode !== settings.translation
        ) {
          // Translation switched while current chapter is live -> refresh projected verses seamlessly
          const refreshed = result.verses.filter(
            (v) => v.verse >= liveBible.startVerse && v.verse <= liveBible.endVerse,
          );
          if (refreshed.length > 0) {
            const book = getBibleBookById(selectedBookId) ?? activeBook;
            projectVerseList(book, selectedChapter, refreshed);
          }
        }
      })
      .catch((err) => {
        if (!cancelled && !(err instanceof Error && err.name === 'AbortError')) {
          setChapterNotice('Erro ao carregar o capítulo. Tente novamente.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingChapter(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.translation, selectedBookId, selectedChapter]);

  // Keep liveBible style/layout/theme/OBS background synchronized immediately when operator tweaks settings
  useEffect(() => {
    if (!liveBible) return;
    const sameVisual =
      liveBible.layout === settings.layout &&
      liveBible.theme === settings.theme &&
      liveBible.obsBackground === settings.obsBackground &&
      liveBible.fontFamily === settings.fontFamily &&
      liveBible.fontScale === settings.fontScale &&
      liveBible.showTranslationBadge === settings.showTranslationBadge &&
      liveBible.showVerseNumbers === settings.showVerseNumbers;
    if (sameVisual) return;

    const book = getBibleBookById(liveBible.bookId);
    if (!book) return;
    onProjectBible(
      buildBibleProjectionPayload({
        book,
        chapter: liveBible.chapter,
        verses: liveBible.verses,
        settings,
      }),
    );
  }, [
    settings,
    liveBible,
    onProjectBible,
  ]);

  const jumpToPassage = useCallback(
    (bookId: number, chapter: number, startVerse?: number, endVerse?: number, autoProject = true) => {
      const book = getBibleBookById(bookId);
      if (!book) return;
      const safeChapter = Math.max(1, Math.min(book.chapters, chapter));
      setSearchHits(null);

      // If already on this exact book & chapter and verses are loaded, act instantaneously
      if (bookId === selectedBookId && safeChapter === selectedChapter && verses.length > 0) {
        if (startVerse !== undefined) {
          const end = endVerse ?? startVerse;
          const matching = verses.filter((v) => v.verse >= startVerse && v.verse <= end);
          const toUse = matching.length > 0 ? matching : [verses[0]];
          setSelectedVerses(toUse.map((v) => v.verse));
          if (autoProject) {
            projectVerseList(book, safeChapter, toUse);
          }
          requestAnimationFrame(() => {
            const el = verseListRef.current?.querySelector(
              `[data-bible-verse="${toUse[0].verse}"]`,
            );
            el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
          });
        }
        return;
      }

      if (autoProject && startVerse !== undefined) {
        pendingAutoProjectRef.current = {
          bookId,
          chapter: safeChapter,
          startVerse,
          endVerse: endVerse ?? startVerse,
        };
      } else {
        pendingAutoProjectRef.current = null;
      }

      setSelectedBookId(bookId);
      setSelectedChapter(safeChapter);
      setSelectedVerses(startVerse !== undefined ? [startVerse] : [1]);
    },
    [selectedBookId, selectedChapter, verses, projectVerseList],
  );

  // Sync external passage selections from Busca Rápida modal
  const lastHandledJumpIdRef = useRef<number>(0);
  useEffect(() => {
    if (!externalJumpRequest || externalJumpRequest.id === lastHandledJumpIdRef.current) return;
    lastHandledJumpIdRef.current = externalJumpRequest.id;
    setMobilePickerOpen(false);
    jumpToPassage(
      externalJumpRequest.bookId,
      externalJumpRequest.chapter,
      externalJumpRequest.verse,
      externalJumpRequest.verse,
      externalJumpRequest.autoProject,
    );
  }, [externalJumpRequest, jumpToPassage]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (!q) {
      setSearchHits(null);
      return;
    }

    // 1. Try direct reference parsing first (e.g. "Jo 3:16", "Sl 23:1-4", "Rm 8")
    const parsed = parseBibleReference(q);
    if (parsed) {
      jumpToPassage(
        parsed.book.id,
        parsed.chapter,
        parsed.startVerse ?? 1,
        parsed.endVerse ?? parsed.startVerse ?? 1,
        parsed.startVerse !== undefined,
      );
      return;
    }

    // 2. Otherwise run full-text keyword search
    setSearching(true);
    setSearchOffline(false);
    try {
      const res = await searchBibleVerses(settings.translation, q);
      setSearchHits(res.hits);
      setSearchOffline(res.offline);
    } finally {
      setSearching(false);
    }
  };

  const handleClickVerse = (verseItem: BibleVerseDisplayItem, shiftKey: boolean) => {
    if (shiftKey && selectedVerses.length > 0) {
      const anchor = selectedVerses[0];
      const min = Math.min(anchor, verseItem.verse);
      const max = Math.max(anchor, verseItem.verse);
      const range = verses.filter((v) => v.verse >= min && v.verse <= max);
      setSelectedVerses(range.map((v) => v.verse));
      projectVerseList(activeBook, selectedChapter, range);
      return;
    }

    setSelectedVerses([verseItem.verse]);
    projectVerseList(activeBook, selectedChapter, [verseItem]);
  };

  const handleToggleVerseSelection = (verseNumber: number) => {
    setSelectedVerses((prev) => {
      if (prev.includes(verseNumber)) {
        const next = prev.filter((v) => v !== verseNumber);
        return next.length > 0 ? next : [verseNumber];
      }
      return [...prev, verseNumber].sort((a, b) => a - b);
    });
  };

  const selectedVerseObjects = useMemo(
    () => verses.filter((v) => selectedVerses.includes(v.verse)),
    [verses, selectedVerses],
  );

  const handleStepLiveVerse = useCallback(
    (delta: -1 | 1) => {
      if (verses.length === 0) return;
      const anchorVerse =
        liveBible && liveBible.bookId === selectedBookId && liveBible.chapter === selectedChapter
          ? delta > 0
            ? liveBible.endVerse
            : liveBible.startVerse
          : selectedVerses[0] ?? 1;
      const currentIdx = verses.findIndex((v) => v.verse === anchorVerse);
      const nextIdx =
        currentIdx === -1
          ? 0
          : Math.max(0, Math.min(verses.length - 1, currentIdx + delta));
      const target = verses[nextIdx];
      if (!target) return;
      setSelectedVerses([target.verse]);
      projectVerseList(activeBook, selectedChapter, [target]);
      requestAnimationFrame(() => {
        const el = verseListRef.current?.querySelector(`[data-bible-verse="${target.verse}"]`);
        el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      });
    },
    [verses, liveBible, selectedBookId, selectedChapter, selectedVerses, activeBook, projectVerseList],
  );

  useEffect(() => {
    if (!stepVerseRef) return;
    stepVerseRef.current = handleStepLiveVerse;
    return () => {
      stepVerseRef.current = null;
    };
  }, [stepVerseRef, handleStepLiveVerse]);

  const handleCopyObsUrl = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('mode', 'projection');
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedObsUrl(true);
      onNotify('URL da Fonte de Navegador (OBS) copiada! Cole no OBS Studio em 1920x1080.');
      setTimeout(() => setCopiedObsUrl(false), 2200);
    } catch {
      onNotify(`Use esta URL no OBS: ${url.toString()}`);
    }
  };

  const handleSendSelectionToSetlist = (customVerses?: BibleVerseDisplayItem[]) => {
    const target = customVerses ?? selectedVerseObjects;
    if (target.length === 0) return;
    onSendToSetlist({
      book: activeBook,
      chapter: selectedChapter,
      verses: target,
    });
  };

  const isVerseLive = (bookId: number, chapter: number, verseNum: number): boolean => {
    if (!liveBible) return false;
    return (
      liveBible.bookId === bookId &&
      liveBible.chapter === chapter &&
      verseNum >= liveBible.startVerse &&
      verseNum <= liveBible.endVerse
    );
  };

  const selectionSummaryLabel = useMemo(() => {
    if (selectedVerseObjects.length === 0) return '';
    const first = selectedVerseObjects[0].verse;
    const last = selectedVerseObjects[selectedVerseObjects.length - 1].verse;
    return formatBibleReference(activeBook.abbrev, selectedChapter, first, last);
  }, [activeBook.abbrev, selectedChapter, selectedVerseObjects]);

  return (
    <section
      data-testid="bible-workspace"
      className="flex h-full min-w-0 flex-col bg-[#090B0F]"
    >
      {/* Top Search + Translation + Layout Bar */}
      <div className="shrink-0 space-y-2 border-b border-[#232936] bg-[#0D1017] px-3 py-2 sm:px-4 sm:py-3">
        {/* Row 1: Quick Search Modal CTA + Unified Reference/Text Search + Translation Picker */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex flex-1 min-w-0 items-center gap-2">
            <button
              type="button"
              data-testid="bible-quick-search-btn"
              onClick={onOpenQuickSearch}
              title="Busca Rápida guiada por Testamento, Livro, Capítulo e Versículo com Auto Complete (Ctrl+J)"
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-blue-500/55 bg-blue-600 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-500 whitespace-nowrap"
            >
              <Zap className="h-3.5 w-3.5 fill-current" />
              <span>Busca Rápida</span>
              <span className="hidden lg:inline rounded bg-blue-700/70 px-1 py-0.5 font-mono-tabular text-[10px] font-medium text-blue-100">
                Ctrl+J
              </span>
            </button>

            <form onSubmit={handleSearchSubmit} className="relative flex flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-2.5 sm:left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
            <input
              ref={searchInputRef}
              type="text"
              data-testid="bible-search-input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Ref. (Jo 3:16, Sl 23) ou palavra..."
              className="w-full rounded-lg border border-[#262E3F] bg-[#131823] py-1.5 pl-8 sm:pl-9 pr-14 text-xs text-white placeholder-[#64748B] transition-colors focus:border-blue-500 focus:outline-none"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSearchHits(null);
                  searchInputRef.current?.focus();
                }}
                aria-label="Limpar busca bíblica"
                className="absolute right-11 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={searching}
              className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
            >
              {searching ? '...' : 'Ir'}
            </button>
            </form>
          </div>

          {/* Translation Selector */}
          <div className="flex items-center gap-1.5 shrink-0">
            <label htmlFor="bible-translation-select" className="sr-only">
              Tradução da Bíblia
            </label>
            <select
              id="bible-translation-select"
              data-testid="bible-translation-select"
              value={settings.translation}
              onChange={(e) =>
                onUpdateSettings({ translation: e.target.value as BibleTranslationCode })
              }
              className="w-full sm:w-auto sm:max-w-[210px] rounded-lg border border-[#262E3F] bg-[#141925] px-2.5 py-1.5 text-xs font-semibold text-[#E2E8F0] focus:border-blue-500 focus:outline-none"
            >
              {BIBLE_TRANSLATIONS.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.shortLabel} — {t.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Row 2: Layout Switcher (Tela Cheia vs Lower Third OBS) + OBS Controls + Visual Settings */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Fullscreen vs Lower Third (OBS) Toggle */}
            <div
              role="group"
              aria-label="Modo de exibição da Bíblia"
              className="flex items-center gap-1 rounded-lg border border-[#252C3B] bg-[#0B0E14] p-0.5"
            >
              <button
                type="button"
                data-testid="bible-layout-fullscreen"
                aria-pressed={settings.layout === 'fullscreen'}
                onClick={() => onUpdateSettings({ layout: 'fullscreen' as BibleLayoutMode })}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  settings.layout === 'fullscreen'
                    ? 'bg-blue-600 text-white'
                    : 'text-[#8E9BB0] hover:text-white'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>Tela Cheia</span>
              </button>
              <button
                type="button"
                data-testid="bible-layout-lower-third"
                aria-pressed={settings.layout === 'lower-third'}
                onClick={() => onUpdateSettings({ layout: 'lower-third' as BibleLayoutMode })}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  settings.layout === 'lower-third'
                    ? 'bg-emerald-600 text-white'
                    : 'text-[#8E9BB0] hover:text-white'
                }`}
              >
                <Tv className="h-3.5 w-3.5" />
                <span>Lower Third (OBS)</span>
              </button>
            </div>

            {/* OBS Background Controls (only when Lower Third is active) */}
            {settings.layout === 'lower-third' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Fundo para OBS Studio"
                  className="flex items-center gap-0.5 rounded-md border border-[#252C3B] bg-[#131823] p-0.5"
                >
                  {(
                    [
                      { id: 'theme', label: 'Tema' },
                      { id: 'chroma-green', label: 'Chroma Verde' },
                      { id: 'transparent', label: 'Transparente' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`bible-obs-bg-${opt.id}`}
                      aria-pressed={settings.obsBackground === opt.id}
                      onClick={() =>
                        onUpdateSettings({ obsBackground: opt.id as BibleObsBackground })
                      }
                      className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        settings.obsBackground === opt.id
                          ? opt.id === 'chroma-green'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#263147] text-white'
                          : 'text-[#8E9BB0] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyObsUrl()}
                  title="Copiar link da janela de projeção para usar como Fonte de Navegador no OBS Studio"
                  className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#161C29] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-emerald-500/60 hover:text-white whitespace-nowrap"
                >
                  {copiedObsUrl ? (
                    <Check className="h-3 w-3 text-emerald-400" />
                  ) : (
                    <Copy className="h-3 w-3 text-[#94A3B8]" />
                  )}
                  <span>{copiedObsUrl ? 'Copiado!' : 'URL OBS'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Bible Visual Customization Toggle */}
          <button
            type="button"
            data-testid="bible-visual-toggle"
            aria-expanded={showStyleControls}
            onClick={() => setShowStyleControls((v) => !v)}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
              showStyleControls
                ? 'border-blue-500/60 bg-blue-600/20 text-blue-100'
                : 'border-[#262E3F] bg-[#141925] text-[#CBD5E1] hover:border-[#3A4660] hover:text-white'
            }`}
          >
            <Palette className="h-3.5 w-3.5 text-blue-400" />
            <span>Visual da Bíblia</span>
          </button>
        </div>

        {/* Collapsible Bible Visual Settings Drawer */}
        {showStyleControls && (
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-[#242C3D] bg-[#11151F] p-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* Theme Selector */}
            <div>
              <span className="mb-1.5 block text-[11px] font-semibold text-[#94A3B8]">
                Tema visual dos versículos
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(BIBLE_THEMES) as BibleThemeId[]).map((themeId) => {
                  const t = BIBLE_THEMES[themeId];
                  const active = settings.theme === themeId;
                  return (
                    <button
                      key={themeId}
                      type="button"
                      onClick={() => onUpdateSettings({ theme: themeId })}
                      className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-blue-500 bg-blue-600/20 text-white'
                          : 'border-[#252D3E] bg-[#0B0E14] text-[#94A3B8] hover:border-[#3A4660] hover:text-white'
                      }`}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-white/25"
                        style={{ backgroundColor: t.accentColor }}
                      />
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Font & Scale */}
            <div className="space-y-2">
              <div>
                <label
                  htmlFor="bible-font-select"
                  className="mb-1 block text-[11px] font-semibold text-[#94A3B8]"
                >
                  Tipografia
                </label>
                <select
                  id="bible-font-select"
                  value={settings.fontFamily}
                  onChange={(e) => onUpdateSettings({ fontFamily: e.target.value })}
                  className="w-full rounded-md border border-[#252D3E] bg-[#0B0E14] px-2 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                >
                  {BIBLE_FONT_OPTIONS.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-[#94A3B8]">
                  <span>Tamanho do texto</span>
                  <span className="font-mono-tabular text-white">
                    {Math.round(settings.fontScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.35}
                  step={0.05}
                  value={settings.fontScale}
                  onChange={(e) => onUpdateSettings({ fontScale: Number(e.target.value) })}
                  className="w-full accent-blue-500"
                />
              </div>
            </div>

            {/* Display Options */}
            <div className="flex flex-col justify-center gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={settings.showTranslationBadge}
                  onChange={(e) => onUpdateSettings({ showTranslationBadge: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-[#334155] accent-blue-500"
                />
                <span>Exibir tradução na referência ({translationOpt.shortLabel})</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={settings.showVerseNumbers}
                  onChange={(e) => onUpdateSettings({ showVerseNumbers: e.target.checked })}
                  className="h-3.5 w-3.5 rounded border-[#334155] accent-blue-500"
                />
                <span>Numerar versículos em trechos múltiplos</span>
              </label>
            </div>
          </div>
        )}

        {/* Row 3: Quick Suggestions & Recent References */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="shrink-0 text-[11px] font-medium text-[#64748B]">
            {recentRefs.length > 0 ? 'Recentes:' : 'Atalhos:'}
          </span>
          {(recentRefs.length > 0 ? recentRefs : QUICK_BIBLE_SUGGESTIONS).map((item) => (
            <button
              key={`${item.bookId}-${item.chapter}-${item.verse}`}
              type="button"
              onClick={() => jumpToPassage(item.bookId, item.chapter, item.verse, item.verse, true)}
              className="shrink-0 rounded-md border border-[#242C3D] bg-[#131824] px-2 py-0.5 font-mono-tabular text-[11px] text-[#CBD5E1] transition-colors hover:border-blue-500/60 hover:bg-[#1A2233] hover:text-white"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mobile-only Compact Book & Chapter Collapsible Toggle (< md) */}
      <div className="flex md:hidden shrink-0 items-center justify-between gap-2 border-b border-[#232936] bg-[#0B0E14] px-3 py-1.5">
        <button
          type="button"
          data-testid="bible-mobile-book-toggle"
          aria-expanded={mobilePickerOpen}
          onClick={() => setMobilePickerOpen((v) => !v)}
          className="flex flex-1 items-center justify-between gap-2 rounded-md border border-[#252D3E] bg-[#131824] px-2.5 py-1.5 text-xs font-semibold text-white"
        >
          <span className="flex items-center gap-1.5 truncate">
            <BookOpen className="h-3.5 w-3.5 text-blue-400 shrink-0" />
            <span className="truncate">
              {activeBook.name} {selectedChapter}
            </span>
          </span>
          <span className="flex items-center gap-1 text-[11px] font-medium text-blue-300 shrink-0">
            <span>{mobilePickerOpen ? 'Fechar' : 'Livros / Cap.'}</span>
            {mobilePickerOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </span>
        </button>
      </div>

      {/* Main Split Area: Books/Chapters Picker + Verse Deck */}
      <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[205px_minmax(0,1fr)] xl:grid-cols-[235px_minmax(0,1fr)]">
        {/* Left Navigation: Books + Chapters (full-height toggle on < md, persistent sidebar on md+) */}
        <div
          className={`min-h-0 flex-col bg-[#0B0E14] md:flex md:border-r md:border-[#232936] ${
            mobilePickerOpen ? 'flex flex-1' : 'hidden'
          }`}
        >
          {/* Testament Tabs + Book Filter */}
          <div className="shrink-0 space-y-1.5 border-b border-[#1E2432] p-2">
            <div className="grid grid-cols-3 gap-1 rounded-md border border-[#232936] bg-[#11151F] p-0.5 text-[11px] font-semibold">
              {(
                [
                  { id: 'ALL', label: 'Todos' },
                  { id: 'AT', label: 'Antigo' },
                  { id: 'NT', label: 'Novo' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTestamentFilter(tab.id)}
                  className={`rounded py-1 transition-colors ${
                    testamentFilter === tab.id
                      ? 'bg-[#222B3E] text-white'
                      : 'text-[#8E9BB0] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={bookFilter}
              onChange={(e) => setBookFilter(e.target.value)}
              placeholder="Filtrar livro..."
              aria-label="Filtrar livro bíblico"
              className="w-full rounded-md border border-[#232936] bg-[#121622] px-2.5 py-1 text-xs text-white placeholder-[#5B677E] focus:border-blue-500 focus:outline-none"
            />
          </div>

          {/* Book List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            <div className="space-y-0.5">
              {filteredBooks.map((book) => {
                const isSelected = book.id === selectedBookId;
                return (
                  <button
                    key={book.id}
                    type="button"
                    onClick={() => {
                      setSearchHits(null);
                      setSelectedBookId(book.id);
                      setSelectedChapter(1);
                      setSelectedVerses([1]);
                    }}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-blue-600/25 font-semibold text-white ring-1 ring-blue-500/45'
                        : 'text-[#CBD5E1] hover:bg-[#161C29] hover:text-white'
                    }`}
                  >
                    <span className="truncate">{book.name}</span>
                    <span className="font-mono-tabular text-[10px] text-[#64748B]">
                      {book.chapters}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chapter Grid for Selected Book */}
          <div className="shrink-0 border-t border-[#232936] bg-[#0E121A] p-2">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#94A3B8]">
                Capítulos · {activeBook.abbrev}
              </span>
              <span className="font-mono-tabular text-[10px] text-[#64748B]">
                Cap. {selectedChapter}/{activeBook.chapters}
              </span>
            </div>
            <div className="grid max-h-28 md:max-h-32 grid-cols-6 gap-1 overflow-y-auto pr-0.5">
              {Array.from({ length: activeBook.chapters }, (_, i) => i + 1).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    setSearchHits(null);
                    setSelectedChapter(ch);
                    setSelectedVerses([1]);
                    setMobilePickerOpen(false);
                  }}
                  className={`rounded py-1 font-mono-tabular text-[11px] font-medium transition-colors ${
                    ch === selectedChapter
                      ? 'bg-blue-600 font-bold text-white'
                      : 'bg-[#151B27] text-[#CBD5E1] hover:bg-[#222B3F] hover:text-white'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Deck: Chapter Verses OR Full-Text Search Results */}
        <div
          className={`min-h-0 flex-1 flex-col bg-[#090B0F] md:flex ${
            mobilePickerOpen ? 'hidden' : 'flex'
          }`}
        >
          {searchHits !== null ? (
            <>
              <div className="flex shrink-0 items-center justify-between border-b border-[#232936] bg-[#0F131C] px-4 py-2">
                <div className="flex items-center gap-2 text-xs">
                  <Search className="h-3.5 w-3.5 text-blue-400" />
                  <span className="font-semibold text-white">
                    Resultados para &ldquo;{searchInput.trim()}&rdquo;
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[#8E9BB0]">
                    ({searchHits.length})
                  </span>
                  {searchOffline && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      <WifiOff className="h-3 w-3" />
                      Offline
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSearchHits(null)}
                  className="text-xs font-medium text-blue-400 hover:text-blue-300"
                >
                  Voltar ao capítulo
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5">
                {searchHits.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center text-center">
                    <p className="text-sm font-medium text-[#CBD5E1]">
                      Nenhum versículo encontrado para essa busca
                    </p>
                    <p className="mt-1 text-xs text-[#7C889F]">
                      Tente uma palavra-chave mais curta ou digite uma referência como &ldquo;Jo 3:16&rdquo;.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {searchHits.map((hit) => {
                      const live = isVerseLive(hit.bookId, hit.chapter, hit.verse);
                      return (
                        <div
                          key={`${hit.bookId}-${hit.chapter}-${hit.verse}`}
                          className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${
                            live
                              ? 'border-red-500 bg-[#1B1216] ring-1 ring-red-500/70'
                              : 'border-[#232936] bg-[#11151F] hover:border-[#3A4660]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              jumpToPassage(hit.bookId, hit.chapter, hit.verse, hit.verse, true)
                            }
                            className="flex-1 text-left"
                          >
                            <div className="mb-1 flex items-center gap-2">
                              <span className="font-mono-tabular text-xs font-bold text-blue-400">
                                {hit.bookName} {hit.chapter}:{hit.verse}
                              </span>
                              <span className="text-[10px] text-[#64748B]">
                                {translationOpt.shortLabel}
                              </span>
                              {live && (
                                <span className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  <Radio className="h-2.5 w-2.5" />
                                  NO AR
                                </span>
                              )}
                            </div>
                            <p className="text-xs leading-relaxed text-[#E2E8F0]">{hit.text}</p>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const book = getBibleBookById(hit.bookId);
                              if (!book) return;
                              onSendToSetlist({
                                book,
                                chapter: hit.chapter,
                                verses: [{ verse: hit.verse, text: hit.text }],
                              });
                            }}
                            title="Enviar este versículo ao Setlist"
                            className="shrink-0 rounded-md border border-[#2C3548] bg-[#161C29] px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:border-blue-500/60 hover:text-white"
                          >
                            + Setlist
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Chapter Deck Header + Send to Setlist CTA */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232936] bg-[#0F131C] px-4 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="h-4 w-4 shrink-0 text-blue-400" />
                  <h2 className="truncate text-sm font-semibold text-white">
                    {activeBook.name} {selectedChapter}
                  </h2>
                  <span className="rounded bg-[#1B2334] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-blue-300">
                    {translationOpt.shortLabel}
                  </span>
                  {verses.length > 0 && (
                    <span className="hidden sm:inline font-mono-tabular text-[11px] text-[#7C889F]">
                      · {verses.length} versículos
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedVerseObjects.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        projectVerseList(activeBook, selectedChapter, selectedVerseObjects)
                      }
                      className="flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-blue-500"
                    >
                      <Radio className="h-3 w-3" />
                      <span>Projetar ({selectionSummaryLabel})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="bible-send-to-setlist-btn"
                    disabled={selectedVerseObjects.length === 0}
                    onClick={() => handleSendSelectionToSetlist()}
                    title="Adiciona os versículos selecionados como slides no Setlist do culto"
                    className="flex items-center gap-1.5 rounded-md border border-blue-500/45 bg-blue-600/15 px-2.5 py-1 text-[11px] font-semibold text-blue-200 transition-colors hover:bg-blue-600/30 hover:text-white disabled:opacity-40 whitespace-nowrap"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    <span>
                      Enviar ao Setlist
                      {selectionSummaryLabel ? ` (${selectionSummaryLabel})` : ''}
                    </span>
                  </button>
                </div>
              </div>

              {chapterNotice && (
                <div className="flex items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-[11px] text-amber-200">
                  <WifiOff className="h-3.5 w-3.5 shrink-0" />
                  <span>{chapterNotice}</span>
                </div>
              )}

              {/* Verse List */}
              <div ref={verseListRef} className="flex-1 overflow-y-auto p-3.5">
                {loadingChapter ? (
                  <div className="flex h-48 items-center justify-center gap-2 text-xs text-[#94A3B8]">
                    <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
                    <span>
                      Carregando {activeBook.name} {selectedChapter} ({translationOpt.shortLabel})...
                    </span>
                  </div>
                ) : verses.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center text-center">
                    <p className="text-sm font-medium text-[#CBD5E1]">
                      Capítulo indisponível no momento
                    </p>
                    <p className="mt-1 text-xs text-[#7C889F]">
                      Verifique sua conexão com a internet ou experimente outro capítulo.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="mb-2 text-[11px] text-[#7C889F]">
                      Clique em qualquer versículo para projetar ao vivo na hora · Use as caixas ou Shift+Clique para projetar vários versículos juntos.
                    </p>
                    {verses.map((v) => {
                      const live = isVerseLive(activeBook.id, selectedChapter, v.verse);
                      const checked = selectedVerses.includes(v.verse);
                      return (
                        <div
                          key={v.verse}
                          data-bible-verse={v.verse}
                          className={`group flex items-start gap-2.5 rounded-lg border p-2.5 transition-all ${
                            live
                              ? 'border-red-500 bg-[#1B1216] ring-1 ring-red-500/75'
                              : checked
                                ? 'border-blue-500/50 bg-[#131926]'
                                : 'border-[#202634] bg-[#10141D] hover:border-[#364259] hover:bg-[#141A26]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleVerseSelection(v.verse)}
                            aria-label={`Selecionar versículo ${v.verse}`}
                            className="mt-1 h-3.5 w-3.5 shrink-0 cursor-pointer rounded border-[#334155] accent-blue-500"
                          />

                          <button
                            type="button"
                            onClick={(e) => handleClickVerse(v, e.shiftKey)}
                            className="flex flex-1 items-start gap-2.5 text-left focus-visible:outline-none"
                          >
                            <span
                              className={`mt-0.5 flex h-5 min-w-[26px] shrink-0 items-center justify-center rounded font-mono-tabular text-[11px] font-bold ${
                                live
                                  ? 'bg-red-600 text-white'
                                  : 'bg-[#1A2130] text-blue-300 group-hover:bg-blue-600/30 group-hover:text-white'
                              }`}
                            >
                              {v.verse}
                            </span>
                            <span className="flex-1 text-[13px] leading-relaxed text-[#E2E8F0]">
                              {v.text}
                            </span>
                          </button>

                          <div className="flex shrink-0 items-center gap-1">
                            {live && (
                              <span className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
                                <Radio className="h-2.5 w-2.5" />
                                NO AR
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSendSelectionToSetlist([v])}
                              title={`Enviar ${activeBook.abbrev} ${selectedChapter}:${v.verse} ao Setlist`}
                              className="hidden sm:inline-flex rounded border border-transparent px-1.5 py-0.5 text-[11px] font-medium text-[#7C889F] opacity-0 transition-all hover:border-[#2E384D] hover:bg-[#19202F] hover:text-white group-hover:opacity-100 focus:opacity-100"
                            >
                              + Setlist
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Live Scripture Navigation Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#232936] bg-[#11141B] px-3 sm:px-4 py-2 sm:py-2.5">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="bible-prev-verse-btn"
            onClick={() => handleStepLiveVerse(-1)}
            disabled={verses.length === 0}
            className="flex items-center gap-1 rounded-md border border-[#262D3D] bg-[#171C27] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3A4660] hover:text-white disabled:opacity-40 whitespace-nowrap"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span className="sm:hidden">Anterior</span>
            <span className="hidden sm:inline">Versículo Anterior</span>
          </button>
          <button
            type="button"
            data-testid="bible-next-verse-btn"
            onClick={() => handleStepLiveVerse(1)}
            disabled={verses.length === 0}
            className="flex items-center gap-1 rounded-md border border-[#262D3D] bg-[#171C27] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3A4660] hover:text-white disabled:opacity-40 whitespace-nowrap"
          >
            <span className="sm:hidden">Próximo</span>
            <span className="hidden sm:inline">Próximo Versículo</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {liveBible ? (
            <>
              <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300">
                <Sparkles className="h-3 w-3" />
                <span>No ar: {liveBible.reference}</span>
              </span>
              <button
                type="button"
                data-testid="bible-return-to-setlist-btn"
                onClick={onReturnToSetlistLive}
                className="rounded-md border border-[#2F3950] bg-[#181E2C] px-2.5 py-1.5 text-[11px] sm:text-xs font-medium text-[#E2E8F0] transition-colors hover:border-blue-500/60 hover:text-white whitespace-nowrap"
              >
                Voltar ao Setlist
              </button>
            </>
          ) : (
            <span className="hidden md:inline text-[11px] text-[#7C889F]">
              Clique em um versículo para projetar imediatamente ·{' '}
              <kbd className="font-mono-tabular text-[#CBD5E1]">Ctrl+B</kbd> alterna Bíblia
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
