import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eraser,
  ExternalLink,
  LayoutGrid,
  ListMusic,
  MonitorCheck,
  MonitorOff,
  Pause,
  Play,
  RotateCcw,
  ScanEye,
  Sparkles,
  Square,
  Timer,
  X,
} from 'lucide-react';
import type { LiveProjectionState, SlideStyle, Song } from '../types/presentation';
import {
  formatElapsedTimer,
  resolveNextSlidePreview,
  type DisplayScreenInfo,
} from '../utils/displayManager';
import { stripHighlightMarkers } from '../utils/kineticParser';
import { parseLyricsToSlides } from '../utils/slideParser';
import { hasSlideCustomization, resolveEffectiveSlide } from '../utils/styleResolver';
import { ProjectionStage } from './ProjectionStage';

interface PresenterModeViewProps {
  projectName: string;
  songs: Song[];
  globalStyle: SlideStyle;
  autoAdvanceNextSong: boolean;
  liveSong: Song | null;
  liveSlides: string[];
  liveSlideIndex: number;
  liveState: LiveProjectionState;
  isBlackout: boolean;
  isCleared: boolean;
  screens: DisplayScreenInfo[];
  targetScreen: DisplayScreenInfo | null;
  secondScreenConnected: boolean;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onProjectSlide: (songId: string, slideIndex: number) => void;
  onToggleBlackout: () => void;
  onToggleClear: () => void;
  onReplayAnimation: () => void;
  onOpenProjectionOnTarget: () => void;
  onSwapScreens: () => void;
  onIdentifyProjection: () => void;
  onExitPresenterMode: (alsoCloseProjection: boolean) => void;
}

type CueTab = 'slides' | 'setlist';

export function PresenterModeView({
  projectName,
  songs,
  globalStyle,
  autoAdvanceNextSong,
  liveSong,
  liveSlides,
  liveSlideIndex,
  liveState,
  isBlackout,
  isCleared,
  screens,
  targetScreen,
  secondScreenConnected,
  onPrevSlide,
  onNextSlide,
  onProjectSlide,
  onToggleBlackout,
  onToggleClear,
  onReplayAnimation,
  onOpenProjectionOnTarget,
  onSwapScreens,
  onIdentifyProjection,
  onExitPresenterMode,
}: PresenterModeViewProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);
  const [wallClock, setWallClock] = useState(() =>
    new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  );
  const [cueTab, setCueTab] = useState<CueTab>('slides');
  const [showAllSlidesOverlay, setShowAllSlidesOverlay] = useState(false);

  // Elapsed presenter timer + real-time wall clock (classic PowerPoint Presenter View)
  useEffect(() => {
    const interval = setInterval(() => {
      setWallClock(
        new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
      if (timerRunning) {
        setElapsedSeconds((s) => s + 1);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning]);

  // Presenter-only keyboard shortcuts (G = all slides grid, R = replay animation, Home/End = first/last slide)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'g' || e.key === 'G') {
        e.preventDefault();
        setShowAllSlidesOverlay((v) => !v);
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        onReplayAnimation();
      } else if (e.key === 'Home' && liveSong && liveSlides.length > 0) {
        e.preventDefault();
        onProjectSlide(liveSong.id, 0);
      } else if (e.key === 'End' && liveSong && liveSlides.length > 0) {
        e.preventDefault();
        onProjectSlide(liveSong.id, liveSlides.length - 1);
      } else if (e.key === 'Escape' && showAllSlidesOverlay) {
        e.preventDefault();
        e.stopPropagation();
        setShowAllSlidesOverlay(false);
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [liveSong, liveSlides.length, onProjectSlide, onReplayAnimation, showAllSlidesOverlay]);

  const nextPreview = useMemo(
    () =>
      resolveNextSlidePreview(
        songs,
        globalStyle,
        liveSong?.id ?? null,
        liveSlideIndex,
        autoAdvanceNextSong,
      ),
    [songs, globalStyle, liveSong?.id, liveSlideIndex, autoAdvanceNextSong],
  );

  const hasMultipleScreens = screens.length > 1;

  return (
    <div
      role="region"
      aria-label="Modo Apresentador estilo PowerPoint"
      data-testid="presenter-mode-view"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#080A0F] text-[#F1F5F9]"
    >
      {/* Top Presenter Telemetry & Display Control Bar */}
      <header className="flex h-12 sm:h-13 shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-[#222836] bg-[#10131B] px-2.5 sm:px-4">
        {/* Left: Presenter Timer & Wall Clock */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 rounded-md border border-[#232A3A] bg-[#0B0E15] px-2.5 py-1">
            <Timer className="h-3.5 w-3.5 text-blue-400" />
            <span
              data-testid="presenter-elapsed-timer"
              className="font-mono-tabular text-xs font-semibold text-white"
            >
              {formatElapsedTimer(elapsedSeconds)}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              aria-label={timerRunning ? 'Pausar cronômetro' : 'Continuar cronômetro'}
              title={timerRunning ? 'Pausar cronômetro' : 'Continuar cronômetro'}
              className="ml-1 rounded p-0.5 text-[#8E9BB0] hover:bg-[#1C2333] hover:text-white"
            >
              {timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => setElapsedSeconds(0)}
              aria-label="Zerar cronômetro"
              title="Zerar cronômetro"
              className="rounded p-0.5 text-[#8E9BB0] hover:bg-[#1C2333] hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#94A3B8]">
            <Clock className="h-3.5 w-3.5 text-[#64748B]" />
            <span className="font-mono-tabular">{wallClock}</span>
          </div>

          <span aria-hidden="true" className="hidden lg:inline text-[#2F374B]">
            |
          </span>

          <div className="hidden lg:flex items-center gap-1.5 truncate text-xs text-[#CBD5E1]">
            <span className="truncate font-semibold text-white">{projectName}</span>
            {liveSong && (
              <>
                <span aria-hidden="true" className="text-[#475569]">
                  /
                </span>
                <span className="truncate text-[#94A3B8]">{liveSong.title}</span>
              </>
            )}
          </div>
        </div>

        {/* Right: PC Display Status, Swap, Identify, End Show */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {secondScreenConnected ? (
            <div className="hidden md:flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
              <MonitorCheck className="h-3.5 w-3.5" />
              <span className="truncate max-w-[200px]">
                {targetScreen ? `${targetScreen.label} (${targetScreen.resolution})` : 'Telão Conectado'}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenProjectionOnTarget}
              className="flex items-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Abrir Telão</span>
            </button>
          )}

          {secondScreenConnected && (
            <button
              type="button"
              onClick={onIdentifyProjection}
              title="Exibir identificação temporária na tela do projetor"
              className="hidden sm:flex items-center gap-1.5 rounded-md border border-[#2C3548] bg-[#161B26] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-blue-500/60 hover:text-white whitespace-nowrap"
            >
              <ScanEye className="h-3.5 w-3.5 text-blue-400" />
              <span>Identificar</span>
            </button>
          )}

          {hasMultipleScreens && (
            <button
              type="button"
              onClick={onSwapScreens}
              title="Trocar monitor do telão (como no PowerPoint)"
              className="flex items-center gap-1.5 rounded-md border border-[#2C3548] bg-[#161B26] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-blue-500/60 hover:text-white whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Trocar Telas</span>
            </button>
          )}

          <button
            type="button"
            data-testid="presenter-end-show-btn"
            onClick={() => onExitPresenterMode(false)}
            title="Encerrar Modo Apresentador e voltar ao editor (Esc)"
            className="flex items-center gap-1.5 rounded-md border border-red-500/60 bg-red-600/20 px-3 py-1.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-600 hover:text-white whitespace-nowrap"
          >
            <Square className="h-3 w-3 fill-current" />
            <span>Encerrar</span>
            <span className="hidden sm:inline font-mono-tabular text-[10px] opacity-80">Esc</span>
          </button>
        </div>
      </header>

      {/* Main Split Presenter Desk (PowerPoint Proportions: Large Live Left + Next Slide & Cues Right) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 sm:gap-4 overflow-y-auto p-2.5 sm:p-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)] lg:overflow-hidden xl:grid-cols-[minmax(0,1.65fr)_minmax(310px,1fr)]">
        {/* LEFT COLUMN: Active Live Slide (No Ar) + Primary Transport Bar */}
        <section
          aria-label="Slide atual no ar"
          className="flex min-h-0 flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="rounded bg-red-600 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider text-white">
                NO AR
              </span>
              <span className="font-semibold text-white">
                {liveSong?.title ?? 'Sem música selecionada'}
              </span>
            </div>
            <span
              data-testid="presenter-slide-counter"
              className="font-mono-tabular text-xs font-semibold text-[#CBD5E1]"
            >
              Slide {liveSlides.length > 0 ? liveSlideIndex + 1 : 0} de {liveSlides.length}
            </span>
          </div>

          {/* Primary 16:9 Live Output Monitor */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center">
            <div className="relative aspect-video max-h-full w-full max-w-full overflow-hidden rounded-xl border-2 border-red-500/80 bg-black shadow-2xl">
              <ProjectionStage
                testId="presenter-current-stage"
                slideText={liveState.slideText}
                style={liveState.style}
                wordOverrides={liveState.wordOverrides}
                bible={liveState.bible}
                showTransparentCheckerboard
                isBlackout={liveState.isBlackout}
                isCleared={liveState.isCleared}
                revision={liveState.revision}
                className="h-full w-full"
              />

              {/* Presenter-only output override reminder banner */}
              {(isBlackout || isCleared) && (
                <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between bg-black/75 px-3.5 py-1.5 text-xs font-semibold backdrop-blur-sm">
                  <span className={isBlackout ? 'text-red-400' : 'text-amber-300'}>
                    {isBlackout
                      ? 'BLACKOUT ATIVO — Telão em tela preta (pressione B para voltar)'
                      : 'TEXTO LIMPO — Exibindo apenas o fundo no telão (pressione C para voltar)'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Classic PowerPoint Transport & Stage Tools Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#222836] bg-[#10131B] px-2.5 py-2 sm:px-3 sm:py-2.5">
            {/* Prev / Counter / Next */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                data-testid="presenter-prev-btn"
                onClick={onPrevSlide}
                className="flex items-center gap-1 sm:gap-1.5 rounded-lg border border-[#2C3548] bg-[#181E2B] px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold text-white transition-colors hover:border-blue-500/70 hover:bg-[#212A3D]"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Anterior</span>
              </button>
              <button
                type="button"
                data-testid="presenter-next-btn"
                onClick={onNextSlide}
                className="flex items-center gap-1 sm:gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500"
              >
                <span>Próximo</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Stage Controls: Blackout, Clear, Replay, All Slides Grid */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="presenter-blackout-btn"
                onClick={onToggleBlackout}
                aria-pressed={isBlackout}
                className={`flex items-center gap-1 sm:gap-1.5 rounded-lg border px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-medium transition-colors ${
                  isBlackout
                    ? 'border-red-500 bg-red-600 text-white'
                    : 'border-[#2A3244] bg-[#161B26] text-[#CBD5E1] hover:border-[#3E4B68] hover:text-white'
                }`}
              >
                <MonitorOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Blackout</span>
                <span className="font-mono-tabular text-[10px] opacity-75">B</span>
              </button>

              <button
                type="button"
                data-testid="presenter-clear-btn"
                onClick={onToggleClear}
                aria-pressed={isCleared}
                className={`flex items-center gap-1 sm:gap-1.5 rounded-lg border px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-medium transition-colors ${
                  isCleared
                    ? 'border-amber-500 bg-amber-600 text-white'
                    : 'border-[#2A3244] bg-[#161B26] text-[#CBD5E1] hover:border-[#3E4B68] hover:text-white'
                }`}
              >
                <Eraser className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Limpar</span>
                <span className="font-mono-tabular text-[10px] opacity-75">C</span>
              </button>

              <button
                type="button"
                onClick={onReplayAnimation}
                title="Reexecutar animação de entrada do slide atual (R)"
                className="flex items-center gap-1 sm:gap-1.5 rounded-lg border border-[#2A3244] bg-[#161B26] px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#3E4B68] hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Reanimar</span>
                <span className="font-mono-tabular text-[10px] opacity-75">R</span>
              </button>

              <button
                type="button"
                data-testid="presenter-all-slides-btn"
                onClick={() => setShowAllSlidesOverlay(true)}
                title="Ver todos os slides em grade (G)"
                className="flex items-center gap-1 sm:gap-1.5 rounded-lg border border-[#2A3244] bg-[#161B26] px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-blue-500/60 hover:text-white"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Todos os Slides</span>
                <span className="font-mono-tabular text-[10px] opacity-75">G</span>
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Next Slide Preview + Quick Cue / Setlist Navigator */}
        <aside
          aria-label="Próximo slide e roteiro"
          className="flex min-h-0 flex-col gap-3 lg:overflow-hidden"
        >
          {/* Next Slide Preview Card */}
          <div className="shrink-0 rounded-xl border border-[#222836] bg-[#10131B] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#E2E8F0]">Próximo Slide</span>
              {nextPreview ? (
                <span
                  className={`truncate font-mono-tabular text-[11px] ${
                    nextPreview.isNextSong ? 'text-amber-300 font-semibold' : 'text-[#8E9BB0]'
                  }`}
                >
                  {nextPreview.isNextSong
                    ? `Próx. música: ${nextPreview.songTitle}`
                    : `Slide ${String(nextPreview.slideIndex + 1).padStart(2, '0')}/${String(nextPreview.totalSlides).padStart(2, '0')}`}
                </span>
              ) : (
                <span className="text-[11px] text-[#64748B]">Fim</span>
              )}
            </div>

            {nextPreview ? (
              <button
                type="button"
                data-testid="presenter-next-preview-card"
                onClick={onNextSlide}
                title="Clique para avançar para este slide"
                className="group block w-full overflow-hidden rounded-lg border border-[#2C3548] bg-black text-left transition-colors hover:border-blue-500"
              >
                <ProjectionStage
                  slideText={nextPreview.slideText}
                  style={nextPreview.style}
                  wordOverrides={nextPreview.wordOverrides}
                  disableTransitions
                  disableBackgroundAnimation
                  className="aspect-video w-full"
                />
              </button>
            ) : (
              <div className="flex aspect-video w-full flex-col items-center justify-center rounded-lg border border-dashed border-[#2A3244] bg-[#0B0E14] px-4 text-center">
                <span className="text-xs font-medium text-[#94A3B8]">Fim da apresentação</span>
                <span className="mt-1 text-[11px] text-[#64748B]">
                  Selecione outra música no setlist abaixo ou pressione Esc para encerrar.
                </span>
              </div>
            )}
          </div>

          {/* Cue / Quick Jump Panel: Current Song Slides OR Setlist */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#222836] bg-[#10131B]">
            <div
              role="tablist"
              aria-label="Navegação rápida do apresentador"
              className="grid shrink-0 grid-cols-2 gap-1 border-b border-[#222836] bg-[#0C0F16] p-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={cueTab === 'slides'}
                onClick={() => setCueTab('slides')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  cueTab === 'slides'
                    ? 'bg-[#202738] text-white'
                    : 'text-[#8E9BB0] hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Slides ({liveSlides.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={cueTab === 'setlist'}
                onClick={() => setCueTab('setlist')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  cueTab === 'setlist'
                    ? 'bg-[#202738] text-white'
                    : 'text-[#8E9BB0] hover:text-white'
                }`}
              >
                <ListMusic className="h-3.5 w-3.5" />
                <span>Setlist ({songs.length})</span>
              </button>
            </div>

            <div className="max-h-[280px] flex-1 overflow-y-auto p-2 space-y-1.5 lg:max-h-none">
              {cueTab === 'slides' ? (
                liveSong && liveSlides.length > 0 ? (
                  liveSlides.map((text, idx) => {
                    const isCurrent = idx === liveSlideIndex;
                    const isCustom =
                      liveSong.styleMode === 'custom' &&
                      hasSlideCustomization(liveSong.slideOverrides[idx]);
                    return (
                      <button
                        key={`cue-slide-${liveSong.id}-${idx}`}
                        type="button"
                        onClick={() => onProjectSlide(liveSong.id, idx)}
                        aria-pressed={isCurrent}
                        className={`flex w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          isCurrent
                            ? 'border-red-500/80 bg-red-600/15 text-white'
                            : 'border-[#212735] bg-[#0C0F16] text-[#CBD5E1] hover:border-[#3A4660]'
                        }`}
                      >
                        <span
                          className={`font-mono-tabular mt-0.5 shrink-0 text-[11px] font-bold ${
                            isCurrent ? 'text-red-400' : 'text-[#64748B]'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="min-w-0 flex-1 whitespace-pre-line text-xs leading-snug line-clamp-2">
                          {stripHighlightMarkers(text)}
                        </span>
                        {isCustom && (
                          <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-purple-400" />
                        )}
                      </button>
                    );
                  })
                ) : (
                  <p className="p-4 text-center text-xs text-[#64748B]">
                    Nenhum slide nesta música.
                  </p>
                )
              ) : (
                songs.map((song, idx) => {
                  const isLive = song.id === liveSong?.id;
                  const count = parseLyricsToSlides(song.lyrics, song.splitMode).length;
                  return (
                    <button
                      key={`cue-song-${song.id}`}
                      type="button"
                      onClick={() => onProjectSlide(song.id, 0)}
                      aria-pressed={isLive}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                        isLive
                          ? 'border-blue-500/80 bg-blue-600/15 text-white'
                          : 'border-[#212735] bg-[#0C0F16] text-[#CBD5E1] hover:border-[#3A4660]'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono-tabular text-[11px] font-bold text-[#64748B]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate text-xs font-medium">{song.title}</span>
                      </div>
                      <span className="font-mono-tabular shrink-0 text-[11px] text-[#8E9BB0]">
                        {isLive ? 'NO AR' : `${count} slides`}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Bottom Slide Filmstrip (PowerPoint Slide Navigator Strip) */}
      <footer className="shrink-0 border-t border-[#222836] bg-[#0D1017] px-2.5 py-1.5 sm:px-4 sm:py-2">
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {liveSong &&
            liveSlides.map((text, idx) => {
              const isCurrent = idx === liveSlideIndex;
              return (
                <button
                  key={`filmstrip-${liveSong.id}-${idx}`}
                  type="button"
                  onClick={() => onProjectSlide(liveSong.id, idx)}
                  aria-pressed={isCurrent}
                  className={`w-32 sm:w-44 shrink-0 rounded-md border px-2 sm:px-2.5 py-1.5 text-left transition-colors ${
                    isCurrent
                      ? 'border-red-500 bg-[#231419] text-white'
                      : 'border-[#232936] bg-[#121620] text-[#CBD5E1] hover:border-[#3A4660]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-mono-tabular font-semibold">
                      Slide {String(idx + 1).padStart(2, '0')}
                    </span>
                    {isCurrent && <span className="font-bold text-red-400">NO AR</span>}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#94A3B8]">
                    {stripHighlightMarkers(text).replace(/\n/g, ' / ')}
                  </p>
                </button>
              );
            })}
        </div>
      </footer>

      {/* PowerPoint-style "Ver Todos os Slides" Modal Overlay (Shortcut: G) */}
      {showAllSlidesOverlay && liveSong && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Todos os slides da música atual"
          className="fixed inset-0 z-[60] flex flex-col bg-[#080A0F]/97"
        >
          <div className="flex h-13 shrink-0 items-center justify-between border-b border-[#222836] bg-[#10131B] px-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <LayoutGrid className="h-4 w-4 text-blue-400" />
              <span>Todos os Slides — {liveSong.title}</span>
              <span className="font-mono-tabular text-xs font-normal text-[#8E9BB0]">
                ({liveSlides.length})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAllSlidesOverlay(false)}
              className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>Voltar</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {liveSlides.map((text, idx) => {
                const isCurrent = idx === liveSlideIndex;
                const resolved = resolveEffectiveSlide(liveSong, globalStyle, idx);
                return (
                  <button
                    key={`all-grid-${liveSong.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      onProjectSlide(liveSong.id, idx);
                      setShowAllSlidesOverlay(false);
                    }}
                    className={`overflow-hidden rounded-xl border text-left transition-all ${
                      isCurrent
                        ? 'border-red-500 ring-1 ring-red-500/60 bg-[#1B1318]'
                        : 'border-[#262D3D] bg-[#11151F] hover:border-blue-500'
                    }`}
                  >
                    <div className="relative">
                      <ProjectionStage
                        slideText={text}
                        style={resolved.style}
                        wordOverrides={resolved.wordOverrides}
                        disableTransitions
                        disableBackgroundAnimation
                        className="aspect-video w-full"
                      />
                      <span className="font-mono-tabular absolute left-2 top-2 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {isCurrent && (
                        <span className="absolute right-2 top-2 rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          NO AR
                        </span>
                      )}
                    </div>
                    <p className="line-clamp-2 p-2.5 text-xs text-[#CBD5E1]">
                      {stripHighlightMarkers(text)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
