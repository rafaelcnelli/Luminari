import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  CornerDownLeft,
  Loader2,
  Radio,
  Sparkles,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import type {
  BibleTranslationCode,
  BibleVerseDisplayItem,
} from '../types/presentation';
import {
  getBibleTranslationOption,
  type BibleBookMeta,
} from '../utils/bibleData';
import {
  filterBooksForQuickSearch,
  findUniqueBookMatch,
  resolveNumericAutocomplete,
  type QuickBibleStep,
  type QuickBibleTestament,
} from '../utils/bibleQuickSearch';
import { fetchBibleChapter } from '../utils/bibleService';

export interface QuickBibleSelection {
  book: BibleBookMeta;
  chapter: number;
  verse: number;
  verseItem?: BibleVerseDisplayItem;
  autoProject: boolean;
}

interface BibleQuickSearchModalProps {
  isOpen: boolean;
  translation: BibleTranslationCode;
  onClose: () => void;
  onSelectPassage: (selection: QuickBibleSelection) => void;
}

export function BibleQuickSearchModal({
  isOpen,
  translation,
  onClose,
  onSelectPassage,
}: BibleQuickSearchModalProps) {
  const [step, setStep] = useState<QuickBibleStep>('testament');
  const [selectedTestament, setSelectedTestament] = useState<QuickBibleTestament | null>(null);
  const [selectedBook, setSelectedBook] = useState<BibleBookMeta | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<number | null>(null);

  const [bookQuery, setBookQuery] = useState<string>('');
  const [chapterQuery, setChapterQuery] = useState<string>('');
  const [verseQuery, setVerseQuery] = useState<string>('');
  const [highlightedBookIndex, setHighlightedBookIndex] = useState<number>(0);
  const [hoveredVerse, setHoveredVerse] = useState<number | null>(null);
  const [rangeHint, setRangeHint] = useState<string | null>(null);

  const [verses, setVerses] = useState<BibleVerseDisplayItem[]>([]);
  const [loadingVerses, setLoadingVerses] = useState<boolean>(false);
  const [verseError, setVerseError] = useState<string | null>(null);
  const [autoProject, setAutoProject] = useState<boolean>(true);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const rangeHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Prevents duplicate firing when verses finish loading right as user confirms
  const committedRef = useRef<boolean>(false);

  const translationOpt = useMemo(
    () => getBibleTranslationOption(translation),
    [translation],
  );

  const focusDesktopInput = useCallback(() => {
    if (typeof window === 'undefined') return;
    const isFinePointer = window.matchMedia?.('(pointer: fine)').matches ?? true;
    if (isFinePointer) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    }
  }, []);

  const flashRangeHint = useCallback((msg: string) => {
    if (rangeHintTimerRef.current) clearTimeout(rangeHintTimerRef.current);
    setRangeHint(msg);
    rangeHintTimerRef.current = setTimeout(() => setRangeHint(null), 1600);
  }, []);

  // Reset state cleanly whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    committedRef.current = false;
    setStep('testament');
    setSelectedTestament(null);
    setSelectedBook(null);
    setSelectedChapter(null);
    setBookQuery('');
    setChapterQuery('');
    setVerseQuery('');
    setHighlightedBookIndex(0);
    setHoveredVerse(null);
    setRangeHint(null);
    setVerses([]);
    setLoadingVerses(false);
    setVerseError(null);
    focusDesktopInput();
  }, [isOpen, focusDesktopInput]);

  useEffect(() => {
    return () => {
      if (rangeHintTimerRef.current) clearTimeout(rangeHintTimerRef.current);
    };
  }, []);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Fetch verses automatically as soon as Book + Chapter are selected
  useEffect(() => {
    if (!isOpen || !selectedBook || !selectedChapter) {
      setVerses([]);
      setLoadingVerses(false);
      setVerseError(null);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoadingVerses(true);
    setVerseError(null);

    fetchBibleChapter(translation, selectedBook.id, selectedChapter, controller.signal)
      .then((res) => {
        if (cancelled) return;
        setVerses(res.verses);
        setVerseError(res.verses.length === 0 ? (res.error ?? 'Capítulo indisponível offline.') : null);
      })
      .catch((err) => {
        if (!cancelled && !(err instanceof Error && err.name === 'AbortError')) {
          setVerseError('Não foi possível carregar os versículos agora.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingVerses(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isOpen, translation, selectedBook, selectedChapter]);

  const filteredBooks = useMemo(
    () => filterBooksForQuickSearch(bookQuery, selectedTestament),
    [bookQuery, selectedTestament],
  );

  useEffect(() => {
    setHighlightedBookIndex(0);
  }, [bookQuery, selectedTestament]);

  const maxChapter = selectedBook?.chapters ?? 1;
  const chapterAuto = useMemo(
    () => resolveNumericAutocomplete(chapterQuery, maxChapter),
    [chapterQuery, maxChapter],
  );

  const maxVerse = useMemo(
    () => (verses.length > 0 ? verses[verses.length - 1].verse : 0),
    [verses],
  );
  const verseAuto = useMemo(
    () => resolveNumericAutocomplete(verseQuery, maxVerse),
    [verseQuery, maxVerse],
  );

  const commitPassage = useCallback(
    (book: BibleBookMeta, chapter: number, verseNum: number) => {
      if (committedRef.current) return;
      committedRef.current = true;
      const verseObj = verses.find((v) => v.verse === verseNum);
      onSelectPassage({
        book,
        chapter,
        verse: verseNum,
        verseItem: verseObj,
        autoProject,
      });
      onClose();
    },
    [verses, autoProject, onSelectPassage, onClose],
  );

  const chooseTestament = useCallback(
    (t: QuickBibleTestament) => {
      setSelectedTestament(t);
      setSelectedBook(null);
      setSelectedChapter(null);
      setBookQuery('');
      setChapterQuery('');
      setVerseQuery('');
      setStep('book');
      focusDesktopInput();
    },
    [focusDesktopInput],
  );

  const chooseBook = useCallback(
    (book: BibleBookMeta) => {
      setSelectedTestament(book.testament);
      setSelectedBook(book);
      setBookQuery('');
      setChapterQuery('');
      setVerseQuery('');
      setRangeHint(null);
      if (book.chapters === 1) {
        // Single-chapter books (Obadias, Filemom, 2/3 João, Judas) jump directly to Versículo
        setSelectedChapter(1);
        setStep('verse');
      } else {
        setSelectedChapter(null);
        setStep('chapter');
      }
      focusDesktopInput();
    },
    [focusDesktopInput],
  );

  const chooseChapter = useCallback(
    (chapterNum: number) => {
      if (!selectedBook) return;
      const safe = Math.max(1, Math.min(selectedBook.chapters, chapterNum));
      setSelectedChapter(safe);
      setChapterQuery('');
      setVerseQuery('');
      setHoveredVerse(null);
      setRangeHint(null);
      setStep('verse');
      focusDesktopInput();
    },
    [selectedBook, focusDesktopInput],
  );

  // If the operator typed verse digits while chapter was still loading, auto-complete as soon as verses arrive!
  useEffect(() => {
    if (!isOpen || step !== 'verse' || !selectedBook || !selectedChapter) return;
    if (loadingVerses || maxVerse === 0 || !verseQuery) return;
    const res = resolveNumericAutocomplete(verseQuery, maxVerse);
    if (res.uniqueMatch !== null) {
      commitPassage(selectedBook, selectedChapter, res.uniqueMatch);
    }
  }, [isOpen, step, selectedBook, selectedChapter, loadingVerses, maxVerse, verseQuery, commitPassage]);

  const handleStepBack = useCallback(() => {
    setRangeHint(null);
    if (step === 'verse') {
      if (selectedBook && selectedBook.chapters === 1) {
        setSelectedBook(null);
        setSelectedChapter(null);
        setVerseQuery('');
        setStep('book');
      } else {
        setSelectedChapter(null);
        setVerseQuery('');
        setStep('chapter');
      }
    } else if (step === 'chapter') {
      setSelectedBook(null);
      setChapterQuery('');
      setStep('book');
    } else if (step === 'book') {
      setSelectedTestament(null);
      setBookQuery('');
      setStep('testament');
    }
    focusDesktopInput();
  }, [step, selectedBook, focusDesktopInput]);

  const handleSmartInputChange = (rawValue: string) => {
    setRangeHint(null);

    if (step === 'testament' || step === 'book') {
      if (step === 'testament' && rawValue.trim().length > 0) {
        setStep('book');
      }
      setBookQuery(rawValue);

      const uniqueBook = findUniqueBookMatch(rawValue, selectedTestament);
      if (uniqueBook) {
        chooseBook(uniqueBook);
      }
      return;
    }

    if (step === 'chapter' && selectedBook) {
      // If user typed space or separator after a valid chapter digit (e.g. "1 "), confirm immediately
      if (/[ :.,]$/.test(rawValue) && chapterQuery.length > 0) {
        const cur = resolveNumericAutocomplete(chapterQuery, selectedBook.chapters);
        if (cur.exactMatch !== null) {
          chooseChapter(cur.exactMatch);
          return;
        }
      }

      const digitsOnly = rawValue.replace(/\D+/g, '').replace(/^0+/, '');
      if (!digitsOnly) {
        setChapterQuery('');
        return;
      }

      const res = resolveNumericAutocomplete(digitsOnly, selectedBook.chapters);
      if (res.matches.length === 0) {
        flashRangeHint(`${selectedBook.name} tem até ${selectedBook.chapters} capítulos`);
        return;
      }

      if (res.uniqueMatch !== null) {
        chooseChapter(res.uniqueMatch);
      } else {
        setChapterQuery(res.sanitizedDigits);
      }
      return;
    }

    if (step === 'verse' && selectedBook && selectedChapter) {
      if (/[ :.,]$/.test(rawValue) && verseQuery.length > 0) {
        if (maxVerse > 0) {
          const cur = resolveNumericAutocomplete(verseQuery, maxVerse);
          if (cur.exactMatch !== null) {
            commitPassage(selectedBook, selectedChapter, cur.exactMatch);
            return;
          }
        }
      }

      const digitsOnly = rawValue.replace(/\D+/g, '').replace(/^0+/, '');
      if (!digitsOnly) {
        setVerseQuery('');
        return;
      }

      // While chapter is still fetching, buffer up to 3 digits so auto-complete resolves the instant it lands
      if (loadingVerses || maxVerse === 0) {
        if (digitsOnly.length <= 3) {
          setVerseQuery(digitsOnly);
        }
        return;
      }

      const res = resolveNumericAutocomplete(digitsOnly, maxVerse);
      if (res.matches.length === 0) {
        flashRangeHint(`${selectedBook.name} ${selectedChapter} tem até ${maxVerse} versículos`);
        return;
      }

      if (res.uniqueMatch !== null) {
        commitPassage(selectedBook, selectedChapter, res.uniqueMatch);
      } else {
        setVerseQuery(res.sanitizedDigits);
      }
    }
  };

  const handleSmartInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const activeQuery =
      step === 'chapter' ? chapterQuery : step === 'verse' ? verseQuery : bookQuery;

    if (e.key === 'Backspace' && activeQuery === '' && step !== 'testament') {
      e.preventDefault();
      handleStepBack();
      return;
    }

    if (step === 'book' || step === 'testament') {
      if (e.key === 'ArrowDown' && filteredBooks.length > 0) {
        e.preventDefault();
        if (step === 'testament') setStep('book');
        setHighlightedBookIndex((idx) => Math.min(filteredBooks.length - 1, idx + 1));
        return;
      }
      if (e.key === 'ArrowUp' && filteredBooks.length > 0) {
        e.preventDefault();
        setHighlightedBookIndex((idx) => Math.max(0, idx - 1));
        return;
      }
      if (e.key === 'Enter' && filteredBooks.length > 0) {
        e.preventDefault();
        const chosen = filteredBooks[highlightedBookIndex] ?? filteredBooks[0];
        if (chosen) chooseBook(chosen);
        return;
      }
      return;
    }

    if (step === 'chapter' && selectedBook) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === ':') {
        if (chapterAuto.exactMatch !== null) {
          e.preventDefault();
          chooseChapter(chapterAuto.exactMatch);
        } else if (chapterAuto.matches.length > 0) {
          e.preventDefault();
          chooseChapter(chapterAuto.matches[0]);
        } else if (e.key === 'Enter' && chapterQuery === '') {
          e.preventDefault();
          chooseChapter(1);
        }
      }
      return;
    }

    if (step === 'verse' && selectedBook && selectedChapter) {
      if (e.key === 'Enter' || e.key === ' ') {
        if (verseAuto.exactMatch !== null) {
          e.preventDefault();
          commitPassage(selectedBook, selectedChapter, verseAuto.exactMatch);
        } else if (verseAuto.matches.length > 0) {
          e.preventDefault();
          commitPassage(selectedBook, selectedChapter, verseAuto.matches[0]);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const fallbackNum = Number(verseQuery) || 1;
          commitPassage(selectedBook, selectedChapter, Math.max(1, fallbackNum));
        }
      }
    }
  };

  // Live verse text preview on Step 4 (hovered verse -> exact match -> first prefix match -> verse 1)
  const previewVerseObj = useMemo<BibleVerseDisplayItem | null>(() => {
    if (verses.length === 0) return null;
    if (hoveredVerse !== null) {
      return verses.find((v) => v.verse === hoveredVerse) ?? null;
    }
    if (verseAuto.exactMatch !== null) {
      return verses.find((v) => v.verse === verseAuto.exactMatch) ?? null;
    }
    if (verseAuto.matches.length > 0) {
      return verses.find((v) => v.verse === verseAuto.matches[0]) ?? null;
    }
    return verses[0] ?? null;
  }, [verses, hoveredVerse, verseAuto]);

  if (!isOpen) return null;

  const activeInputValue =
    step === 'chapter' ? chapterQuery : step === 'verse' ? verseQuery : bookQuery;

  const activePlaceholder =
    step === 'chapter' && selectedBook
      ? `Digite o capítulo (1–${selectedBook.chapters})...`
      : step === 'verse' && selectedBook && selectedChapter
        ? maxVerse > 0
          ? `Digite o versículo (1–${maxVerse})...`
          : 'Digite o número do versículo...'
        : selectedTestament === 'AT'
          ? 'Digite o livro do Velho Testamento (ex: Gênesis, Salmos)...'
          : selectedTestament === 'NT'
            ? 'Digite o livro do Novo Testamento (ex: João, Romanos)...'
            : 'Notebook: digite o nome do livro (ex: João, Salmos, 1Co)...';

  const currentStepIndex =
    step === 'testament' ? 0 : step === 'book' ? 1 : step === 'chapter' ? 2 : 3;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca Rápida na Bíblia"
      data-testid="bible-quick-search-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#262E40] bg-[#0F131C] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#222938] bg-[#0B0E15] px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400">
              <Zap className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-white">
                  Busca Rápida na Bíblia
                </h2>
                <span className="rounded bg-[#1B2334] px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-blue-300">
                  {translationOpt.shortLabel}
                </span>
              </div>
              <p className="truncate text-[11px] text-[#8E9BB0]">
                Testamento → Livro → Capítulo → Versículo (ou digite direto no teclado)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida da Bíblia"
            className="rounded-md p-1.5 text-[#94A3B8] transition-colors hover:bg-[#1B2232] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 4-Step Breadcrumb Progress Bar */}
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[#1E2432] bg-[#0D1119] px-3.5 py-2 text-[11px]">
          {step !== 'testament' && (
            <button
              type="button"
              data-testid="quick-bible-back-btn"
              onClick={handleStepBack}
              aria-label="Voltar etapa anterior"
              className="mr-1 flex shrink-0 items-center gap-1 rounded-md border border-[#262E3F] bg-[#151B28] px-2 py-1 font-medium text-[#CBD5E1] transition-colors hover:border-[#3A4660] hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" />
              <span className="hidden sm:inline">Voltar</span>
            </button>
          )}

          {/* Step 1 Pill: Testamento */}
          <button
            type="button"
            data-testid="quick-bible-crumb-testament"
            onClick={() => {
              setSelectedTestament(null);
              setSelectedBook(null);
              setSelectedChapter(null);
              setBookQuery('');
              setChapterQuery('');
              setVerseQuery('');
              setStep('testament');
              focusDesktopInput();
            }}
            className={`shrink-0 rounded-md px-2 py-1 font-semibold transition-colors ${
              currentStepIndex === 0
                ? 'bg-blue-600 text-white'
                : 'bg-[#171E2E] text-blue-300 hover:bg-[#20293E]'
            }`}
          >
            {selectedTestament === 'AT'
              ? 'Velho Testamento'
              : selectedTestament === 'NT'
                ? 'Novo Testamento'
                : '1. Testamento'}
          </button>

          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#475569]" />

          {/* Step 2 Pill: Livro */}
          <button
            type="button"
            data-testid="quick-bible-crumb-book"
            disabled={currentStepIndex < 1 && !selectedBook}
            onClick={() => {
              setSelectedBook(null);
              setSelectedChapter(null);
              setBookQuery('');
              setChapterQuery('');
              setVerseQuery('');
              setStep('book');
              focusDesktopInput();
            }}
            className={`shrink-0 rounded-md px-2 py-1 font-semibold transition-colors ${
              currentStepIndex === 1
                ? 'bg-blue-600 text-white'
                : selectedBook
                  ? 'bg-[#171E2E] text-blue-300 hover:bg-[#20293E]'
                  : 'text-[#5B677E] disabled:cursor-default'
            }`}
          >
            {selectedBook ? selectedBook.name : '2. Livro'}
          </button>

          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#475569]" />

          {/* Step 3 Pill: Capítulo */}
          <button
            type="button"
            data-testid="quick-bible-crumb-chapter"
            disabled={!selectedBook}
            onClick={() => {
              if (!selectedBook) return;
              setSelectedChapter(null);
              setChapterQuery('');
              setVerseQuery('');
              setStep('chapter');
              focusDesktopInput();
            }}
            className={`shrink-0 rounded-md px-2 py-1 font-semibold transition-colors ${
              currentStepIndex === 2
                ? 'bg-blue-600 text-white'
                : selectedChapter
                  ? 'bg-[#171E2E] text-blue-300 hover:bg-[#20293E]'
                  : 'text-[#5B677E] disabled:cursor-default'
            }`}
          >
            {selectedChapter ? `Cap. ${selectedChapter}` : '3. Capítulo'}
          </button>

          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#475569]" />

          {/* Step 4 Pill: Versículo */}
          <span
            data-testid="quick-bible-crumb-verse"
            className={`shrink-0 rounded-md px-2 py-1 font-semibold ${
              currentStepIndex === 3 ? 'bg-blue-600 text-white' : 'text-[#5B677E]'
            }`}
          >
            4. Versículo
          </span>
        </div>

        {/* Notebook Smart Autocomplete Input Bar */}
        <div className="shrink-0 border-b border-[#1E2432] bg-[#111622] px-3.5 py-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-[#2C364D] bg-[#090C12] px-2.5 py-1.5 focus-within:border-blue-500">
            <Sparkles className="h-4 w-4 shrink-0 text-blue-400" />

            {/* Selected Context Chips inline inside the autocomplete bar */}
            {selectedBook && (
              <span className="shrink-0 rounded bg-blue-600/25 px-2 py-0.5 text-xs font-semibold text-blue-200 ring-1 ring-blue-500/40">
                {selectedBook.name}
              </span>
            )}
            {selectedChapter && (
              <span className="shrink-0 rounded bg-emerald-600/20 px-2 py-0.5 font-mono-tabular text-xs font-semibold text-emerald-200 ring-1 ring-emerald-500/40">
                Cap. {selectedChapter}
              </span>
            )}

            <input
              ref={inputRef}
              type="text"
              inputMode={step === 'chapter' || step === 'verse' ? 'numeric' : 'text'}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              data-testid="quick-bible-autocomplete-input"
              aria-label="Campo de busca rápida e auto complete da Bíblia"
              value={activeInputValue}
              onChange={(e) => handleSmartInputChange(e.target.value)}
              onKeyDown={handleSmartInputKeyDown}
              placeholder={activePlaceholder}
              className="min-w-0 flex-1 bg-transparent py-0.5 text-sm text-white placeholder-[#64748B] focus:outline-none"
            />

            {loadingVerses && step === 'verse' && (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-400" />
            )}

            {activeInputValue && (
              <button
                type="button"
                onClick={() => {
                  if (step === 'chapter') setChapterQuery('');
                  else if (step === 'verse') setVerseQuery('');
                  else setBookQuery('');
                  focusDesktopInput();
                }}
                aria-label="Limpar campo"
                className="rounded p-0.5 text-[#64748B] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Live autocomplete feedback line */}
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
            {rangeHint ? (
              <span className="font-medium text-amber-300">{rangeHint}</span>
            ) : step === 'chapter' && selectedBook ? (
              <span className="text-[#8E9BB0]">
                {chapterQuery
                  ? `${chapterAuto.matches.length} opção(ões) começando com "${chapterQuery}" — Enter ou Espaço confirma Cap. ${chapterAuto.exactMatch ?? chapterAuto.matches[0]}`
                  : `Auto complete ativo: ao restar 1 capítulo único (1–${selectedBook.chapters}), avança automaticamente.`}
              </span>
            ) : step === 'verse' && selectedBook && selectedChapter ? (
              <span className="text-[#8E9BB0]">
                {verseQuery && maxVerse > 0
                  ? `${verseAuto.matches.length} versículo(s) começando com "${verseQuery}" — Enter confirma v.${verseAuto.exactMatch ?? verseAuto.matches[0]}`
                  : maxVerse > 0
                    ? `Auto complete ativo: digite o versículo (1–${maxVerse}) ou toque no número abaixo.`
                    : 'Carregando versículos do capítulo...'}
              </span>
            ) : (
              <span className="text-[#8E9BB0]">
                Auto complete: comece a digitar o livro — quando restar apenas 1 opção, ele seleciona sozinho.
              </span>
            )}
          </div>
        </div>

        {/* Step Content Area */}
        <div className="min-h-[260px] flex-1 overflow-y-auto p-3.5 sm:p-4">
          {/* STEP 1: TESTAMENTO */}
          {step === 'testament' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="quick-bible-testament-AT"
                  onClick={() => chooseTestament('AT')}
                  className="group flex flex-col items-start justify-between rounded-xl border border-amber-500/30 bg-gradient-to-br from-[#1B1710] to-[#11141C] p-5 text-left transition-all hover:border-amber-400/70 hover:bg-[#1F1A12] active:scale-[0.99]"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-amber-300">
                      AT · 39 LIVROS
                    </span>
                    <ChevronRight className="h-4 w-4 text-amber-400/70 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-300" />
                  </div>
                  <div className="mt-4">
                    <h3 className="text-lg font-bold text-white">Velho Testamento</h3>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Gênesis, Salmos, Provérbios, Isaías até Malaquias
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="quick-bible-testament-NT"
                  onClick={() => chooseTestament('NT')}
                  className="group flex flex-col items-start justify-between rounded-xl border border-blue-500/35 bg-gradient-to-br from-[#10182B] to-[#11141C] p-5 text-left transition-all hover:border-blue-400/75 hover:bg-[#142038] active:scale-[0.99]"
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="rounded-md bg-blue-500/15 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-blue-300">
                      NT · 27 LIVROS
                    </span>
                    <ChevronRight className="h-4 w-4 text-blue-400/70 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-300" />
                  </div>
                  <div className="mt-4">
                    <h3 className="text-lg font-bold text-white">Novo Testamento</h3>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Mateus, João, Atos, Romanos até Apocalipse
                    </p>
                  </div>
                </button>
              </div>

              <div className="rounded-lg border border-[#1E2432] bg-[#0B0E15] px-3.5 py-2.5 text-xs text-[#8E9BB0]">
                <strong className="text-[#CBD5E1]">Dica rápida no notebook:</strong> você nem precisa
                clicar no testamento — comece a digitar direto (ex:{' '}
                <span className="font-mono-tabular text-blue-300">joa</span> →{' '}
                <span className="font-mono-tabular text-emerald-300">3</span> →{' '}
                <span className="font-mono-tabular text-white">16</span>) e o versículo vai pro ar
                automaticamente.
              </div>
            </div>
          )}

          {/* STEP 2: LIVRO */}
          {step === 'book' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-lg border border-[#232936] bg-[#0B0E15] p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      { id: null, label: 'Todos (66)' },
                      { id: 'AT', label: 'Velho (39)' },
                      { id: 'NT', label: 'Novo (27)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={String(opt.id)}
                      type="button"
                      onClick={() => {
                        setSelectedTestament(opt.id);
                        focusDesktopInput();
                      }}
                      className={`rounded-md px-2.5 py-1 transition-colors ${
                        selectedTestament === opt.id
                          ? 'bg-[#222B3F] text-white'
                          : 'text-[#8E9BB0] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono-tabular text-[11px] text-[#7C889F]">
                  {filteredBooks.length} {filteredBooks.length === 1 ? 'livro' : 'livros'}
                </span>
              </div>

              {filteredBooks.length === 0 ? (
                <div className="flex h-36 flex-col items-center justify-center rounded-lg border border-[#1E2432] bg-[#0B0E15] text-center">
                  <p className="text-xs font-medium text-[#CBD5E1]">
                    Nenhum livro encontrado para &ldquo;{bookQuery}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setBookQuery('');
                      setSelectedTestament(null);
                      focusDesktopInput();
                    }}
                    className="mt-2 text-xs font-semibold text-blue-400 hover:text-blue-300"
                  >
                    Mostrar todos os 66 livros
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4">
                  {filteredBooks.map((book, idx) => {
                    const isHighlighted = bookQuery.trim().length > 0 && idx === highlightedBookIndex;
                    return (
                      <button
                        key={book.id}
                        type="button"
                        data-testid={`quick-bible-book-${book.id}`}
                        onClick={() => chooseBook(book)}
                        className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                          isHighlighted
                            ? 'border-blue-500 bg-blue-600/25 font-semibold text-white ring-1 ring-blue-500/50'
                            : 'border-[#202736] bg-[#141925] text-[#E2E8F0] hover:border-blue-500/55 hover:bg-[#1A2233] hover:text-white'
                        }`}
                      >
                        <span className="truncate font-medium">{book.name}</span>
                        <span className="shrink-0 font-mono-tabular text-[10px] text-[#64748B]">
                          {book.chapters}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP 3: CAPÍTULO */}
          {step === 'chapter' && selectedBook && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-blue-400" />
                  <h3 className="text-xs font-semibold text-white">
                    Escolha o capítulo de {selectedBook.name}
                  </h3>
                </div>
                <span className="font-mono-tabular text-[11px] text-[#7C889F]">
                  1 até {selectedBook.chapters}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 md:grid-cols-10">
                {Array.from({ length: selectedBook.chapters }, (_, i) => i + 1).map((ch) => {
                  const hasFilter = chapterQuery.length > 0;
                  const isMatch = !hasFilter || chapterAuto.matches.includes(ch);
                  const isExact = hasFilter && chapterAuto.exactMatch === ch;
                  return (
                    <button
                      key={ch}
                      type="button"
                      data-testid={`quick-bible-chapter-${ch}`}
                      onClick={() => chooseChapter(ch)}
                      className={`rounded-lg border py-2 font-mono-tabular text-xs font-semibold transition-all ${
                        isExact
                          ? 'border-blue-400 bg-blue-600 text-white ring-2 ring-blue-500/40'
                          : isMatch && hasFilter
                            ? 'border-blue-500/50 bg-blue-600/20 text-white hover:bg-blue-600/35'
                            : isMatch
                              ? 'border-[#222938] bg-[#141925] text-[#E2E8F0] hover:border-blue-500/60 hover:bg-[#1C2436] hover:text-white'
                              : 'border-[#181D28] bg-[#0C0F16] text-[#475569] opacity-40 hover:opacity-80'
                      }`}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: VERSÍCULO */}
          {step === 'verse' && selectedBook && selectedChapter && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-semibold text-white">
                    Escolha o versículo de {selectedBook.name} {selectedChapter}
                  </h3>
                </div>
                {verses.length > 0 && (
                  <span className="font-mono-tabular text-[11px] text-[#7C889F]">
                    {verses.length} versículos
                  </span>
                )}
              </div>

              {loadingVerses ? (
                <div className="flex h-36 flex-col items-center justify-center gap-2 rounded-lg border border-[#1E2432] bg-[#0B0E15] text-xs text-[#94A3B8]">
                  <Loader2 className="h-5 w-5 animate-spin text-blue-400" />
                  <span>
                    Carregando {selectedBook.name} {selectedChapter} ({translationOpt.shortLabel})...
                  </span>
                  {verseQuery && (
                    <span className="text-[11px] text-blue-300">
                      Versículo digitado: <strong className="font-mono-tabular">{verseQuery}</strong> (vai abrir assim que carregar)
                    </span>
                  )}
                </div>
              ) : verses.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-5 text-center">
                  <WifiOff className="h-5 w-5 text-amber-300" />
                  <p className="text-xs font-medium text-amber-100">
                    {verseError ?? 'Capítulo não carregado no momento.'}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      commitPassage(
                        selectedBook,
                        selectedChapter,
                        Math.max(1, Number(verseQuery) || 1),
                      )
                    }
                    className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    Abrir {selectedBook.name} {selectedChapter}
                    {verseQuery ? `:${verseQuery}` : ''} mesmo assim
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 md:grid-cols-10">
                    {verses.map((v) => {
                      const hasFilter = verseQuery.length > 0;
                      const isMatch = !hasFilter || verseAuto.matches.includes(v.verse);
                      const isExact = hasFilter && verseAuto.exactMatch === v.verse;
                      return (
                        <button
                          key={v.verse}
                          type="button"
                          data-testid={`quick-bible-verse-${v.verse}`}
                          onMouseEnter={() => setHoveredVerse(v.verse)}
                          onMouseLeave={() => setHoveredVerse(null)}
                          onClick={() => commitPassage(selectedBook, selectedChapter, v.verse)}
                          className={`rounded-lg border py-2 font-mono-tabular text-xs font-semibold transition-all ${
                            isExact
                              ? 'border-emerald-400 bg-emerald-600 text-white ring-2 ring-emerald-500/40'
                              : isMatch && hasFilter
                                ? 'border-emerald-500/55 bg-emerald-600/20 text-white hover:bg-emerald-600/35'
                                : isMatch
                                  ? 'border-[#222938] bg-[#141925] text-[#E2E8F0] hover:border-emerald-500/60 hover:bg-[#192825] hover:text-white'
                                  : 'border-[#181D28] bg-[#0C0F16] text-[#475569] opacity-40 hover:opacity-80'
                          }`}
                        >
                          {v.verse}
                        </button>
                      );
                    })}
                  </div>

                  {/* Live Text Preview of Highlighted/Hovered Verse */}
                  {previewVerseObj && (
                    <div
                      data-testid="quick-bible-verse-preview"
                      className="rounded-lg border border-[#232D42] bg-[#0B0E15] p-3"
                    >
                      <div className="mb-1 flex items-center justify-between text-[11px]">
                        <span className="font-mono-tabular font-bold text-blue-300">
                          {selectedBook.name} {selectedChapter}:{previewVerseObj.verse} ·{' '}
                          {translationOpt.shortLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#7C889F]">
                          <CornerDownLeft className="h-3 w-3" />
                          Enter para {autoProject ? 'projetar ao vivo' : 'abrir'}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#E2E8F0]">
                        {previewVerseObj.text}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#222938] bg-[#0B0E15] px-4 py-2.5 text-[11px]">
          <label className="flex cursor-pointer items-center gap-2 font-medium text-[#CBD5E1]">
            <input
              type="checkbox"
              data-testid="quick-bible-autoproject-toggle"
              checked={autoProject}
              onChange={(e) => setAutoProject(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#334155] accent-blue-500"
            />
            <Radio className="h-3.5 w-3.5 text-red-400" />
            <span>Projetar ao vivo ao selecionar o versículo</span>
          </label>

          <div className="hidden sm:flex items-center gap-2 text-[#64748B]">
            <span>Backspace voltar</span>
            <span aria-hidden="true">·</span>
            <span>Enter confirmar</span>
            <span aria-hidden="true">·</span>
            <span>Esc fechar</span>
          </div>
        </div>
      </div>
    </div>
  );
}
