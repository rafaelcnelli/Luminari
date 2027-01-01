import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Filter,
  Loader2,
  Music2,
  Play,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildExternalLyricsSites,
  cleanLyricsText,
  fetchLyricsForResult,
  formatDurationMmSs,
  normalizeSearchKey,
  searchSongsOnline,
  type SearchSongResult,
} from '../utils/lyricsSearch';
import { parseLyricsToSlides } from '../utils/slideParser';

type ModalTab = 'online' | 'paste';

interface SongSearchModalProps {
  isOpen: boolean;
  existingTitles: string[];
  onClose: () => void;
  onImportSong: (payload: {
    title: string;
    lyrics: string;
    projectImmediately: boolean;
  }) => void;
}

const EXAMPLE_QUERIES = [
  'Bondade de Deus',
  'Porque Ele Vive',
  'Oceanos',
  'Todavia Me Alegrarei',
];

export function SongSearchModal({
  isOpen,
  existingTitles,
  onClose,
  onImportSong,
}: SongSearchModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('online');

  // Online search state
  const [query, setQuery] = useState('');
  const [lastSearchedQuery, setLastSearchedQuery] = useState('');
  const [onlyChristian, setOnlyChristian] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [allResults, setAllResults] = useState<SearchSongResult[]>([]);
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);

  // Selected result lyrics loading/editing state
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [lyricsError, setLyricsError] = useState<string | null>(null);
  const [onlineRawLyrics, setOnlineRawLyrics] = useState('');
  const [onlineRemoveChords, setOnlineRemoveChords] = useState(false);
  const [onlineRemoveTags, setOnlineRemoveTags] = useState(true);
  const [onlineLinesPerSlide, setOnlineLinesPerSlide] = useState<0 | 2 | 4>(0);

  // Paste lyrics/chords tab state
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteArtist, setPasteArtist] = useState('');
  const [pasteRawText, setPasteRawText] = useState('');
  const [pasteRemoveChords, setPasteRemoveChords] = useState(true);
  const [pasteRemoveTags, setPasteRemoveTags] = useState(true);
  const [pasteLinesPerSlide, setPasteLinesPerSlide] = useState<0 | 2 | 4>(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const lyricsAbortRef = useRef<AbortController | null>(null);

  const existingTitleKeys = useMemo(
    () => new Set(existingTitles.map((t) => normalizeSearchKey(t))),
    [existingTitles],
  );

  const results = useMemo(
    () => (onlyChristian ? allResults.filter((item) => item.isChristian) : allResults),
    [allResults, onlyChristian],
  );

  const hiddenNonChristianCount = useMemo(
    () => (onlyChristian ? allResults.filter((item) => !item.isChristian).length : 0),
    [allResults, onlyChristian],
  );

  const selectedResult = useMemo(
    () => results.find((r) => r.id === selectedResultId) ?? null,
    [results, selectedResultId],
  );

  const externalSites = useMemo(
    () =>
      buildExternalLyricsSites(
        query || lastSearchedQuery || selectedResult?.title || '',
        onlyChristian,
      ),
    [query, lastSearchedQuery, selectedResult?.title, onlyChristian],
  );

  const processedOnlineLyrics = useMemo(() => {
    if (!onlineRawLyrics.trim()) return '';
    return cleanLyricsText(onlineRawLyrics, {
      removeChords: onlineRemoveChords,
      removeSectionTags: onlineRemoveTags,
      maxLinesPerSlide: onlineLinesPerSlide,
    });
  }, [onlineRawLyrics, onlineRemoveChords, onlineRemoveTags, onlineLinesPerSlide]);

  const onlineSlides = useMemo(
    () => parseLyricsToSlides(processedOnlineLyrics, 'double-newline'),
    [processedOnlineLyrics],
  );

  const processedPasteLyrics = useMemo(() => {
    if (!pasteRawText.trim()) return '';
    return cleanLyricsText(pasteRawText, {
      removeChords: pasteRemoveChords,
      removeSectionTags: pasteRemoveTags,
      maxLinesPerSlide: pasteLinesPerSlide,
    });
  }, [pasteRawText, pasteRemoveChords, pasteRemoveTags, pasteLinesPerSlide]);

  const pasteSlides = useMemo(
    () => parseLyricsToSlides(processedPasteLyrics, 'double-newline'),
    [processedPasteLyrics],
  );

  // Focus input on open and close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      if (activeTab === 'online') {
        searchInputRef.current?.focus();
      }
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, activeTab, onClose]);

  // Abort pending requests on unmount/close
  useEffect(() => {
    if (!isOpen) {
      searchAbortRef.current?.abort();
      lyricsAbortRef.current?.abort();
    }
  }, [isOpen]);

  const handleSelectResult = async (item: SearchSongResult) => {
    setSelectedResultId(item.id);
    setLyricsError(null);
    lyricsAbortRef.current?.abort();

    if (item.lyrics && item.lyrics.trim().length > 0) {
      setIsLoadingLyrics(false);
      setOnlineRawLyrics(item.lyrics.trim());
      return;
    }

    const controller = new AbortController();
    lyricsAbortRef.current = controller;
    setIsLoadingLyrics(true);
    setOnlineRawLyrics('');

    const fetched = await fetchLyricsForResult(item, controller.signal);
    if (controller.signal.aborted) return;

    setIsLoadingLyrics(false);
    if (fetched.lyrics) {
      setOnlineRawLyrics(fetched.lyrics);
      // Cache fetched lyrics in local results array
      setAllResults((prev) =>
        prev.map((r) =>
          r.id === item.id
            ? { ...r, lyrics: fetched.lyrics, hasInlineLyrics: true, source: fetched.source }
            : r,
        ),
      );
    } else if (fetched.error) {
      setLyricsError(fetched.error);
    }
  };

  const runSearch = async (rawTerm: string, overrideChristian?: boolean) => {
    const term = rawTerm.trim();
    if (!term) return;
    const useChristian = overrideChristian ?? onlyChristian;

    searchAbortRef.current?.abort();
    lyricsAbortRef.current?.abort();

    const controller = new AbortController();
    searchAbortRef.current = controller;

    setQuery(term);
    setLastSearchedQuery(term);
    setIsSearching(true);
    setSearchError(null);
    setLyricsError(null);
    setAllResults([]);
    setSelectedResultId(null);
    setOnlineRawLyrics('');

    try {
      const response = await searchSongsOnline(term, controller.signal, {
        onlyChristian: useChristian,
      });
      if (controller.signal.aborted) return;

      setIsSearching(false);
      if (response.hadNetworkError) {
        setSearchError(
          response.errorMessage ?? 'Erro ao buscar músicas online. Tente novamente.',
        );
        return;
      }

      setAllResults(response.allResults);
      const visible = useChristian
        ? response.allResults.filter((r) => r.isChristian)
        : response.allResults;
      if (visible.length > 0) {
        void handleSelectResult(visible[0]);
      }
    } catch {
      if (controller.signal.aborted) return;
      setIsSearching(false);
      setSearchError(
        'Não foi possível completar a busca online. Verifique sua internet ou use os sites brasileiros abaixo.',
      );
    }
  };

  const handleToggleChristianFilter = () => {
    const next = !onlyChristian;
    setOnlyChristian(next);
    if (allResults.length > 0) {
      const nextVisible = next ? allResults.filter((r) => r.isChristian) : allResults;
      if (!nextVisible.some((r) => r.id === selectedResultId)) {
        if (nextVisible.length > 0) {
          void handleSelectResult(nextVisible[0]);
        } else {
          setSelectedResultId(null);
          setOnlineRawLyrics('');
        }
      }
    }
  };

  const handleImportOnline = (projectImmediately: boolean) => {
    if (!selectedResult || !processedOnlineLyrics.trim()) return;
    onImportSong({
      title: selectedResult.title,
      lyrics: processedOnlineLyrics,
      projectImmediately,
    });
    onClose();
  };

  const handleImportPaste = (projectImmediately: boolean) => {
    const lyrics = processedPasteLyrics.trim();
    if (!lyrics) return;
    const fallbackTitle = pasteSlides[0]?.split('\n')[0]?.slice(0, 48).trim() || 'Nova Música';
    const title = pasteTitle.trim() || fallbackTitle;
    onImportSong({
      title,
      lyrics,
      projectImmediately,
    });
    onClose();
  };

  const handleOpenPasteWithSelected = () => {
    if (selectedResult) {
      setPasteTitle(selectedResult.title);
      setPasteArtist(selectedResult.artist);
    }
    setActiveTab('paste');
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="song-search-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex h-[min(88vh,780px)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#2A3244] bg-[#11141B] text-[#F1F5F9] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#232936] px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Search className="h-4 w-4 text-blue-400" />
              <h2 id="song-search-modal-title" className="text-sm font-semibold text-white">
                Buscar Música (Letras e Cifras)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#8E9BB0]">
              Pesquise por título, cantor ou trecho da letra, ou cole direto do Letras.mus.br e Cifra Club com limpeza automática de acordes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca de músicas"
            className="rounded-md p-1.5 text-[#94A3B8] transition-colors hover:bg-[#1E2534] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div
          role="tablist"
          aria-label="Modo de importação de música"
          className="flex items-center gap-1 border-b border-[#232936] bg-[#0D1017] px-5 py-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'online'}
            onClick={() => setActiveTab('online')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'online'
                ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                : 'text-[#94A3B8] border border-transparent hover:bg-[#181D29] hover:text-white'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            <span>Pesquisar Online</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'paste'}
            onClick={() => setActiveTab('paste')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'paste'
                ? 'bg-purple-600/20 text-purple-200 border border-purple-500/40'
                : 'text-[#94A3B8] border border-transparent hover:bg-[#181D29] hover:text-white'
            }`}
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            <span>Colar Letra ou Cifra</span>
          </button>
        </div>

        {/* Content */}
        {activeTab === 'online' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {/* Search bar & Brazilian sites quick strip */}
            <div className="border-b border-[#232936] bg-[#131722] px-5 py-3 space-y-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(query);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Digite o título, cantor/banda ou trecho da letra..."
                    aria-label="Pesquisar música por título, cantor ou trecho da letra"
                    className="w-full rounded-lg border border-[#2C3548] bg-[#0B0E14] py-2 pl-9 pr-8 text-sm text-white placeholder:text-[#64748B] focus:border-blue-500 focus:outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Limpar pesquisa"
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={!query.trim() || isSearching}
                  className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                >
                  {isSearching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  <span>{isSearching ? 'Buscando...' : 'Buscar'}</span>
                </button>
              </form>

              {/* Filter toggle & Direct Brazilian site links */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#7C889F] mr-1">Buscar direto em:</span>
                  {externalSites.map((site) => (
                    <a
                      key={site.id}
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={site.description}
                      className="inline-flex items-center gap-1 rounded border border-[#283144] bg-[#0E121A] px-2 py-0.5 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-blue-500/50 hover:bg-[#192030] hover:text-white"
                    >
                      <span>{site.name}</span>
                      <ExternalLink className="h-2.5 w-2.5 text-[#64748B]" />
                    </a>
                  ))}
                </div>

                <button
                  type="button"
                  aria-pressed={onlyChristian}
                  onClick={handleToggleChristianFilter}
                  title="Prioriza e filtra músicas cristãs, gospel, evangélicas e louvores"
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    onlyChristian
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                      : 'border-[#2C3548] bg-[#0E121A] text-[#94A3B8] hover:border-[#3E4B66] hover:text-white'
                  }`}
                >
                  <Filter className="h-3 w-3" />
                  <span>{onlyChristian ? 'Filtro: Cristã / Gospel' : 'Todas as músicas'}</span>
                </button>
              </div>
            </div>

            {/* Split panes: Results List + Live Lyrics Preview */}
            <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
              {/* Left pane: Search results */}
              <div className="flex min-h-0 flex-col border-b border-[#232936] md:border-b-0 md:border-r bg-[#0E1118]">
                <div className="flex items-center justify-between gap-2 border-b border-[#1E2432] px-4 py-2">
                  <span className="text-[11px] font-medium text-[#8E9BB0]">
                    {lastSearchedQuery
                      ? `${results.length} ${results.length === 1 ? 'resultado' : 'resultados'}${
                          onlyChristian ? ' gospel' : ''
                        }`
                      : 'Catálogo filtrado: Cristã / Gospel'}
                  </span>
                  {onlyChristian && hiddenNonChristianCount > 0 && (
                    <button
                      type="button"
                      onClick={handleToggleChristianFilter}
                      className="text-[10px] font-medium text-blue-400 hover:text-blue-300 underline-offset-2 hover:underline whitespace-nowrap"
                    >
                      +{hiddenNonChristianCount} ocultas
                    </button>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {isSearching ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
                      <p className="mt-2.5 text-xs text-[#94A3B8]">
                        Pesquisando letras online...
                      </p>
                    </div>
                  ) : searchError ? (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3.5 text-xs text-amber-200 space-y-2">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                        <p className="leading-relaxed">{searchError}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('paste')}
                        className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-100 hover:bg-amber-500/20"
                      >
                        <ClipboardPaste className="h-3 w-3" />
                        <span>Ir para Colar Letra ou Cifra</span>
                      </button>
                    </div>
                  ) : !lastSearchedQuery ? (
                    <div className="px-2 py-6 text-center space-y-3">
                      <Music2 className="mx-auto h-7 w-7 text-[#4B5568]" />
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-[#CBD5E1]">
                          Encontre letras prontas para o telão
                        </p>
                        <p className="text-[11px] leading-relaxed text-[#7C889F]">
                          Busque pelo nome da música, cantor ou parte da letra. Para cifras do Cifra Club ou Letras.mus.br, use os links acima e cole na outra aba.
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                        {EXAMPLE_QUERIES.map((example) => (
                          <button
                            key={example}
                            type="button"
                            onClick={() => void runSearch(example)}
                            className="rounded border border-[#283144] bg-[#141925] px-2 py-1 text-[11px] text-[#CBD5E1] transition-colors hover:border-blue-500/50 hover:text-white"
                          >
                            {example}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : results.length === 0 ? (
                    <div className="px-3 py-8 text-center space-y-2.5">
                      <p className="text-xs font-medium text-[#CBD5E1]">
                        {onlyChristian
                          ? `Nenhum louvor ou música cristã encontrado para “${lastSearchedQuery}”`
                          : `Nenhuma música encontrada para “${lastSearchedQuery}”`}
                      </p>
                      {onlyChristian && hiddenNonChristianCount > 0 ? (
                        <button
                          type="button"
                          onClick={handleToggleChristianFilter}
                          className="inline-flex items-center gap-1.5 rounded-md border border-blue-500/40 bg-blue-500/15 px-3 py-1.5 text-xs font-medium text-blue-200 hover:bg-blue-500/25"
                        >
                          <Filter className="h-3.5 w-3.5" />
                          <span>Mostrar todos os {allResults.length} resultados</span>
                        </button>
                      ) : (
                        <p className="text-[11px] leading-relaxed text-[#7C889F]">
                          Abra no <strong>Letras.mus.br</strong>, <strong>Cifra Club</strong> ou <strong>Vagalume</strong> usando os botões acima, copie o texto e cole na aba ao lado.
                        </p>
                      )}
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setPasteTitle(lastSearchedQuery);
                            setActiveTab('paste');
                          }}
                          className="inline-flex items-center gap-1.5 rounded-md border border-purple-500/40 bg-purple-500/15 px-3 py-1.5 text-xs font-medium text-purple-200 hover:bg-purple-500/25"
                        >
                          <ClipboardPaste className="h-3.5 w-3.5" />
                          <span>Colar letra manualmente</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    results.map((item) => {
                      const isSelected = item.id === selectedResultId;
                      const alreadyAdded = existingTitleKeys.has(normalizeSearchKey(item.title));
                      const duration = formatDurationMmSs(item.durationSec);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void handleSelectResult(item)}
                          className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                            isSelected
                              ? 'border-blue-500/60 bg-blue-600/15'
                              : 'border-transparent bg-transparent hover:border-[#232936] hover:bg-[#161B26]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[13px] font-semibold text-white leading-snug line-clamp-1">
                              {item.title}
                            </span>
                            {duration && (
                              <span className="font-mono-tabular text-[10px] text-[#7C889F] shrink-0 mt-0.5">
                                {duration}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#94A3B8] truncate">{item.artist}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span className="rounded bg-[#1B2230] px-1.5 py-0.5 text-[#8E9BB0] uppercase tracking-wide">
                              {item.source}
                            </span>
                            {item.isChristian && (
                              <span className="rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-emerald-300 font-medium">
                                Gospel
                              </span>
                            )}
                            {item.hasInlineLyrics && (
                              <span className="inline-flex items-center gap-0.5 text-emerald-400">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                Letra pronta
                              </span>
                            )}
                            {alreadyAdded && (
                              <span className="text-amber-300">· Já no setlist</span>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right pane: Selected Lyrics Preview & Import */}
              <div className="flex min-h-0 flex-col bg-[#11141B]">
                {selectedResult ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232936] px-4 py-2.5">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-white">
                          {selectedResult.title}
                        </h3>
                        <p className="truncate text-xs text-[#8E9BB0]">
                          {selectedResult.artist}
                          {selectedResult.album ? ` · ${selectedResult.album}` : ''}
                        </p>
                      </div>
                      <span className="font-mono-tabular rounded border border-[#2A3244] bg-[#0D1017] px-2 py-0.5 text-[11px] text-[#CBD5E1]">
                        {onlineSlides.length} {onlineSlides.length === 1 ? 'slide' : 'slides'}
                      </span>
                    </div>

                    {/* Formatting Controls */}
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[#232936] bg-[#0E121A] px-4 py-2 text-[11px] text-[#CBD5E1]">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={onlineRemoveTags}
                            onChange={(e) => setOnlineRemoveTags(e.target.checked)}
                            className="h-3.5 w-3.5 rounded accent-blue-600"
                          />
                          <span>Limpar marcações</span>
                        </label>
                        <label className="flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={onlineRemoveChords}
                            onChange={(e) => setOnlineRemoveChords(e.target.checked)}
                            className="h-3.5 w-3.5 rounded accent-blue-600"
                          />
                          <span>Remover cifras</span>
                        </label>
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="text-[#7C889F] mr-1">Slides:</span>
                        {(
                          [
                            { value: 0, label: 'Estrofes' },
                            { value: 2, label: '2 linhas' },
                            { value: 4, label: '4 linhas' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setOnlineLinesPerSlide(opt.value)}
                            className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                              onlineLinesPerSlide === opt.value
                                ? 'bg-blue-600/25 text-blue-200 border border-blue-500/40'
                                : 'text-[#8E9BB0] border border-[#283144] hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Editable Lyrics Preview */}
                    <div className="flex-1 min-h-0 overflow-hidden p-4 flex flex-col">
                      {isLoadingLyrics ? (
                        <div className="flex flex-1 flex-col items-center justify-center text-center">
                          <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
                          <p className="mt-2.5 text-xs text-[#94A3B8]">
                            Carregando letra completa...
                          </p>
                        </div>
                      ) : lyricsError && !onlineRawLyrics ? (
                        <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#2E384D] bg-[#0D1017] p-6 text-center space-y-3">
                          <AlertCircle className="h-6 w-6 text-amber-400" />
                          <p className="max-w-md text-xs leading-relaxed text-[#CBD5E1]">
                            {lyricsError}
                          </p>
                          <div className="flex flex-wrap justify-center gap-2">
                            {buildExternalLyricsSites(
                              `${selectedResult.title} ${selectedResult.artist}`,
                              onlyChristian,
                            )
                              .slice(0, 3)
                              .map((site) => (
                                <a
                                  key={site.id}
                                  href={site.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-[#323D54] bg-[#161B26] px-2.5 py-1 text-xs text-[#E2E8F0] hover:border-blue-500 hover:text-white"
                                >
                                  <span>{site.name}</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ))}
                            <button
                              type="button"
                              onClick={handleOpenPasteWithSelected}
                              className="inline-flex items-center gap-1.5 rounded-md bg-purple-600/25 border border-purple-500/40 px-2.5 py-1 text-xs font-medium text-purple-200 hover:bg-purple-600/35"
                            >
                              <ClipboardPaste className="h-3.5 w-3.5" />
                              <span>Colar Letra / Cifra</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <textarea
                          value={onlineRawLyrics}
                          onChange={(e) => setOnlineRawLyrics(e.target.value)}
                          aria-label="Letra encontrada para edição antes de importar"
                          placeholder="A letra aparecerá aqui. Separe os slides com uma linha em branco."
                          className="h-full w-full resize-none rounded-lg border border-[#252D3D] bg-[#0B0E14] p-3.5 font-sans text-sm leading-relaxed text-[#E2E8F0] focus:border-blue-500 focus:outline-none"
                        />
                      )}
                    </div>

                    {/* Footer Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#232936] bg-[#0D1017] px-4 py-3">
                      <span className="text-[11px] text-[#7C889F]">
                        Linhas em branco separam os slides automaticamente.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!processedOnlineLyrics.trim() || isLoadingLyrics}
                          onClick={() => handleImportOnline(false)}
                          className="flex items-center gap-1.5 rounded-md border border-[#323D54] bg-[#181D29] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#4B5A78] hover:text-white disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Adicionar ao Setlist</span>
                        </button>
                        <button
                          type="button"
                          disabled={!processedOnlineLyrics.trim() || isLoadingLyrics}
                          onClick={() => handleImportOnline(true)}
                          className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-40"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Adicionar e Projetar</span>
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                    <Music2 className="h-8 w-8 text-[#3E485C]" />
                    <p className="mt-3 text-sm font-medium text-[#CBD5E1]">
                      Selecione uma música para ver a letra
                    </p>
                    <p className="mt-1 max-w-sm text-xs text-[#7C889F]">
                      Você pode editar o texto, dividir automaticamente em 2 ou 4 linhas e enviar direto ao setlist ou ao telão.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* TAB 2: Smart Paste Lyrics or Chords (Cifra Club / Letras.mus.br) */
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-2">
              {/* Left pane: Raw Paste Input */}
              <div className="flex min-h-0 flex-col border-b border-[#232936] md:border-b-0 md:border-r p-4 gap-3 bg-[#0E1118]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="paste-song-title"
                      className="mb-1 block text-[11px] font-medium text-[#94A3B8]"
                    >
                      Título da música
                    </label>
                    <input
                      id="paste-song-title"
                      type="text"
                      value={pasteTitle}
                      onChange={(e) => setPasteTitle(e.target.value)}
                      placeholder="Ex: Bondade de Deus"
                      className="w-full rounded-md border border-[#2C3548] bg-[#0B0E14] px-3 py-1.5 text-xs text-white placeholder:text-[#64748B] focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="paste-song-artist"
                      className="mb-1 block text-[11px] font-medium text-[#94A3B8]"
                    >
                      Cantor / Banda (opcional)
                    </label>
                    <input
                      id="paste-song-artist"
                      type="text"
                      value={pasteArtist}
                      onChange={(e) => setPasteArtist(e.target.value)}
                      placeholder="Ex: Isaías Saad"
                      className="w-full rounded-md border border-[#2C3548] bg-[#0B0E14] px-3 py-1.5 text-xs text-white placeholder:text-[#64748B] focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Quick external search links */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#7C889F]">Copiar de:</span>
                  {buildExternalLyricsSites(
                    [pasteTitle, pasteArtist].filter(Boolean).join(' '),
                    onlyChristian,
                  )
                    .slice(0, 3)
                    .map((site) => (
                      <a
                        key={site.id}
                        href={site.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-[#283144] bg-[#141925] px-2 py-0.5 text-[11px] text-[#CBD5E1] hover:border-purple-500/50 hover:text-white"
                      >
                        <span>{site.name}</span>
                        <ExternalLink className="h-2.5 w-2.5 text-[#64748B]" />
                      </a>
                    ))}
                </div>

                {/* Smart cleanup options */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#232936] bg-[#131722] px-3 py-2 text-[11px] text-[#CBD5E1]">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={pasteRemoveChords}
                        onChange={(e) => setPasteRemoveChords(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-purple-500"
                      />
                      <span>Remover cifras (acordes)</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={pasteRemoveTags}
                        onChange={(e) => setPasteRemoveTags(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-purple-500"
                      />
                      <span>Limpar [Refrão] / Tom</span>
                    </label>
                  </div>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { value: 0, label: 'Estrofes' },
                        { value: 2, label: '2L' },
                        { value: 4, label: '4L' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPasteLinesPerSlide(opt.value)}
                        className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          pasteLinesPerSlide === opt.value
                            ? 'bg-purple-600/25 text-purple-200 border border-purple-500/40'
                            : 'text-[#8E9BB0] border border-[#283144] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <textarea
                  value={pasteRawText}
                  onChange={(e) => setPasteRawText(e.target.value)}
                  aria-label="Cole aqui a letra ou cifra"
                  placeholder={
                    'Cole aqui a letra ou cifra copiada do Cifra Club, Letras.mus.br ou Vagalume...\n\nExemplo:\nTom: G\n[Refrão]\nG        D/F#      Em7\nPorque Ele vive, posso crer no amanhã\nC9              D\nPorque Ele vive, temor não há'
                  }
                  className="min-h-0 flex-1 resize-none rounded-lg border border-[#252D3D] bg-[#0B0E14] p-3 font-mono text-xs leading-relaxed text-[#E2E8F0] placeholder:text-[#4F5A6E] focus:border-purple-500 focus:outline-none"
                />
              </div>

              {/* Right pane: Cleaned Slides Preview */}
              <div className="flex min-h-0 flex-col bg-[#11141B]">
                <div className="flex items-center justify-between border-b border-[#232936] px-4 py-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                    <span>Prévia dos slides limpos</span>
                  </div>
                  <span className="font-mono-tabular rounded border border-[#2A3244] bg-[#0D1017] px-2 py-0.5 text-[11px] text-[#CBD5E1]">
                    {pasteSlides.length} {pasteSlides.length === 1 ? 'slide' : 'slides'}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  {pasteSlides.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-[#2A3244] p-6 text-center">
                      <ClipboardPaste className="h-7 w-7 text-[#4B5568]" />
                      <p className="mt-2.5 text-xs font-medium text-[#CBD5E1]">
                        A prévia dos slides aparecerá aqui
                      </p>
                      <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-[#7C889F]">
                        Acordes como <span className="font-mono text-[#CBD5E1]">G D/F# Em7 C9</span> e marcações como <span className="font-mono text-[#CBD5E1]">[Refrão]</span> são removidos automaticamente mantendo apenas a letra.
                      </p>
                    </div>
                  ) : (
                    pasteSlides.map((slideText, idx) => (
                      <div
                        key={`${idx}-${slideText.slice(0, 12)}`}
                        className="rounded-lg border border-[#252D3D] bg-[#0B0E14] p-3"
                      >
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="font-mono-tabular text-[10px] font-semibold text-purple-300">
                            SLIDE {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="text-[10px] text-[#64748B]">
                            {slideText.split('\n').length}{' '}
                            {slideText.split('\n').length === 1 ? 'linha' : 'linhas'}
                          </span>
                        </div>
                        <p className="whitespace-pre-line text-xs leading-relaxed text-[#F1F5F9]">
                          {slideText}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#232936] bg-[#0D1017] px-4 py-3">
              <span className="text-[11px] text-[#7C889F]">
                As cifras e marcações são removidas na hora, antes de ir para o telão.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pasteSlides.length === 0}
                  onClick={() => handleImportPaste(false)}
                  className="flex items-center gap-1.5 rounded-md border border-[#323D54] bg-[#181D29] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#4B5A78] hover:text-white disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Adicionar ao Setlist</span>
                </button>
                <button
                  type="button"
                  disabled={pasteSlides.length === 0}
                  onClick={() => handleImportPaste(true)}
                  className="flex items-center gap-1.5 rounded-md bg-purple-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-purple-500 disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Adicionar e Projetar</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
