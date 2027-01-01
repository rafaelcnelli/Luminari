import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bold,
  Crosshair,
  Eraser,
  Italic,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { CURATED_GOOGLE_FONTS, type SlideStyle, type WordOverride } from '../types/presentation';
import { loadGoogleFont } from '../utils/googleFonts';

interface WordInspectorSectionProps {
  selectedWordIndices: number[];
  selectedWordLabels: string[];
  slideIndex: number;
  baseStyle: SlideStyle;
  primaryOverride: WordOverride | undefined;
  onClearSelection: () => void;
  onUpdateWords: (patch: Partial<WordOverride>) => void;
  onNudgeWords: (dx: number, dy: number) => void;
  onAlignCenter: () => void;
  onResetPosition: () => void;
  onResetStyle: () => void;
}

const WORD_COLOR_SWATCHES = ['#FFFFFF', '#FDE047', '#A855F7', '#38BDF8', '#FB7185', '#141414'];
const HIGHLIGHT_BG_SWATCHES = ['#9333EA', '#EAB308', '#2563EB', '#E11D48', '#10B981', '#000000'];

export function WordInspectorSection({
  selectedWordIndices,
  selectedWordLabels,
  slideIndex,
  baseStyle,
  primaryOverride,
  onClearSelection,
  onUpdateWords,
  onNudgeWords,
  onAlignCenter,
  onResetPosition,
  onResetStyle,
}: WordInspectorSectionProps) {
  const [customFontInput, setCustomFontInput] = useState('');

  const currentFont = primaryOverride?.fontFamily ?? '';
  const isCustomFont = Boolean(currentFont && !CURATED_GOOGLE_FONTS.includes(currentFont));
  const fontScale = primaryOverride?.fontScale ?? 1;
  const currentColor = primaryOverride?.color ?? baseStyle.textColor;
  const isBold = primaryOverride?.bold ?? baseStyle.fontWeight >= 700;
  const isItalic = primaryOverride?.italic ?? false;
  const isUppercase = primaryOverride?.uppercase ?? baseStyle.uppercase;
  const highlightBg = primaryOverride?.highlightBg ?? null;
  const rotationDeg = primaryOverride?.rotationDeg ?? 0;
  const enterDelayMs = primaryOverride?.enterDelayMs ?? 0;
  const offsetX = primaryOverride?.offsetX ?? 0;
  const offsetY = primaryOverride?.offsetY ?? 0;

  const handleLoadCustomFont = () => {
    const trimmed = customFontInput.trim();
    if (!trimmed) return;
    loadGoogleFont(trimmed);
    onUpdateWords({ fontFamily: trimmed });
    setCustomFontInput('');
  };

  const selectionSummary =
    selectedWordLabels.length === 1
      ? `"${selectedWordLabels[0]}"`
      : `${selectedWordIndices.length} palavras`;

  return (
    <div
      data-testid="word-inspector-panel"
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* Contextual Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cyan-500/30 bg-cyan-950/25 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-cyan-300">
              Palavra · Slide {String(slideIndex + 1).padStart(2, '0')}
            </span>
          </div>
          <p className="truncate text-xs font-semibold text-white">{selectionSummary}</p>
        </div>
        <button
          type="button"
          onClick={onClearSelection}
          className="flex items-center gap-1 rounded-md border border-[#2E384D] bg-[#161C29] px-2.5 py-1 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-[#4A5A78] hover:text-white whitespace-nowrap shrink-0"
        >
          <Undo2 className="h-3 w-3" />
          <span>Voltar ao slide</span>
        </button>
      </div>

      {/* Scrollable Word Controls */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
        {/* Google Font */}
        <div className="space-y-2">
          <label htmlFor="word-font-select" className="block text-xs font-medium text-[#CBD5E1]">
            Fonte da palavra (Google Fonts)
          </label>
          <select
            id="word-font-select"
            value={currentFont}
            onChange={(e) => {
              const val = e.target.value;
              if (val) loadGoogleFont(val);
              onUpdateWords({ fontFamily: val || undefined });
            }}
            className="w-full rounded-md border border-[#2A3244] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
          >
            <option value="">Padrão do slide ({baseStyle.fontFamily})</option>
            {isCustomFont && (
              <option value={currentFont}>{currentFont} (Personalizada)</option>
            )}
            {CURATED_GOOGLE_FONTS.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>

          <div className="flex gap-1.5">
            <input
              type="text"
              aria-label="Digite qualquer fonte do Google Fonts para a palavra"
              value={customFontInput}
              onChange={(e) => setCustomFontInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleLoadCustomFont();
                }
              }}
              placeholder="Outra Google Font (ex: Pacifico)"
              className="min-w-0 flex-1 rounded-md border border-[#2A3244] bg-[#0B0E14] px-2.5 py-1 text-xs text-white placeholder-[#5D6980] focus:border-cyan-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleLoadCustomFont}
              className="rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] hover:bg-[#232C3F] whitespace-nowrap"
            >
              Usar
            </button>
          </div>
        </div>

        {/* Relative Size Scale Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="word-size-slider" className="font-medium text-[#CBD5E1]">
              Tamanho relativo
            </label>
            <span className="font-mono-tabular text-[#94A3B8]">
              {Math.round(fontScale * 100)}%
            </span>
          </div>
          <input
            id="word-size-slider"
            type="range"
            min={0.5}
            max={3.0}
            step={0.05}
            value={fontScale}
            onChange={(e) => onUpdateWords({ fontScale: Number(e.target.value) })}
            className="w-full accent-cyan-500"
          />
        </div>

        {/* Text Color & Quick Style Toggles */}
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="word-color-picker" className="text-xs font-medium text-[#CBD5E1]">
                Cor da palavra
              </label>
              {primaryOverride?.color && (
                <button
                  type="button"
                  onClick={() => onUpdateWords({ color: undefined })}
                  className="text-[11px] text-[#8E9BB0] hover:text-white"
                >
                  Usar do slide
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                id="word-color-picker"
                type="color"
                value={currentColor}
                onChange={(e) => onUpdateWords({ color: e.target.value })}
                className="h-8 w-9 cursor-pointer rounded border border-[#2A3244] bg-[#0B0E14] p-0.5"
              />
              <div className="flex items-center gap-1">
                {WORD_COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Cor da palavra ${hex}`}
                    onClick={() => onUpdateWords({ color: hex })}
                    className={`h-5 w-5 rounded border ${
                      currentColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-cyan-400 scale-110'
                        : 'border-[#334155]'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              aria-pressed={isBold}
              onClick={() => onUpdateWords({ bold: !isBold })}
              className={`flex items-center justify-center gap-1 rounded-md border py-1.5 text-xs font-semibold transition-colors ${
                isBold
                  ? 'border-cyan-500/70 bg-cyan-500/20 text-cyan-200'
                  : 'border-[#262D3D] bg-[#0B0E14] text-[#94A3B8] hover:text-white'
              }`}
            >
              <Bold className="h-3.5 w-3.5" />
              <span>Negrito</span>
            </button>
            <button
              type="button"
              aria-pressed={isItalic}
              onClick={() => onUpdateWords({ italic: !isItalic })}
              className={`flex items-center justify-center gap-1 rounded-md border py-1.5 text-xs font-medium transition-colors ${
                isItalic
                  ? 'border-cyan-500/70 bg-cyan-500/20 text-cyan-200'
                  : 'border-[#262D3D] bg-[#0B0E14] text-[#94A3B8] hover:text-white'
              }`}
            >
              <Italic className="h-3.5 w-3.5" />
              <span>Itálico</span>
            </button>
            <button
              type="button"
              aria-pressed={isUppercase}
              onClick={() => onUpdateWords({ uppercase: !isUppercase })}
              className={`rounded-md border py-1.5 text-xs font-medium transition-colors ${
                isUppercase
                  ? 'border-cyan-500/70 bg-cyan-500/20 text-cyan-200'
                  : 'border-[#262D3D] bg-[#0B0E14] text-[#94A3B8] hover:text-white'
              }`}
            >
              AA
            </button>
          </div>
        </div>

        {/* Highlight Background behind word */}
        <div className="space-y-2 border-t border-[#232936] pt-3">
          <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-[#CBD5E1]">
            <span>Fundo de destaque atrás da palavra</span>
            <input
              type="checkbox"
              checked={Boolean(highlightBg)}
              onChange={(e) =>
                onUpdateWords({ highlightBg: e.target.checked ? '#9333EA' : null })
              }
              className="h-4 w-4 accent-cyan-500"
            />
          </label>
          {highlightBg && (
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                aria-label="Cor do fundo de destaque da palavra"
                value={highlightBg}
                onChange={(e) => onUpdateWords({ highlightBg: e.target.value })}
                className="h-7 w-9 cursor-pointer rounded border border-[#2A3244] bg-[#0B0E14] p-0.5"
              />
              <div className="flex items-center gap-1">
                {HIGHLIGHT_BG_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Destaque ${hex}`}
                    onClick={() => onUpdateWords({ highlightBg: hex })}
                    className={`h-5 w-5 rounded border ${
                      highlightBg.toLowerCase() === hex.toLowerCase()
                        ? 'border-white scale-110'
                        : 'border-[#334155]'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Rotation & Individual Entrance Delay */}
        <div className="space-y-2.5 border-t border-[#232936] pt-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="word-rotation-slider" className="font-medium text-[#CBD5E1]">
                Rotação leve
              </label>
              <span className="font-mono-tabular text-[#94A3B8]">{rotationDeg}°</span>
            </div>
            <input
              id="word-rotation-slider"
              type="range"
              min={-30}
              max={30}
              step={1}
              value={rotationDeg}
              onChange={(e) => onUpdateWords({ rotationDeg: Number(e.target.value) })}
              className="w-full accent-cyan-500"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="word-delay-slider" className="font-medium text-[#CBD5E1]">
                Delay de entrada individual
              </label>
              <span className="font-mono-tabular text-[#94A3B8]">{enterDelayMs}ms</span>
            </div>
            <input
              id="word-delay-slider"
              type="range"
              min={0}
              max={1500}
              step={25}
              value={enterDelayMs}
              onChange={(e) => onUpdateWords({ enterDelayMs: Number(e.target.value) })}
              className="w-full accent-cyan-500"
            />
          </div>
        </div>

        {/* Fine X/Y Positioning in % */}
        <div className="space-y-2 border-t border-[#232936] pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#CBD5E1]">Posição relativa (16:9)</span>
            <span
              data-testid="word-position-readout"
              className="font-mono-tabular text-[11px] text-cyan-300"
            >
              X {offsetX >= 0 ? '+' : ''}
              {offsetX.toFixed(1)}% · Y {offsetY >= 0 ? '+' : ''}
              {offsetY.toFixed(1)}%
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              aria-label="Mover palavra para a esquerda"
              onClick={() => onNudgeWords(-1, 0)}
              className="flex items-center justify-center rounded-md border border-[#262D3D] bg-[#141925] py-1.5 text-[#CBD5E1] hover:border-[#3F4E6C] hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Mover palavra para cima"
              onClick={() => onNudgeWords(0, -1)}
              className="flex items-center justify-center rounded-md border border-[#262D3D] bg-[#141925] py-1.5 text-[#CBD5E1] hover:border-[#3F4E6C] hover:text-white"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Mover palavra para baixo"
              onClick={() => onNudgeWords(0, 1)}
              className="flex items-center justify-center rounded-md border border-[#262D3D] bg-[#141925] py-1.5 text-[#CBD5E1] hover:border-[#3F4E6C] hover:text-white"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Mover palavra para a direita"
              onClick={() => onNudgeWords(1, 0)}
              className="flex items-center justify-center rounded-md border border-[#262D3D] bg-[#141925] py-1.5 text-[#CBD5E1] hover:border-[#3F4E6C] hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Reset & Center Actions Footer */}
      <div className="shrink-0 space-y-1.5 border-t border-[#232936] bg-[#0D1017] p-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onAlignCenter}
            className="flex items-center justify-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] py-1.5 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-[#425270] hover:text-white"
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>Alinhar ao centro</span>
          </button>
          <button
            type="button"
            onClick={onResetPosition}
            className="flex items-center justify-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] py-1.5 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-[#425270] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Resetar posição</span>
          </button>
        </div>
        <button
          type="button"
          onClick={onResetStyle}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-red-900/50 bg-red-950/25 py-1.5 text-[11px] font-medium text-red-300 transition-colors hover:border-red-500/60 hover:bg-red-950/45"
        >
          <Eraser className="h-3.5 w-3.5" />
          <span>Resetar estilo da palavra</span>
        </button>
      </div>
    </div>
  );
}
