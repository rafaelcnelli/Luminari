import { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  FileEdit,
  Globe,
  LayoutGrid,
  Plus,
  Radio,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  SlideStyle,
  Song,
  SongStyleMode,
  SplitMode,
  WordOverride,
} from '../types/presentation';
import { stripHighlightMarkers, toggleHighlightSelection } from '../utils/kineticParser';
import { resolveEffectiveSlide } from '../utils/styleResolver';
import { ProjectionStage } from './ProjectionStage';
import { SlideWordStudio } from './SlideWordStudio';

export type CenterTab = 'grid' | 'editor' | 'studio';

interface CenterWorkspaceProps {
  song: Song | null;
  globalStyle: SlideStyle;
  slides: string[];
  activeTab: CenterTab;
  focusedSlideIndex: number;
  selectedWordIndices: number[];
  onTabChange: (tab: CenterTab) => void;
  onFocusSlide: (index: number) => void;
  onSelectWords: (indices: number[]) => void;
  liveSongId: string | null;
  liveSlideIndex: number;
  onProjectSlide: (songId: string, slideIndex: number) => void;
  onUpdateLyrics: (lyrics: string) => void;
  onUpdateSplitMode: (splitMode: SplitMode) => void;
  onSetSongStyleMode: (mode: SongStyleMode) => void;
  onSaveCustomPreset: (name: string) => void;
  onResetSongCustomization: () => void;
  onUpdateWordOverrides: (
    slideIndex: number,
    wordIndices: number[],
    patch: Partial<WordOverride>,
  ) => void;
  onBatchUpdateWordPositions: (
    slideIndex: number,
    updates: Record<number, { offsetX: number; offsetY: number }>,
  ) => void;
  onResetWordPositions: (slideIndex: number, wordIndices: number[]) => void;
  onResetWordStyles: (slideIndex: number, wordIndices: number[]) => void;
  onAlignWordsCenter: (slideIndex: number, wordIndices: number[]) => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onAddSong: () => void;
}

export function CenterWorkspace({
  song,
  globalStyle,
  slides,
  activeTab,
  focusedSlideIndex,
  selectedWordIndices,
  onTabChange,
  onFocusSlide,
  onSelectWords,
  liveSongId,
  liveSlideIndex,
  onProjectSlide,
  onUpdateLyrics,
  onUpdateSplitMode,
  onSetSongStyleMode,
  onSaveCustomPreset,
  onResetSongCustomization,
  onUpdateWordOverrides,
  onBatchUpdateWordPositions,
  onResetWordPositions,
  onResetWordStyles,
  onAlignWordsCenter,
  onPrevSlide,
  onNextSlide,
  onAddSong,
}: CenterWorkspaceProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState('');

  if (!song) {
    return (
      <section className="flex h-full flex-col items-center justify-center bg-[#090B0F] p-8 text-center">
        <p className="text-base font-semibold text-white">Nenhuma música selecionada</p>
        <p className="mt-1.5 max-w-sm text-sm text-[#8E9BB0]">
          Crie uma nova música no setlist ou importe um arquivo .txt para gerar os slides de projeção.
        </p>
        <button
          type="button"
          onClick={onAddSong}
          className="mt-5 flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          <span>Criar nova música</span>
        </button>
      </section>
    );
  }

  const isSongLive = liveSongId === song.id;
  const isCustomMode = song.styleMode === 'custom';
  const hasSavedCustomData =
    song.customStyle !== null || Object.keys(song.slideOverrides).length > 0;

  const handleToggleHighlight = () => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : song.lyrics.length;
    const end = el ? el.selectionEnd : song.lyrics.length;
    const { nextText, nextStart, nextEnd } = toggleHighlightSelection(song.lyrics, start, end);
    onUpdateLyrics(nextText);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextStart, nextEnd);
      }
    });
  };

  const handleStartSavePreset = () => {
    setPresetNameDraft(`${song.title} — Estilo`);
    setSavingPreset(true);
    setConfirmingReset(false);
  };

  const handleCommitSavePreset = () => {
    const name = presetNameDraft.trim();
    if (!name) return;
    onSaveCustomPreset(name);
    setSavingPreset(false);
    setPresetNameDraft('');
  };

  return (
    <section className="flex h-full min-w-0 flex-col bg-[#090B0F]">
      {/* Central Workspace Header */}
      <div className="flex flex-col gap-2 border-b border-[#232936] bg-[#0D1017] px-3 sm:px-5 py-2 sm:py-2.5 sm:flex-row sm:items-center sm:justify-between lg:flex-col lg:items-stretch xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm sm:text-base font-semibold text-white">{song.title}</h1>
            <span aria-hidden="true" className="text-[#3A4356] shrink-0">
              ·
            </span>
            <span className="font-mono-tabular text-[11px] sm:text-xs text-[#8E9BB0] whitespace-nowrap shrink-0">
              {slides.length} {slides.length === 1 ? 'slide' : 'slides'}
            </span>
          </div>
        </div>

        {/* Segmented Tabs: Grade de Slides | Editar Letra | Estúdio do Slide */}
        <div
          role="tablist"
          aria-label="Modo de visualização da música"
          className="grid grid-cols-3 sm:flex items-center gap-1 rounded-lg border border-[#232936] bg-[#141821] p-1 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'grid'}
            onClick={() => {
              onTabChange('grid');
              onSelectWords([]);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'grid'
                ? 'bg-[#222A3B] text-white'
                : 'text-[#8E9BB0] hover:text-white'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Slides</span>
            <span className="hidden sm:inline">Grade de Slides</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'editor'}
            onClick={() => {
              onTabChange('editor');
              onSelectWords([]);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'editor'
                ? 'bg-[#222A3B] text-white'
                : 'text-[#8E9BB0] hover:text-white'
            }`}
          >
            <FileEdit className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Letra</span>
            <span className="hidden sm:inline">Editar Letra</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'studio'}
            onClick={() => onTabChange('studio')}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'studio'
                ? 'bg-purple-600/30 text-purple-100 ring-1 ring-purple-500/50'
                : 'text-[#8E9BB0] hover:text-white'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Estúdio</span>
            <span className="hidden sm:inline">Estúdio do Slide</span>
          </button>
        </div>
      </div>

      {/* Global vs Custom Song Mode Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232936] bg-[#11141B] px-3 sm:px-5 py-1.5 sm:py-2">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div
            role="group"
            aria-label="Modo visual da música"
            className="grid grid-cols-2 sm:flex w-full sm:w-auto items-center gap-1 rounded-md border border-[#252C3B] bg-[#0B0E14] p-0.5"
          >
            <button
              type="button"
              aria-pressed={!isCustomMode}
              onClick={() => {
                onSetSongStyleMode('global');
                onSelectWords([]);
                setConfirmingReset(false);
                setSavingPreset(false);
              }}
              className={`flex items-center justify-center gap-1.5 rounded px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                !isCustomMode
                  ? 'bg-[#222A3B] text-white'
                  : 'text-[#8E9BB0] hover:text-white'
              }`}
            >
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Padrão Global</span>
              <span className="hidden sm:inline">Usar Padrão Global</span>
            </button>
            <button
              type="button"
              aria-pressed={isCustomMode}
              onClick={() => onSetSongStyleMode('custom')}
              className={`flex items-center justify-center gap-1.5 rounded px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap ${
                isCustomMode
                  ? 'bg-purple-600/30 text-purple-100'
                  : 'text-[#8E9BB0] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Personalizada</span>
              <span className="hidden sm:inline">Usar Versão Personalizada</span>
            </button>
          </div>

          {!isCustomMode && hasSavedCustomData && (
            <span className="text-[11px] text-[#7C889F]">
              Versão personalizada salva nesta música
            </span>
          )}
        </div>

        {/* Custom Style Actions: Save/Duplicate & Reset */}
        {isCustomMode && (
          <div className="flex flex-wrap items-center gap-1.5">
            {savingPreset ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  autoFocus
                  aria-label="Nome do estilo personalizado salvo"
                  value={presetNameDraft}
                  onChange={(e) => setPresetNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitSavePreset();
                    if (e.key === 'Escape') setSavingPreset(false);
                  }}
                  placeholder="Nome do estilo..."
                  className="w-40 rounded border border-blue-500 bg-[#0B0E14] px-2 py-1 text-xs text-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCommitSavePreset}
                  aria-label="Confirmar salvar estilo personalizado"
                  className="rounded border border-emerald-600/60 bg-emerald-600/20 p-1 text-emerald-300 hover:bg-emerald-600/30"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSavingPreset(false)}
                  aria-label="Cancelar salvar estilo"
                  className="rounded border border-[#2C3548] bg-[#181E2B] p-1 text-[#94A3B8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartSavePreset}
                className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-[#425270] hover:text-white whitespace-nowrap"
              >
                <BookmarkPlus className="h-3.5 w-3.5 text-blue-400" />
                <span>Salvar/Duplicar estilo</span>
              </button>
            )}

            {confirmingReset ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onResetSongCustomization();
                    setConfirmingReset(false);
                  }}
                  className="rounded-md border border-red-500/70 bg-red-600/25 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-600/35 whitespace-nowrap"
                >
                  Confirmar reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="rounded-md border border-[#2C3548] bg-[#181E2B] px-2 py-1 text-[11px] text-[#94A3B8] hover:text-white"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirmingReset(true);
                  setSavingPreset(false);
                }}
                className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-red-500/50 hover:text-red-300 whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Resetar personalização</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area */}
      {activeTab === 'grid' ? (
        <div className="flex-1 overflow-y-auto p-3 sm:p-5">
          {slides.length === 0 ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-[#262D3D] p-6 sm:p-8 text-center">
              <p className="text-sm font-medium text-[#CBD5E1]">Esta música ainda não tem slides</p>
              <p className="mt-1 text-xs text-[#7C889F]">
                Abra a aba Editar Letra e separe as estrofes com linhas em branco.
              </p>
              <button
                type="button"
                onClick={() => onTabChange('editor')}
                className="mt-4 rounded-md border border-[#2C3548] bg-[#181D29] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#222A3B]"
              >
                Abrir Editor de Letra
              </button>
            </div>
          ) : (
            <div
              data-testid="slides-grid"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3"
            >
              {slides.map((text, index) => {
                const isLive = isSongLive && liveSlideIndex === index;
                const isFocused = focusedSlideIndex === index;
                const cleanCaption = stripHighlightMarkers(text);
                const resolved = resolveEffectiveSlide(song, globalStyle, index);

                return (
                  <div
                    key={`${song.id}-slide-${index}`}
                    className={`group flex flex-col overflow-hidden rounded-lg border transition-all ${
                      isLive
                        ? 'border-red-500 bg-[#171216] ring-2 ring-red-500/80'
                        : isFocused
                          ? 'border-blue-500/70 bg-[#131823]'
                          : 'border-[#232936] bg-[#11141B] hover:border-[#3E4C68] hover:bg-[#151A24]'
                    }`}
                  >
                    {/* Clickable 16:9 Live Thumbnail + Text */}
                    <button
                      type="button"
                      onClick={() => {
                        onFocusSlide(index);
                        onProjectSlide(song.id, index);
                      }}
                      aria-label={`Projetar slide ${index + 1}: ${cleanCaption.replace(/\n/g, ' ').slice(0, 60)}`}
                      aria-pressed={isLive}
                      className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <div className="relative aspect-video w-full overflow-hidden border-b border-[#232936] bg-black">
                        <ProjectionStage
                          slideText={text}
                          style={resolved.style}
                          wordOverrides={resolved.wordOverrides}
                          disableTransitions
                          disableBackgroundAnimation
                          className="h-full w-full"
                        />
                        <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/75 px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-white">
                          {String(index + 1).padStart(2, '0')}
                        </div>
                        <div className="pointer-events-none absolute right-2 top-2 flex items-center gap-1">
                          {resolved.hasAnySlideCustomization && (
                            <span
                              data-testid={`slide-custom-badge-${index}`}
                              title="Este slide possui personalização própria"
                              className="flex items-center gap-1 rounded bg-purple-700/90 px-1.5 py-0.5 text-[10px] font-semibold text-purple-50"
                            >
                              <Sparkles className="h-2.5 w-2.5" />
                              <span>Custom</span>
                            </span>
                          )}
                          {isLive && (
                            <span className="flex items-center gap-1 rounded bg-red-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">
                              <Radio className="h-3 w-3" />
                              <span>NO AR</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex-1 p-3 pb-2">
                        <p className="line-clamp-2 whitespace-pre-line text-xs leading-relaxed text-[#CBD5E1]">
                          {cleanCaption}
                        </p>
                      </div>
                    </button>

                    {/* Subtle Slide Footer Action: Open directly in Slide Word Studio */}
                    <div className="flex items-center justify-between border-t border-[#232936]/70 px-3 py-1.5 text-[11px]">
                      <span className="text-[#6E7B94]">
                        {resolved.hasWordOverrides
                          ? 'Palavras editadas'
                          : resolved.hasSlideStyleOverride
                            ? 'Estilo próprio'
                            : isCustomMode
                              ? 'Base da música'
                              : 'Padrão global'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onFocusSlide(index);
                          onSelectWords([]);
                          onTabChange('studio');
                        }}
                        aria-label={`Abrir slide ${index + 1} no Estúdio de Palavras`}
                        className="flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-[#94A3B8] transition-colors hover:bg-[#20283A] hover:text-white"
                      >
                        <Wand2 className="h-3 w-3" />
                        <span>Estúdio</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === 'editor' ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Split mode & kinetic highlight toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#232936] bg-[#11141B] px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
              <span>Separar por:</span>
              <div className="flex items-center gap-1 rounded-md border border-[#232936] bg-[#0B0E14] p-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateSplitMode('double-newline')}
                  aria-pressed={song.splitMode === 'double-newline'}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    song.splitMode === 'double-newline'
                      ? 'bg-[#222A3B] text-white'
                      : 'text-[#8E9BB0] hover:text-white'
                  }`}
                >
                  Linha em branco (padrão)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSplitMode('single-newline')}
                  aria-pressed={song.splitMode === 'single-newline'}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    song.splitMode === 'single-newline'
                      ? 'bg-[#222A3B] text-white'
                      : 'text-[#8E9BB0] hover:text-white'
                  }`}
                >
                  Quebra de linha simples
                </button>
              </div>
              <button
                type="button"
                onClick={handleToggleHighlight}
                title="Envolve o texto selecionado em *asteriscos* para aplicar fonte e cor de destaque cinético"
                className="flex items-center gap-1.5 rounded-md border border-[#2E384D] bg-[#181E2B] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#4A5978] hover:text-white whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                <span>Destacar *palavra*</span>
              </button>
            </div>
            <span className="font-mono-tabular text-xs text-[#8E9BB0]">
              {slides.length} {slides.length === 1 ? 'slide gerado' : 'slides gerados'}
            </span>
          </div>

          {/* Large Lyrics Textarea */}
          <div className="flex-1 overflow-hidden p-5 pb-3">
            <label htmlFor="lyrics-editor-textarea" className="sr-only">
              Letra da música {song.title}
            </label>
            <textarea
              ref={textareaRef}
              id="lyrics-editor-textarea"
              value={song.lyrics}
              onChange={(e) => onUpdateLyrics(e.target.value)}
              placeholder={
                'Digite ou cole a letra aqui...\n\nDeixe uma linha em branco entre estrofes para criar um novo slide.\nDica: use *palavra* para destacar palavras com fonte e cor especiais na animação.'
              }
              spellCheck={false}
              className="h-full w-full resize-none rounded-lg border border-[#232936] bg-[#11141B] p-4 text-[15px] leading-7 text-[#F1F5F9] placeholder-[#5B677E] focus:border-blue-500/70 focus:outline-none"
            />
          </div>

          {/* Live Slide Strip below editor */}
          <div className="shrink-0 border-t border-[#232936] bg-[#0D1017] px-5 py-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#94A3B8]">
                Slides gerados em tempo real (clique para projetar)
              </span>
              <span className="font-mono-tabular text-[11px] text-[#64748B]">
                {slides.length} total
              </span>
            </div>
            {slides.length === 0 ? (
              <p className="py-3 text-xs text-[#64748B]">
                Comece a digitar acima para visualizar os cartões dos slides.
              </p>
            ) : (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {slides.map((text, index) => {
                  const isLive = isSongLive && liveSlideIndex === index;
                  const resolved = resolveEffectiveSlide(song, globalStyle, index);
                  return (
                    <button
                      key={`strip-${song.id}-${index}`}
                      type="button"
                      onClick={() => {
                        onFocusSlide(index);
                        onProjectSlide(song.id, index);
                      }}
                      className={`w-44 shrink-0 rounded-md border p-2.5 text-left transition-colors ${
                        isLive
                          ? 'border-red-500 bg-[#1B1317] ring-1 ring-red-500/80'
                          : 'border-[#232936] bg-[#131722] hover:border-[#3A4660]'
                      }`}
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-mono-tabular text-[11px] font-semibold text-[#8E9BB0]">
                          Slide {String(index + 1).padStart(2, '0')}
                        </span>
                        <div className="flex items-center gap-1">
                          {resolved.hasAnySlideCustomization && (
                            <Sparkles className="h-3 w-3 text-purple-400" />
                          )}
                          {isLive && (
                            <span className="text-[10px] font-bold text-red-400">NO AR</span>
                          )}
                        </div>
                      </div>
                      <p className="line-clamp-2 whitespace-pre-line text-[11px] leading-snug text-[#CBD5E1]">
                        {stripHighlightMarkers(text)}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <SlideWordStudio
          song={song}
          globalStyle={globalStyle}
          slides={slides}
          focusedSlideIndex={focusedSlideIndex}
          liveSongId={liveSongId}
          liveSlideIndex={liveSlideIndex}
          selectedWordIndices={selectedWordIndices}
          onSelectWords={onSelectWords}
          onFocusSlide={onFocusSlide}
          onProjectSlide={onProjectSlide}
          onActivateCustomMode={() => onSetSongStyleMode('custom')}
          onUpdateWordOverrides={onUpdateWordOverrides}
          onBatchUpdateWordPositions={onBatchUpdateWordPositions}
          onResetWordPositions={onResetWordPositions}
          onResetWordStyles={onResetWordStyles}
          onAlignWordsCenter={onAlignWordsCenter}
        />
      )}

      {/* Bottom Live Control Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 sm:gap-4 border-t border-[#232936] bg-[#11141B] px-3 sm:px-5 py-2 sm:py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrevSlide}
            className="flex items-center gap-1 rounded-md border border-[#262D3D] bg-[#171C27] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3A4660] hover:text-white whitespace-nowrap"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Anterior</span>
          </button>
          <button
            type="button"
            onClick={onNextSlide}
            className="flex items-center gap-1 rounded-md border border-[#262D3D] bg-[#171C27] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:border-[#3A4660] hover:text-white whitespace-nowrap"
          >
            <span>Próximo</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="hidden xl:flex items-center gap-3 text-[11px] text-[#7C889F]">
          <span>
            <kbd className="font-mono-tabular text-[#CBD5E1]">← →</kbd> /{' '}
            <kbd className="font-mono-tabular text-[#CBD5E1]">Espaço</kbd> navegar
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="font-mono-tabular text-[#CBD5E1]">B</kbd> blackout
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <kbd className="font-mono-tabular text-[#CBD5E1]">C</kbd> limpar texto
          </span>
        </div>
      </div>
    </section>
  );
}
