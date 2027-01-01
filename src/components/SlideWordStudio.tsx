import { useRef, useState } from 'react';
import {
  Crosshair,
  Eraser,
  Radio,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { SlideStyle, Song, WordOverride } from '../types/presentation';
import { createDefaultKineticConfig } from '../utils/defaultData';
import { buildKineticLines, stripHighlightMarkers, type KineticLine } from '../utils/kineticParser';
import {
  computeDragOffsetPercent,
  hasNonEmptyWordOverride,
  hasSlideCustomization,
  resolveEffectiveSlide,
} from '../utils/styleResolver';
import {
  buildPosterBarStyle,
  buildStageTextShadow,
  buildWordPositionStyle,
  buildWordVisualStyle,
} from './ProjectionStage';
import { StageBackground } from './StageBackground';

interface SlideWordStudioProps {
  song: Song;
  globalStyle: SlideStyle;
  slides: string[];
  focusedSlideIndex: number;
  liveSongId: string | null;
  liveSlideIndex: number;
  selectedWordIndices: number[];
  onSelectWords: (indices: number[]) => void;
  onFocusSlide: (index: number) => void;
  onProjectSlide: (songId: string, slideIndex: number) => void;
  onActivateCustomMode: () => void;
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
}

interface DragSession {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  rectWidth: number;
  rectHeight: number;
  moved: boolean;
  initialOffsets: Record<number, { offsetX: number; offsetY: number }>;
  wordIndices: number[];
}

interface ResizeSession {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  initialScale: number;
  wordIndices: number[];
}

export function SlideWordStudio({
  song,
  globalStyle,
  slides,
  focusedSlideIndex,
  liveSongId,
  liveSlideIndex,
  selectedWordIndices,
  onSelectWords,
  onFocusSlide,
  onProjectSlide,
  onActivateCustomMode,
  onUpdateWordOverrides,
  onBatchUpdateWordPositions,
  onResetWordPositions,
  onResetWordStyles,
  onAlignWordsCenter,
}: SlideWordStudioProps) {
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const resizeRef = useRef<ResizeSession | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [magneticGuides, setMagneticGuides] = useState<{ x: boolean; y: boolean }>({
    x: false,
    y: false,
  });

  const safeSlideIndex =
    slides.length === 0 ? 0 : Math.max(0, Math.min(focusedSlideIndex, slides.length - 1));
  const slideText = slides[safeSlideIndex] ?? '';
  const resolved = resolveEffectiveSlide(song, globalStyle, safeSlideIndex);
  const style = resolved.style;
  const kinetic = style.kinetic ?? createDefaultKineticConfig();
  const wordOverrides = resolved.wordOverrides;
  const lines = buildKineticLines(slideText, kinetic.layoutMode);
  const isCustomMode = song.styleMode === 'custom';
  const isFocusedLive = liveSongId === song.id && liveSlideIndex === safeSlideIndex;

  const baseTypographyStyle: React.CSSProperties = {
    fontFamily: `"${style.fontFamily}", "Plus Jakarta Sans", sans-serif`,
    fontSize: `${style.fontSizeVw}cqw`,
    fontWeight: style.fontWeight,
    color: style.textColor,
    textTransform: style.uppercase ? 'uppercase' : 'none',
    lineHeight: kinetic.lineHeight ?? 1.24,
    letterSpacing: style.uppercase ? '0.03em' : '0.005em',
    textShadow: buildStageTextShadow(style),
    WebkitTextStroke: style.textStroke
      ? `${(style.textStrokeWidth * 0.08).toFixed(3)}cqw ${style.textStrokeColor}`
      : undefined,
    paintOrder: style.textStroke ? 'stroke fill' : undefined,
    wordBreak: 'break-word',
  };

  const justifyClass =
    style.textAlign === 'left'
      ? 'items-start text-left'
      : style.textAlign === 'right'
        ? 'items-end text-right'
        : 'items-center text-center';

  const getLineLayoutStyle = (line: KineticLine, totalLines: number): React.CSSProperties => {
    const mode = kinetic.layoutMode;
    if (mode === 'stepped') {
      const offsetPercent = line.lineIndex % 2 === 0 ? -9 : 9;
      return {
        transform: `translate3d(${offsetPercent}%, 0, 0)`,
        textAlign: line.lineIndex % 2 === 0 ? 'left' : 'right',
        width: '86%',
      };
    }
    if (mode === 'alternating') {
      return {
        textAlign: line.lineIndex % 2 === 0 ? 'left' : 'right',
        width: '100%',
      };
    }
    if (mode === 'progressive' && totalLines > 1) {
      const isPrimary = line.lineIndex === totalLines - 1;
      return {
        opacity: isPrimary ? 1 : 0.78,
        transform: isPrimary ? 'scale3d(1.06, 1.06, 1)' : 'scale3d(0.92, 0.92, 1)',
      };
    }
    if (mode === 'hero-top' && line.isHeroLine) {
      return {
        marginBottom: '0.06em',
      };
    }
    return {};
  };

  const handleWordPointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    wordIndex: number,
  ) => {
    e.stopPropagation();

    // Auto-activate custom mode seamlessly if the user starts interacting in Global mode
    if (!isCustomMode) {
      onActivateCustomMode();
    }

    let nextSelection: number[];
    if (e.shiftKey) {
      if (selectedWordIndices.includes(wordIndex)) {
        nextSelection = selectedWordIndices.filter((idx) => idx !== wordIndex);
      } else {
        nextSelection = [...selectedWordIndices, wordIndex];
      }
      onSelectWords(nextSelection);
      return;
    }

    if (selectedWordIndices.includes(wordIndex)) {
      nextSelection = selectedWordIndices;
    } else {
      nextSelection = [wordIndex];
      onSelectWords(nextSelection);
    }

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    const initialOffsets: Record<number, { offsetX: number; offsetY: number }> = {};
    for (const idx of nextSelection) {
      const ov = wordOverrides[idx];
      initialOffsets[idx] = {
        offsetX: ov?.offsetX ?? 0,
        offsetY: ov?.offsetY ?? 0,
      };
    }

    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      rectWidth: rect.width,
      rectHeight: rect.height,
      moved: false,
      initialOffsets,
      wordIndices: nextSelection,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic event pointer capture errors
    }
  };

  const handleWordPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== e.pointerId) return;

    const deltaPxX = e.clientX - session.startClientX;
    const deltaPxY = e.clientY - session.startClientY;

    if (!session.moved && Math.hypot(deltaPxX, deltaPxY) < 2) {
      return;
    }
    session.moved = true;
    setIsDragging(true);

    const updates: Record<number, { offsetX: number; offsetY: number }> = {};
    let snappedXAny = false;
    let snappedYAny = false;

    for (const idx of session.wordIndices) {
      const start = session.initialOffsets[idx] ?? { offsetX: 0, offsetY: 0 };
      const next = computeDragOffsetPercent(
        start.offsetX,
        start.offsetY,
        deltaPxX,
        deltaPxY,
        session.rectWidth,
        session.rectHeight,
      );
      updates[idx] = { offsetX: next.offsetX, offsetY: next.offsetY };
      if (next.snappedX) snappedXAny = true;
      if (next.snappedY) snappedYAny = true;
    }

    setMagneticGuides({ x: snappedXAny, y: snappedYAny });
    onBatchUpdateWordPositions(safeSlideIndex, updates);
  };

  const finishDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    const session = dragRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    setMagneticGuides({ x: false, y: false });
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    wordIndex: number,
  ) => {
    e.stopPropagation();
    e.preventDefault();

    if (!isCustomMode) {
      onActivateCustomMode();
    }

    const targets = selectedWordIndices.includes(wordIndex)
      ? selectedWordIndices
      : [wordIndex];
    const currentScale = wordOverrides[wordIndex]?.fontScale ?? 1;

    resizeRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      initialScale: currentScale,
      wordIndices: targets,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const session = resizeRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const delta = (e.clientX - session.startClientX + (e.clientY - session.startClientY) * 0.6) / 140;
    const rawScale = session.initialScale + delta;
    const clamped = Math.round(Math.max(0.5, Math.min(3.0, rawScale)) * 100) / 100;

    onUpdateWordOverrides(safeSlideIndex, session.wordIndices, { fontScale: clamped });
  };

  const finishResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    const session = resizeRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    resizeRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const primarySelectedIndex =
    selectedWordIndices.length > 0 ? selectedWordIndices[selectedWordIndices.length - 1] : null;

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-[#090B0F]">
      {/* Global Mode Notice Banner */}
      {!isCustomMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/25 bg-amber-500/10 px-3 sm:px-5 py-2 text-xs text-amber-200">
          <span>
            Esta música usa o <strong>Padrão Global</strong>. Toque em uma palavra ou ative a versão personalizada.
          </span>
          <button
            type="button"
            onClick={onActivateCustomMode}
            className="flex items-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/30 whitespace-nowrap"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Personalizar</span>
          </button>
        </div>
      )}

      {/* Top Studio Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232936] bg-[#11141B] px-3 sm:px-5 py-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono-tabular font-semibold text-white">
            Slide {String(safeSlideIndex + 1).padStart(2, '0')}/{String(Math.max(slides.length, 1)).padStart(2, '0')}
          </span>
          <span aria-hidden="true" className="text-[#3A4356]">
            ·
          </span>
          <span className="text-[#8E9BB0]">
            {selectedWordIndices.length === 0 ? (
              <>
                <span className="sm:hidden">Toque em uma palavra</span>
                <span className="hidden sm:inline">
                  Clique em uma palavra (Shift+Clique para múltiplas)
                </span>
              </>
            ) : selectedWordIndices.length === 1 ? (
              '1 palavra selecionada · arraste ou use o inspetor'
            ) : (
              `${selectedWordIndices.length} palavras selecionadas`
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {selectedWordIndices.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => onAlignWordsCenter(safeSlideIndex, selectedWordIndices)}
                className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-[#465675] hover:text-white whitespace-nowrap"
              >
                <Crosshair className="h-3 w-3" />
                <span>Alinhar ao centro</span>
              </button>
              <button
                type="button"
                onClick={() => onResetWordPositions(safeSlideIndex, selectedWordIndices)}
                className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-[#465675] hover:text-white whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Resetar posição</span>
              </button>
              <button
                type="button"
                onClick={() => onResetWordStyles(safeSlideIndex, selectedWordIndices)}
                className="flex items-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-[#465675] hover:text-white whitespace-nowrap"
              >
                <Eraser className="h-3 w-3" />
                <span>Resetar estilo</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => onProjectSlide(song.id, safeSlideIndex)}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              isFocusedLive
                ? 'border-red-500/70 bg-red-600/20 text-red-200'
                : 'border-blue-500/60 bg-blue-600/20 text-blue-200 hover:bg-blue-600/30'
            }`}
          >
            <Radio className="h-3 w-3" />
            <span>{isFocusedLive ? 'No Ar' : 'Projetar slide'}</span>
          </button>
        </div>
      </div>

      {/* Main 16:9 Interactive Canvas Stage */}
      <div
        className="flex flex-1 items-center justify-center overflow-auto p-2.5 sm:p-6"
        onClick={() => {
          if (selectedWordIndices.length > 0) {
            onSelectWords([]);
          }
        }}
      >
        {slides.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#262D3D] p-8 text-center text-xs text-[#7C889F]">
            Adicione letras na aba Editar Letra para personalizar palavras neste estúdio 16:9.
          </div>
        ) : (
          <div
            ref={canvasRef}
            data-testid="word-studio-canvas"
            className="stage-container relative aspect-video w-full max-w-[920px] touch-none overflow-hidden rounded-lg border border-[#2F3A50] bg-black shadow-2xl select-none"
            onClick={(e) => {
              e.stopPropagation();
              onSelectWords([]);
            }}
          >
            <StageBackground background={style.background} animated={false} />

            {/* Subtle magnetic center alignment guides while dragging */}
            {isDragging && (
              <div className="pointer-events-none absolute inset-0 z-30">
                <div
                  data-testid="studio-guide-x"
                  data-active={magneticGuides.x ? 'true' : 'false'}
                  className={`absolute bottom-0 top-0 left-1/2 -translate-x-1/2 border-l transition-opacity ${
                    magneticGuides.x
                      ? 'border-cyan-400 opacity-90'
                      : 'border-dashed border-white/15 opacity-60'
                  }`}
                />
                <div
                  data-testid="studio-guide-y"
                  data-active={magneticGuides.y ? 'true' : 'false'}
                  className={`absolute left-0 right-0 top-1/2 -translate-y-1/2 border-t transition-opacity ${
                    magneticGuides.y
                      ? 'border-cyan-400 opacity-90'
                      : 'border-dashed border-white/15 opacity-60'
                  }`}
                />
              </div>
            )}

            {/* Word-level interactive stage layer */}
            <div className={`relative z-20 flex h-full w-full flex-col justify-center px-[7cqw] py-[5cqw] ${justifyClass}`}>
              <div
                className={`flex w-full max-w-full flex-col ${justifyClass}`}
                style={{
                  ...baseTypographyStyle,
                  gap: `${kinetic.lineGapEm}em`,
                }}
              >
                {lines.map((line) => {
                  const flexJustify =
                    kinetic.layoutMode === 'stepped' || kinetic.layoutMode === 'alternating'
                      ? line.lineIndex % 2 === 0
                        ? 'justify-start'
                        : 'justify-end'
                      : style.textAlign === 'left'
                        ? 'justify-start'
                        : style.textAlign === 'right'
                          ? 'justify-end'
                          : 'justify-center';

                  const posterBarStyle = buildPosterBarStyle(kinetic);

                  return (
                    <div
                      key={`studio-line-${line.lineIndex}`}
                      className="max-w-full text-balance"
                      style={getLineLayoutStyle(line, lines.length)}
                    >
                      <span
                        className={`inline-flex flex-wrap items-baseline gap-x-[0.28em] ${flexJustify}`}
                        style={posterBarStyle}
                      >
                        {line.words.map((word, wArrIdx) => {
                          const override = wordOverrides[word.index];
                          const isSelected = selectedWordIndices.includes(word.index);
                          const isPrimary = primarySelectedIndex === word.index;
                          const hasCustomWord = hasNonEmptyWordOverride(override);
                          const isEditorialLastWord =
                            kinetic.visualStyle === 'editorial-italic' &&
                            line.words.length > 0 &&
                            wArrIdx === line.words.length - 1;
                          const posStyle = buildWordPositionStyle(override);
                          const visualStyle = buildWordVisualStyle(
                            word,
                            line.isHeroLine,
                            style,
                            kinetic,
                            override,
                            isEditorialLastWord,
                          );

                          return (
                            <span
                              key={`studio-word-${word.index}`}
                              className="relative inline-block"
                              style={posStyle}
                            >
                              <button
                                type="button"
                                data-studio-word-index={word.index}
                                aria-label={`Selecionar palavra "${word.text}"`}
                                aria-pressed={isSelected}
                                onClick={(e) => e.stopPropagation()}
                                onPointerDown={(e) => handleWordPointerDown(e, word.index)}
                                onPointerMove={handleWordPointerMove}
                                onPointerUp={finishDrag}
                                onPointerCancel={finishDrag}
                                className={`relative inline-block touch-none rounded px-[0.06em] transition-shadow focus:outline-none ${
                                  isSelected
                                    ? 'cursor-grab border-2 border-dashed border-cyan-400 bg-cyan-500/10 active:cursor-grabbing'
                                    : hasCustomWord
                                      ? 'cursor-pointer border border-dashed border-purple-400/50 hover:border-cyan-300/80'
                                      : 'cursor-pointer border border-transparent hover:border-dashed hover:border-white/40'
                                }`}
                              >
                                <span className="inline-block" style={visualStyle}>
                                  {word.text}
                                </span>
                              </button>

                              {/* Corner resize handle on primary selected word */}
                              {isPrimary && (
                                <button
                                  type="button"
                                  data-testid="word-resize-handle"
                                  aria-label={`Redimensionar palavra "${word.text}"`}
                                  title="Arraste para redimensionar esta palavra"
                                  onClick={(e) => e.stopPropagation()}
                                  onPointerDown={(e) => handleResizePointerDown(e, word.index)}
                                  onPointerMove={handleResizePointerMove}
                                  onPointerUp={finishResize}
                                  onPointerCancel={finishResize}
                                  className="absolute -bottom-1.5 -right-1.5 z-40 h-3.5 w-3.5 touch-none cursor-nwse-resize rounded-sm border border-white bg-cyan-500 shadow-md hover:scale-110"
                                />
                              )}
                            </span>
                          );
                        })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Slide Selector Strip */}
      <div className="shrink-0 border-t border-[#232936] bg-[#0D1017] px-3 sm:px-5 py-2">
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {slides.map((text, idx) => {
            const isFocused = idx === safeSlideIndex;
            const isLive = liveSongId === song.id && liveSlideIndex === idx;
            const isCustomized =
              song.styleMode === 'custom' && hasSlideCustomization(song.slideOverrides[idx]);

            return (
              <button
                key={`studio-strip-${song.id}-${idx}`}
                type="button"
                onClick={() => {
                  onFocusSlide(idx);
                  onSelectWords([]);
                }}
                aria-pressed={isFocused}
                className={`w-32 sm:w-40 shrink-0 rounded-md border px-2 sm:px-2.5 py-1.5 sm:py-2 text-left transition-colors ${
                  isFocused
                    ? 'border-blue-500 bg-[#182133]'
                    : 'border-[#232936] bg-[#121620] hover:border-[#3A4660]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono-tabular text-[11px] font-semibold text-[#CBD5E1]">
                    Slide {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="flex items-center gap-1">
                    {isCustomized && (
                      <Sparkles
                        aria-label="Slide personalizado"
                        className="h-3 w-3 text-purple-400"
                      />
                    )}
                    {isLive && (
                      <span className="text-[10px] font-bold text-red-400">NO AR</span>
                    )}
                  </div>
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-[#8E9BB0]">
                  {stripHighlightMarkers(text)}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
