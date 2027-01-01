import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Globe,
  Image as ImageIcon,
  Layers,
  Palette,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  ACCENT_GOOGLE_FONTS,
  ANIMATED_BACKGROUND_PRESETS,
  CURATED_GOOGLE_FONTS,
  GRADIENT_PRESETS,
  GRANULARITY_OPTIONS,
  KINETIC_EASING_OPTIONS,
  KINETIC_LAYOUT_OPTIONS,
  TRANSITION_OPTIONS,
  type AnimationGranularity,
  type BackgroundConfig,
  type BackgroundType,
  type KineticConfig,
  type KineticEasing,
  type KineticLayoutMode,
  type LiveProjectionState,
  type SavedCustomPreset,
  type SlideStyle,
  type Song,
  type TextAlignment,
  type TransitionEffect,
  type WordOverride,
} from '../types/presentation';
import { createDefaultKineticConfig, KINETIC_STYLE_PRESETS } from '../utils/defaultData';
import { loadGoogleFont, loadGoogleFonts } from '../utils/googleFonts';
import { buildKineticLines } from '../utils/kineticParser';
import { resolveEffectiveSlide } from '../utils/styleResolver';
import { ProjectionStage } from './ProjectionStage';
import { WordInspectorSection } from './WordInspectorSection';

export type StyleEditScope = 'song' | 'slide';
type InspectorTab = 'typography' | 'background' | 'animations';

interface StyleInspectorPanelProps {
  liveState: LiveProjectionState;
  song: Song | null;
  globalStyle: SlideStyle;
  focusedSlideIndex: number;
  focusedSlideText: string;
  totalSlides: number;
  editScope: StyleEditScope;
  onEditScopeChange: (scope: StyleEditScope) => void;
  selectedWordIndices: number[];
  onClearWordSelection: () => void;
  onUpdateActiveStyle: (updater: (prev: SlideStyle) => SlideStyle) => void;
  onClearSlideStyleOverride: (slideIndex: number) => void;
  onUpdateWordOverrides: (
    slideIndex: number,
    wordIndices: number[],
    patch: Partial<WordOverride>,
  ) => void;
  onNudgeWords: (slideIndex: number, wordIndices: number[], dx: number, dy: number) => void;
  onAlignWordsCenter: (slideIndex: number, wordIndices: number[]) => void;
  onResetWordPositions: (slideIndex: number, wordIndices: number[]) => void;
  onResetWordStyles: (slideIndex: number, wordIndices: number[]) => void;
  savedCustomPresets: SavedCustomPreset[];
  onApplySavedPreset: (presetId: string) => void;
  onPromoteToGlobal: () => void;
  onPreviewTransition: () => void;
}

const TEXT_SWATCHES = ['#FFFFFF', '#141414', '#FEF3C7', '#93C5FD', '#FDE047'];
const ACCENT_SWATCHES = ['#9333EA', '#A855F7', '#FDE047', '#60A5FA', '#F43F5E'];
const SOLID_BG_SWATCHES = ['#000000', '#090D16', '#5B17C8', '#F2F2F2', '#170B12', '#071713'];

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler a imagem.'));
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        const maxWidth = 1600;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function StyleInspectorPanel({
  liveState,
  song,
  globalStyle,
  focusedSlideIndex,
  focusedSlideText,
  totalSlides,
  editScope,
  onEditScopeChange,
  selectedWordIndices,
  onClearWordSelection,
  onUpdateActiveStyle,
  onClearSlideStyleOverride,
  onUpdateWordOverrides,
  onNudgeWords,
  onAlignWordsCenter,
  onResetWordPositions,
  onResetWordStyles,
  savedCustomPresets,
  onApplySavedPreset,
  onPromoteToGlobal,
  onPreviewTransition,
}: StyleInspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('typography');
  const [customFontInput, setCustomFontInput] = useState('');
  const [customAccentFontInput, setCustomAccentFontInput] = useState('');
  const [includePresetColors, setIncludePresetColors] = useState(true);
  const [promotedFeedback, setPromotedFeedback] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activeTab !== 'animations') return;
    loadGoogleFonts([
      'Inter',
      ...KINETIC_STYLE_PRESETS.map((preset) => preset.swatchFontFamily),
    ]);
  }, [activeTab]);

  const safeSlideIndex =
    totalSlides === 0 ? 0 : Math.max(0, Math.min(focusedSlideIndex, totalSlides - 1));
  const isCustomMode = song?.styleMode === 'custom';
  const resolvedFocused = song
    ? resolveEffectiveSlide(song, globalStyle, safeSlideIndex)
    : {
        style: globalStyle,
        wordOverrides: {},
        hasSlideStyleOverride: false,
        hasWordOverrides: false,
        hasAnySlideCustomization: false,
      };

  const editingStyle: SlideStyle = !song || !isCustomMode
    ? globalStyle
    : editScope === 'slide'
      ? resolvedFocused.style
      : (song.customStyle ?? globalStyle);

  const kinetic = editingStyle.kinetic ?? createDefaultKineticConfig();

  const showingWordInspector = Boolean(
    song && isCustomMode && selectedWordIndices.length > 0 && totalSlides > 0,
  );

  // Extract word labels for the WordInspectorSection header
  const selectedWordLabels: string[] = [];
  if (showingWordInspector) {
    const lines = buildKineticLines(
      focusedSlideText,
      (resolvedFocused.style.kinetic ?? createDefaultKineticConfig()).layoutMode,
    );
    const wordMap = new Map<number, string>();
    for (const line of lines) {
      for (const w of line.words) {
        wordMap.set(w.index, w.text);
      }
    }
    for (const idx of selectedWordIndices) {
      selectedWordLabels.push(wordMap.get(idx) ?? `#${idx + 1}`);
    }
  }

  const primaryWordOverride =
    selectedWordIndices.length > 0
      ? resolvedFocused.wordOverrides[selectedWordIndices[selectedWordIndices.length - 1]]
      : undefined;

  const handleLoadCustomFont = () => {
    const trimmed = customFontInput.trim();
    if (!trimmed) return;
    loadGoogleFont(trimmed);
    onUpdateActiveStyle((prev) => ({ ...prev, fontFamily: trimmed }));
    setCustomFontInput('');
  };

  const handleLoadCustomAccentFont = () => {
    const trimmed = customAccentFontInput.trim();
    if (!trimmed) return;
    loadGoogleFont(trimmed);
    updateKinetic({ accentFontFamily: trimmed });
    setCustomAccentFontInput('');
  };

  const handleImageUpload = async (file: File) => {
    try {
      const compressedDataUrl = await compressImageFile(file);
      onUpdateActiveStyle((prev) => ({
        ...prev,
        background: {
          ...prev.background,
          type: 'image',
          imageUrl: compressedDataUrl,
        },
      }));
    } catch {
      // Ignore read failure
    }
  };

  const handlePromote = () => {
    onPromoteToGlobal();
    setPromotedFeedback(true);
    setTimeout(() => setPromotedFeedback(false), 2000);
  };

  const updateBackground = (patch: Partial<BackgroundConfig>) => {
    onUpdateActiveStyle((prev) => ({
      ...prev,
      background: {
        ...prev.background,
        ...patch,
      },
    }));
  };

  const updateKinetic = (patch: Partial<KineticConfig>) => {
    onUpdateActiveStyle((prev) => ({
      ...prev,
      kinetic: {
        ...(prev.kinetic ?? createDefaultKineticConfig()),
        ...patch,
      },
    }));
  };

  const statusLabel = liveState.isBlackout
    ? 'BLACKOUT'
    : liveState.isCleared
      ? 'TEXTO LIMPO'
      : liveState.bible
        ? 'BÍBLIA NO AR'
        : liveState.totalSlides > 0
          ? `NO AR · ${liveState.slideIndex + 1}/${liveState.totalSlides}`
          : 'AGUARDANDO';

  const statusColor = liveState.isBlackout
    ? 'text-red-400'
    : liveState.isCleared
      ? 'text-amber-400'
      : 'text-emerald-400';

  const isCustomFontSelected = !CURATED_GOOGLE_FONTS.includes(editingStyle.fontFamily);
  const isCustomAccentFontSelected = !ACCENT_GOOGLE_FONTS.includes(kinetic.accentFontFamily);

  return (
    <aside
      aria-label="Preview ao vivo e customização visual"
      className="flex h-full flex-col border-l border-[#232936] bg-[#11141B]"
    >
      {/* Top 16:9 Live Preview Monitor */}
      <div className="shrink-0 border-b border-[#232936] p-2.5 lg:p-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white">Preview Ao Vivo</span>
          <span className={`font-mono-tabular text-[11px] font-semibold ${statusColor}`}>
            {statusLabel}
          </span>
        </div>

        <div className="mx-auto w-full max-w-[290px] sm:max-w-[380px] lg:max-w-none overflow-hidden rounded-lg border border-[#2A3244] bg-black">
          <ProjectionStage
            testId="operator-live-preview"
            slideText={liveState.slideText}
            style={liveState.style}
            wordOverrides={liveState.wordOverrides}
            bible={liveState.bible}
            showTransparentCheckerboard
            isBlackout={liveState.isBlackout}
            isCleared={liveState.isCleared}
            revision={liveState.revision}
            className="aspect-video w-full"
          />
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#7C889F]">
          <span className="truncate">
            {liveState.bible
              ? `Bíblia · ${liveState.bible.reference}`
              : liveState.songTitle || 'Sem música ativa'}
          </span>
          <span className="font-mono-tabular shrink-0">
            {liveState.bible
              ? liveState.bible.layout === 'lower-third'
                ? 'Lower Third · OBS'
                : 'Bíblia · 16:9'
              : `${liveState.styleMode === 'custom' ? 'Personalizada' : 'Global'} · 16:9`}
          </span>
        </div>
      </div>

      {/* Contextual Body: Word Inspector OR Global/Song/Slide Style Inspector */}
      {showingWordInspector ? (
        <WordInspectorSection
          selectedWordIndices={selectedWordIndices}
          selectedWordLabels={selectedWordLabels}
          slideIndex={safeSlideIndex}
          baseStyle={resolvedFocused.style}
          primaryOverride={primaryWordOverride}
          onClearSelection={onClearWordSelection}
          onUpdateWords={(patch) =>
            onUpdateWordOverrides(safeSlideIndex, selectedWordIndices, patch)
          }
          onNudgeWords={(dx, dy) => onNudgeWords(safeSlideIndex, selectedWordIndices, dx, dy)}
          onAlignCenter={() => onAlignWordsCenter(safeSlideIndex, selectedWordIndices)}
          onResetPosition={() => onResetWordPositions(safeSlideIndex, selectedWordIndices)}
          onResetStyle={() => onResetWordStyles(safeSlideIndex, selectedWordIndices)}
        />
      ) : (
        <>
          {/* Style Target Scope Header */}
          <div className="shrink-0 border-b border-[#232936] bg-[#0D1017] px-3 py-2 lg:px-3.5 lg:py-2.5">
            {!song || !isCustomMode ? (
              <div className="flex items-start gap-2">
                <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white">Editando: Padrão Global</p>
                  <p className="text-[11px] text-[#7C889F]">
                    Visual padrão aplicado às músicas no modo Padrão Global.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-purple-200">
                    <Sparkles className="h-3 w-3 text-purple-400" />
                    <span>Personalização da Música</span>
                  </span>
                  {editScope === 'slide' && resolvedFocused.hasSlideStyleOverride && (
                    <button
                      type="button"
                      onClick={() => onClearSlideStyleOverride(safeSlideIndex)}
                      className="flex items-center gap-1 text-[10px] font-medium text-purple-300 hover:text-white"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>Usar base</span>
                    </button>
                  )}
                </div>

                {/* Scope Toggle: Base da Música vs Slide Individual */}
                <div
                  role="group"
                  aria-label="Escopo da edição personalizada"
                  className="grid grid-cols-2 gap-1 rounded-md border border-[#232936] bg-[#090B0F] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={editScope === 'song'}
                    onClick={() => onEditScopeChange('song')}
                    className={`rounded py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      editScope === 'song'
                        ? 'bg-[#222A3B] text-white'
                        : 'text-[#8E9BB0] hover:text-white'
                    }`}
                  >
                    Base da Música
                  </button>
                  <button
                    type="button"
                    disabled={totalSlides === 0}
                    aria-pressed={editScope === 'slide'}
                    onClick={() => onEditScopeChange('slide')}
                    className={`rounded py-1 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
                      editScope === 'slide'
                        ? 'bg-purple-600/30 text-purple-100'
                        : 'text-[#8E9BB0] hover:text-white'
                    }`}
                  >
                    Slide {String(safeSlideIndex + 1).padStart(2, '0')}
                    {resolvedFocused.hasSlideStyleOverride ? ' · Custom' : ''}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Inspector Section Tabs */}
          <div
            role="tablist"
            aria-label="Seções de customização visual"
            className="grid shrink-0 grid-cols-3 border-b border-[#232936] bg-[#0D1017] p-1.5 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'typography'}
              onClick={() => setActiveTab('typography')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'typography'
                  ? 'bg-[#202738] text-white'
                  : 'text-[#8E9BB0] hover:text-white'
              }`}
            >
              <Type className="h-3.5 w-3.5" />
              <span>Tipografia</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'background'}
              onClick={() => setActiveTab('background')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'background'
                  ? 'bg-[#202738] text-white'
                  : 'text-[#8E9BB0] hover:text-white'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Fundo</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'animations'}
              onClick={() => setActiveTab('animations')}
              className={`flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'animations'
                  ? 'bg-[#202738] text-white'
                  : 'text-[#8E9BB0] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Animações</span>
            </button>
          </div>

          {/* Scrollable Tab Controls */}
          <div className="flex-1 overflow-y-auto p-3 lg:p-3.5 space-y-3 lg:space-y-3.5">
            {activeTab === 'typography' && (
              <>
                {/* Google Fonts Selector */}
                <div className="space-y-2">
                  <label htmlFor="font-family-select" className="block text-xs font-medium text-[#CBD5E1]">
                    Fonte Principal (Google Fonts)
                  </label>
                  <select
                    id="font-family-select"
                    value={editingStyle.fontFamily}
                    onChange={(e) => {
                      const nextFont = e.target.value;
                      loadGoogleFont(nextFont);
                      onUpdateActiveStyle((prev) => ({ ...prev, fontFamily: nextFont }));
                    }}
                    className="w-full rounded-md border border-[#2A3244] bg-[#0B0E14] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    {isCustomFontSelected && (
                      <option value={editingStyle.fontFamily}>
                        {editingStyle.fontFamily} (Personalizada)
                      </option>
                    )}
                    {CURATED_GOOGLE_FONTS.map((font) => (
                      <option key={font} value={font}>
                        {font}
                      </option>
                    ))}
                  </select>

                  {/* Custom Google Font Loader */}
                  <div className="flex gap-1.5">
                    <label htmlFor="custom-google-font" className="sr-only">
                      Digite o nome de qualquer fonte do Google Fonts
                    </label>
                    <input
                      id="custom-google-font"
                      type="text"
                      value={customFontInput}
                      onChange={(e) => setCustomFontInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleLoadCustomFont();
                        }
                      }}
                      placeholder="Qualquer Google Font (ex: Raleway)"
                      className="min-w-0 flex-1 rounded-md border border-[#2A3244] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white placeholder-[#5D6980] focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleLoadCustomFont}
                      className="rounded-md border border-[#2C3548] bg-[#181E2B] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] transition-colors hover:bg-[#232C3F] hover:text-white whitespace-nowrap shrink-0"
                    >
                      Carregar
                    </button>
                  </div>
                </div>

                {/* Responsive Font Size Slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="font-size-slider" className="font-medium text-[#CBD5E1]">
                      Tamanho proporcional
                    </label>
                    <span className="font-mono-tabular text-[#94A3B8]">
                      {editingStyle.fontSizeVw.toFixed(1)} vw
                    </span>
                  </div>
                  <input
                    id="font-size-slider"
                    type="range"
                    min={2.5}
                    max={9.5}
                    step={0.1}
                    value={editingStyle.fontSizeVw}
                    onChange={(e) =>
                      onUpdateActiveStyle((prev) => ({
                        ...prev,
                        fontSizeVw: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-blue-600"
                  />
                </div>

                {/* Weight & Uppercase */}
                <div className="space-y-2.5">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#CBD5E1]">Peso</span>
                    <div className="grid grid-cols-5 gap-1 rounded-md border border-[#232936] bg-[#0B0E14] p-0.5">
                      {(
                        [
                          { val: 300, label: 'Leve' },
                          { val: 400, label: 'Norm' },
                          { val: 600, label: 'Semi' },
                          { val: 700, label: 'Bold' },
                          { val: 800, label: 'Extra' },
                        ] as const
                      ).map((w) => (
                        <button
                          key={w.val}
                          type="button"
                          onClick={() =>
                            onUpdateActiveStyle((prev) => ({ ...prev, fontWeight: w.val }))
                          }
                          aria-pressed={editingStyle.fontWeight === w.val}
                          className={`rounded py-1 text-[10px] font-medium transition-colors whitespace-nowrap ${
                            editingStyle.fontWeight === w.val
                              ? 'bg-[#222A3B] text-white'
                              : 'text-[#8E9BB0] hover:text-white'
                          }`}
                        >
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#CBD5E1]">Estilo</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateActiveStyle((prev) => ({ ...prev, uppercase: !prev.uppercase }))
                      }
                      aria-pressed={editingStyle.uppercase}
                      className={`w-full rounded-md border py-1.5 text-xs font-medium transition-colors ${
                        editingStyle.uppercase
                          ? 'border-blue-500/70 bg-blue-600/20 text-blue-200'
                          : 'border-[#232936] bg-[#0B0E14] text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      CAIXA ALTA (AA)
                    </button>
                  </div>
                </div>

                {/* Alignment & Text Color */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#CBD5E1]">Alinhamento</span>
                    <div className="grid grid-cols-3 gap-1 rounded-md border border-[#232936] bg-[#0B0E14] p-0.5">
                      {(
                        [
                          { val: 'left' as TextAlignment, label: 'Alinhar à esquerda', Icon: AlignLeft },
                          { val: 'center' as TextAlignment, label: 'Centralizar texto', Icon: AlignCenter },
                          { val: 'right' as TextAlignment, label: 'Alinhar à direita', Icon: AlignRight },
                        ] as const
                      ).map(({ val, label, Icon }) => (
                        <button
                          key={val}
                          type="button"
                          aria-label={label}
                          aria-pressed={editingStyle.textAlign === val}
                          onClick={() =>
                            onUpdateActiveStyle((prev) => ({ ...prev, textAlign: val }))
                          }
                          className={`flex items-center justify-center rounded py-1.5 transition-colors ${
                            editingStyle.textAlign === val
                              ? 'bg-[#222A3B] text-white'
                              : 'text-[#8E9BB0] hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="text-color-picker" className="block text-xs font-medium text-[#CBD5E1]">
                      Cor do texto
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        id="text-color-picker"
                        type="color"
                        value={editingStyle.textColor}
                        onChange={(e) =>
                          onUpdateActiveStyle((prev) => ({ ...prev, textColor: e.target.value }))
                        }
                        className="h-8 w-9 cursor-pointer rounded border border-[#2A3244] bg-[#0B0E14] p-0.5"
                      />
                      <div className="flex flex-wrap items-center gap-1">
                        {TEXT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Cor do texto ${hex}`}
                            onClick={() =>
                              onUpdateActiveStyle((prev) => ({ ...prev, textColor: hex }))
                            }
                            className={`h-5 w-5 rounded border ${
                              editingStyle.textColor.toLowerCase() === hex.toLowerCase()
                                ? 'border-blue-400 scale-110'
                                : 'border-[#334155]'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Drop Shadow & Stroke */}
                <div className="space-y-2.5 border-t border-[#232936] pt-3">
                  <div className="space-y-1.5">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-[#CBD5E1]">
                      <span>Sombra projetada (Drop Shadow)</span>
                      <input
                        type="checkbox"
                        checked={editingStyle.textShadow}
                        onChange={(e) =>
                          onUpdateActiveStyle((prev) => ({
                            ...prev,
                            textShadow: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-blue-600"
                      />
                    </label>
                    {editingStyle.textShadow && (
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-[#7C889F]">Intensidade</span>
                        <input
                          type="range"
                          aria-label="Intensidade da sombra"
                          min={1}
                          max={3}
                          step={0.5}
                          value={editingStyle.textShadowIntensity}
                          onChange={(e) =>
                            onUpdateActiveStyle((prev) => ({
                              ...prev,
                              textShadowIntensity: Number(e.target.value),
                            }))
                          }
                          className="flex-1 accent-blue-600"
                        />
                        <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                          {editingStyle.textShadowIntensity.toFixed(1)}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-[#CBD5E1]">
                      <span>Contorno do texto (Stroke)</span>
                      <input
                        type="checkbox"
                        checked={editingStyle.textStroke}
                        onChange={(e) =>
                          onUpdateActiveStyle((prev) => ({
                            ...prev,
                            textStroke: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 accent-blue-600"
                      />
                    </label>
                    {editingStyle.textStroke && (
                      <div className="flex items-center gap-2.5">
                        <input
                          type="color"
                          aria-label="Cor do contorno"
                          value={editingStyle.textStrokeColor}
                          onChange={(e) =>
                            onUpdateActiveStyle((prev) => ({
                              ...prev,
                              textStrokeColor: e.target.value,
                            }))
                          }
                          className="h-7 w-8 cursor-pointer rounded border border-[#2A3244] bg-[#0B0E14] p-0.5"
                        />
                        <input
                          type="range"
                          aria-label="Espessura do contorno"
                          min={1}
                          max={4}
                          step={0.5}
                          value={editingStyle.textStrokeWidth}
                          onChange={(e) =>
                            onUpdateActiveStyle((prev) => ({
                              ...prev,
                              textStrokeWidth: Number(e.target.value),
                            }))
                          }
                          className="flex-1 accent-blue-600"
                        />
                        <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                          {editingStyle.textStrokeWidth.toFixed(1)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'background' && (
              <>
                {/* Background Type Selector */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#CBD5E1]">Tipo de fundo</span>
                  <div className="grid grid-cols-4 gap-1 rounded-md border border-[#232936] bg-[#0B0E14] p-0.5">
                    {(
                      [
                        { type: 'solid' as BackgroundType, label: 'Sólido' },
                        { type: 'gradient' as BackgroundType, label: 'Gradiente' },
                        { type: 'image' as BackgroundType, label: 'Imagem' },
                        { type: 'animated' as BackgroundType, label: 'Animado' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.type}
                        type="button"
                        aria-pressed={editingStyle.background.type === item.type}
                        onClick={() => updateBackground({ type: item.type })}
                        className={`rounded py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          editingStyle.background.type === item.type
                            ? 'bg-[#222A3B] text-white'
                            : 'text-[#8E9BB0] hover:text-white'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Type-specific background controls */}
                {editingStyle.background.type === 'solid' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="solid-bg-color" className="text-xs text-[#CBD5E1]">
                        Cor de fundo
                      </label>
                      <input
                        id="solid-bg-color"
                        type="color"
                        value={editingStyle.background.solidColor}
                        onChange={(e) => updateBackground({ solidColor: e.target.value })}
                        className="h-8 w-14 cursor-pointer rounded border border-[#2A3244] bg-[#0B0E14] p-0.5"
                      />
                    </div>
                    <div className="grid grid-cols-6 gap-2">
                      {SOLID_BG_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Cor sólida ${hex}`}
                          onClick={() => updateBackground({ solidColor: hex })}
                          className={`h-8 rounded-md border ${
                            editingStyle.background.solidColor.toLowerCase() === hex.toLowerCase()
                              ? 'border-blue-400 ring-1 ring-blue-400'
                              : 'border-[#2D364A]'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {editingStyle.background.type === 'gradient' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label htmlFor="grad-start" className="block text-[11px] text-[#94A3B8]">
                          Cor inicial
                        </label>
                        <input
                          id="grad-start"
                          type="color"
                          value={editingStyle.background.gradientStart}
                          onChange={(e) => updateBackground({ gradientStart: e.target.value })}
                          className="h-8 w-full cursor-pointer rounded border border-[#2A3244] bg-[#0B0E14] p-0.5"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="grad-end" className="block text-[11px] text-[#94A3B8]">
                          Cor final
                        </label>
                        <input
                          id="grad-end"
                          type="color"
                          value={editingStyle.background.gradientEnd}
                          onChange={(e) => updateBackground({ gradientEnd: e.target.value })}
                          className="h-8 w-full cursor-pointer rounded border border-[#2A3244] bg-[#0B0E14] p-0.5"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="grad-angle" className="text-[#CBD5E1]">
                          Ângulo
                        </label>
                        <span className="font-mono-tabular text-[#94A3B8]">
                          {editingStyle.background.gradientAngle}°
                        </span>
                      </div>
                      <input
                        id="grad-angle"
                        type="range"
                        min={0}
                        max={360}
                        step={5}
                        value={editingStyle.background.gradientAngle}
                        onChange={(e) =>
                          updateBackground({ gradientAngle: Number(e.target.value) })
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-[11px] text-[#94A3B8]">Presets rápidos</span>
                      <div className="grid grid-cols-5 gap-1.5">
                        {GRADIENT_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            title={preset.label}
                            aria-label={`Gradiente ${preset.label}`}
                            onClick={() =>
                              updateBackground({
                                gradientStart: preset.start,
                                gradientEnd: preset.end,
                                gradientAngle: preset.angle,
                              })
                            }
                            className="h-8 rounded-md border border-[#2E384D] transition-transform hover:scale-105"
                            style={{
                              backgroundImage: `linear-gradient(${preset.angle}deg, ${preset.start}, ${preset.end})`,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {editingStyle.background.type === 'image' && (
                  <div className="space-y-3">
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      aria-label="Carregar imagem de fundo local"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleImageUpload(file);
                        e.target.value = '';
                      }}
                    />

                    {editingStyle.background.imageUrl ? (
                      <div className="space-y-2.5">
                        <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-[#2A3244] bg-black">
                          <img
                            src={editingStyle.background.imageUrl}
                            alt="Miniatura do fundo selecionado"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => imageInputRef.current?.click()}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#2C3548] bg-[#181E2B] py-1.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#222A3C]"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>Trocar imagem</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => updateBackground({ imageUrl: null })}
                            aria-label="Remover imagem de fundo"
                            className="flex items-center justify-center gap-1 rounded-md border border-[#2C3548] bg-[#181E2B] px-3 py-1.5 text-xs text-red-400 hover:bg-red-950/60"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#313B50] bg-[#0B0E14] px-4 py-6 text-center transition-colors hover:border-blue-500/70 hover:bg-[#101520]"
                      >
                        <ImageIcon className="h-6 w-6 text-[#64748B]" />
                        <span className="text-xs font-medium text-[#E2E8F0]">
                          Carregar imagem local
                        </span>
                        <span className="text-[11px] text-[#7C889F]">
                          JPG, PNG ou WebP · salva junto na apresentação
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {editingStyle.background.type === 'animated' && (
                  <div className="space-y-2">
                    <span className="block text-[11px] text-[#94A3B8]">
                      Fundos animados e texturizados em CSS
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {ANIMATED_BACKGROUND_PRESETS.map((preset) => {
                        const selected = editingStyle.background.animatedPreset === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => updateBackground({ animatedPreset: preset.id })}
                            className={`overflow-hidden rounded-lg border text-left transition-colors ${
                              selected
                                ? 'border-blue-500 ring-1 ring-blue-500'
                                : 'border-[#262D3D] hover:border-[#3E4C68]'
                            }`}
                          >
                            <div
                              className="h-10 w-full"
                              style={{ backgroundImage: preset.previewGradient }}
                            />
                            <div className="bg-[#0D1017] px-2.5 py-1.5 text-[11px] font-medium text-[#E2E8F0]">
                              {preset.label}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Contrast Scrim / Overlay Opacity */}
                <div className="space-y-2 border-t border-[#232936] pt-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="overlay-opacity-slider" className="font-medium text-[#CBD5E1]">
                      Escurecimento (Overlay)
                    </label>
                    <span className="font-mono-tabular text-[#94A3B8]">
                      {editingStyle.background.overlayOpacity}%
                    </span>
                  </div>
                  <input
                    id="overlay-opacity-slider"
                    type="range"
                    min={0}
                    max={85}
                    step={5}
                    value={editingStyle.background.overlayOpacity}
                    onChange={(e) =>
                      updateBackground({ overlayOpacity: Number(e.target.value) })
                    }
                    className="w-full accent-blue-600"
                  />
                  <p className="text-[11px] text-[#7C889F]">
                    Ajuste para garantir contraste nítido da letra sobre o fundo.
                  </p>
                </div>
              </>
            )}

            {activeTab === 'animations' && (
              <>
                {/* 1-Click Kinetic Presets (10 Styles) */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#E2E8F0]">
                        Estilos Cinéticos Prontos
                      </span>
                      <span className="font-mono-tabular text-[10px] text-[#7C889F]">
                        ({KINETIC_STYLE_PRESETS.length})
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onPreviewTransition}
                      className="flex items-center gap-1 rounded border border-[#2C3548] bg-[#181E2B] px-2 py-1 text-[11px] font-medium text-[#E2E8F0] transition-colors hover:border-blue-500/70 hover:text-white whitespace-nowrap"
                    >
                      <Play className="h-3 w-3" />
                      <span>Testar</span>
                    </button>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-[#232936] bg-[#0D1017] px-2.5 py-1.5 text-[11px] text-[#CBD5E1]">
                    <span>Aplicar também cores e fundo do estilo</span>
                    <input
                      type="checkbox"
                      data-testid="toggle-preset-colors"
                      checked={includePresetColors}
                      onChange={(e) => setIncludePresetColors(e.target.checked)}
                      className="h-3.5 w-3.5 shrink-0 accent-blue-600"
                    />
                  </label>

                  <div
                    data-testid="kinetic-presets-grid"
                    className="grid grid-cols-2 gap-2"
                  >
                    {KINETIC_STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`kinetic-preset-${preset.id}`}
                        onClick={() => {
                          onUpdateActiveStyle((prev) => {
                            const next = preset.apply(prev, includePresetColors);
                            loadGoogleFont(next.fontFamily);
                            loadGoogleFont(next.kinetic.accentFontFamily);
                            return next;
                          });
                          onPreviewTransition();
                        }}
                        className="group overflow-hidden rounded-lg border border-[#262D3D] bg-[#0D1017] text-left transition-colors hover:border-blue-500/80 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      >
                        <div
                          className="relative flex h-11 items-center justify-center overflow-hidden px-2"
                          style={{ backgroundImage: preset.swatchBackground }}
                        >
                          {preset.swatchVisual === 'editorial-italic' ? (
                            <span
                              className="truncate text-[12px] tracking-tight"
                              style={{ color: preset.swatchTextColor }}
                            >
                              <span
                                style={{
                                  fontFamily: '"Inter", sans-serif',
                                  fontWeight: 800,
                                }}
                              >
                                Luz{' '}
                              </span>
                              <span
                                style={{
                                  fontFamily: '"Instrument Serif", Georgia, serif',
                                  fontStyle: 'italic',
                                  fontWeight: 400,
                                  fontSize: '14px',
                                }}
                              >
                                eterna
                              </span>
                            </span>
                          ) : preset.swatchVisual === 'poster-bars' ? (
                            <span
                              className="inline-block truncate px-2 py-0.5 text-[12px] leading-none tracking-wide"
                              style={{
                                backgroundColor: preset.swatchAccentColor,
                                color: preset.swatchTextColor,
                                fontFamily: '"Anton", Impact, sans-serif',
                              }}
                            >
                              {preset.swatchSampleText}
                            </span>
                          ) : preset.swatchVisual === 'stage-echo' ? (
                            <div className="relative flex items-center justify-center">
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute -top-2.5 text-[12px] uppercase leading-none opacity-45"
                                style={{
                                  fontFamily: '"Archivo Black", sans-serif',
                                  color: 'transparent',
                                  WebkitTextStroke: `0.7px ${preset.swatchAccentColor}`,
                                }}
                              >
                                {preset.swatchSampleText}
                              </span>
                              <span
                                className="relative z-10 text-[12px] uppercase leading-none"
                                style={{
                                  fontFamily: '"Archivo Black", sans-serif',
                                  color: preset.swatchTextColor,
                                }}
                              >
                                {preset.swatchSampleText}
                              </span>
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute -bottom-2.5 text-[12px] uppercase leading-none opacity-45"
                                style={{
                                  fontFamily: '"Archivo Black", sans-serif',
                                  color: 'transparent',
                                  WebkitTextStroke: `0.7px ${preset.swatchAccentColor}`,
                                }}
                              >
                                {preset.swatchSampleText}
                              </span>
                            </div>
                          ) : preset.swatchVisual === 'typewriter-cursor' ? (
                            <span
                              className="flex items-center truncate text-[11px]"
                              style={{
                                fontFamily: '"Space Mono", monospace',
                                color: preset.swatchTextColor,
                              }}
                            >
                              <span>{preset.swatchSampleText}</span>
                              <span
                                aria-hidden="true"
                                className="ml-0.5 inline-block h-3 w-1.5"
                                style={{ backgroundColor: preset.swatchAccentColor }}
                              />
                            </span>
                          ) : preset.swatchVisual === 'neon-glow' ? (
                            <span
                              className="truncate text-[12px] font-bold uppercase tracking-widest"
                              style={{
                                fontFamily: '"Chakra Petch", sans-serif',
                                color: '#FFFFFF',
                                textShadow:
                                  '0 0 3px #FFFFFF, 0 0 7px #00F0FF, 0 0 13px #FF00AA',
                              }}
                            >
                              {preset.swatchSampleText}
                            </span>
                          ) : preset.id === 'acoustic-mist' ? (
                            <span
                              className="truncate text-[12px] font-light tracking-[0.26em]"
                              style={{
                                fontFamily: `"${preset.swatchFontFamily}", Georgia, serif`,
                                color: preset.swatchTextColor,
                              }}
                            >
                              {preset.swatchSampleText}
                            </span>
                          ) : (
                            <span
                              className="truncate text-[12px] font-bold tracking-tight"
                              style={{
                                fontFamily: `"${preset.swatchFontFamily}", sans-serif`,
                                color: preset.swatchAccentColor,
                              }}
                            >
                              {preset.swatchSampleText}
                            </span>
                          )}
                        </div>
                        <div className="p-2">
                          <div className="truncate text-[11px] font-semibold text-[#F1F5F9]">
                            {preset.label}
                          </div>
                          <div className="mt-0.5 line-clamp-1 text-[10px] text-[#7C889F]">
                            {preset.subtitle}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Granularity: Block / Line / Word / Char */}
                <div className="space-y-1.5 border-t border-[#232936] pt-3">
                  <span className="block text-xs font-medium text-[#CBD5E1]">
                    Animar texto por
                  </span>
                  <div className="grid grid-cols-4 gap-1 rounded-md border border-[#232936] bg-[#0B0E14] p-0.5">
                    {GRANULARITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={kinetic.granularity === opt.value}
                        onClick={() => {
                          updateKinetic({ granularity: opt.value as AnimationGranularity });
                          onPreviewTransition();
                        }}
                        className={`rounded py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          kinetic.granularity === opt.value
                            ? 'bg-[#222A3B] text-white'
                            : 'text-[#8E9BB0] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Entry & Exit Effects */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <label htmlFor="enter-effect-select" className="block text-xs font-medium text-[#CBD5E1]">
                      Entrada
                    </label>
                    <select
                      id="enter-effect-select"
                      value={editingStyle.enterEffect}
                      onChange={(e) => {
                        onUpdateActiveStyle((prev) => ({
                          ...prev,
                          enterEffect: e.target.value as TransitionEffect,
                        }));
                        onPreviewTransition();
                      }}
                      className="w-full rounded-md border border-[#2A3244] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      {TRANSITION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="exit-effect-select" className="block text-xs font-medium text-[#CBD5E1]">
                      Saída
                    </label>
                    <select
                      id="exit-effect-select"
                      value={editingStyle.exitEffect}
                      onChange={(e) =>
                        onUpdateActiveStyle((prev) => ({
                          ...prev,
                          exitEffect: e.target.value as TransitionEffect,
                        }))
                      }
                      className="w-full rounded-md border border-[#2A3244] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      {TRANSITION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Easing Curve & Timings */}
                <div className="space-y-2.5">
                  <div className="space-y-1.5">
                    <label htmlFor="kinetic-easing-select" className="block text-xs font-medium text-[#CBD5E1]">
                      Ritmo da animação (Curva)
                    </label>
                    <select
                      id="kinetic-easing-select"
                      value={kinetic.easing}
                      onChange={(e) => {
                        updateKinetic({ easing: e.target.value as KineticEasing });
                        onPreviewTransition();
                      }}
                      className="w-full rounded-md border border-[#2A3244] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      {KINETIC_EASING_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <label htmlFor="transition-duration-slider" className="text-[#CBD5E1]">
                          Duração
                        </label>
                        <span className="font-mono-tabular text-[#94A3B8]">
                          {editingStyle.transitionDurationMs}ms
                        </span>
                      </div>
                      <input
                        id="transition-duration-slider"
                        type="range"
                        min={100}
                        max={1200}
                        step={40}
                        value={editingStyle.transitionDurationMs}
                        onChange={(e) =>
                          onUpdateActiveStyle((prev) => ({
                            ...prev,
                            transitionDurationMs: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-blue-600"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <label htmlFor="stagger-delay-slider" className="text-[#CBD5E1]">
                          Atraso (Stagger)
                        </label>
                        <span className="font-mono-tabular text-[#94A3B8]">
                          {kinetic.staggerMs}ms
                        </span>
                      </div>
                      <input
                        id="stagger-delay-slider"
                        type="range"
                        min={20}
                        max={300}
                        step={10}
                        disabled={kinetic.granularity === 'block'}
                        value={kinetic.staggerMs}
                        onChange={(e) => updateKinetic({ staggerMs: Number(e.target.value) })}
                        className="w-full accent-blue-600 disabled:opacity-40"
                      />
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start justify-between gap-2.5 rounded-md border border-[#232936] bg-[#0B0E14] px-3 py-2 text-[11px] transition-colors hover:border-[#334155]">
                    <div className="min-w-0">
                      <span className="block font-medium text-[#E2E8F0]">
                        Aguardar slide anterior sair antes de entrar
                      </span>
                      <span className="mt-0.5 block text-[10px] leading-snug text-[#7C889F]">
                        O próximo slide só aparece depois que a saída anterior terminar completamente.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={editingStyle.waitForExitBeforeEnter !== false}
                      onChange={(e) =>
                        onUpdateActiveStyle((prev) => ({
                          ...prev,
                          waitForExitBeforeEnter: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#334155] bg-[#0D1017] accent-blue-600"
                    />
                  </label>
                </div>

                {/* Spatial Layout & Line Interaction */}
                <div className="space-y-2.5 border-t border-[#232936] pt-3">
                  <div className="space-y-1.5">
                    <label htmlFor="kinetic-layout-select" className="block text-xs font-medium text-[#CBD5E1]">
                      Composição e Disposição das Linhas
                    </label>
                    <select
                      id="kinetic-layout-select"
                      value={kinetic.layoutMode}
                      onChange={(e) => {
                        updateKinetic({ layoutMode: e.target.value as KineticLayoutMode });
                        onPreviewTransition();
                      }}
                      className="w-full rounded-md border border-[#2A3244] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      {KINETIC_LAYOUT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label} — {opt.description}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor="line-gap-slider" className="text-[#CBD5E1]">
                        Espaçamento entre linhas
                      </label>
                      <span className="font-mono-tabular text-[#94A3B8]">
                        {kinetic.lineGapEm.toFixed(2)} em
                      </span>
                    </div>
                    <input
                      id="line-gap-slider"
                      type="range"
                      min={0.05}
                      max={0.65}
                      step={0.03}
                      value={kinetic.lineGapEm}
                      onChange={(e) => updateKinetic({ lineGapEm: Number(e.target.value) })}
                      className="w-full accent-blue-600"
                    />
                  </div>
                </div>

                {/* Highlight / Accent Word Typography (*palavra* or 1ª linha) */}
                <div className="space-y-2.5 border-t border-[#232936] pt-3">
                  <div>
                    <span className="block text-xs font-semibold text-[#E2E8F0]">
                      Destaque de Palavras (*palavra* ou 1ª linha)
                    </span>
                    <p className="mt-0.5 text-[11px] text-[#7C889F]">
                      Use *asteriscos* na letra ou o modo Impacto + Legenda para combinar fontes.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="accent-font-select" className="block text-[11px] text-[#CBD5E1]">
                      Fonte de destaque (Google Fonts)
                    </label>
                    <select
                      id="accent-font-select"
                      value={kinetic.accentFontFamily}
                      onChange={(e) => {
                        const font = e.target.value;
                        loadGoogleFont(font);
                        updateKinetic({ accentFontFamily: font });
                      }}
                      className="w-full rounded-md border border-[#2A3244] bg-[#0B0E14] px-2.5 py-1.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                    >
                      {isCustomAccentFontSelected && (
                        <option value={kinetic.accentFontFamily}>
                          {kinetic.accentFontFamily} (Personalizada)
                        </option>
                      )}
                      {ACCENT_GOOGLE_FONTS.map((font) => (
                        <option key={font} value={font}>
                          {font}
                        </option>
                      ))}
                    </select>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        aria-label="Digite outra fonte de destaque do Google Fonts"
                        value={customAccentFontInput}
                        onChange={(e) => setCustomAccentFontInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleLoadCustomAccentFont();
                          }
                        }}
                        placeholder="Outra fonte (ex: Dancing Script)"
                        className="min-w-0 flex-1 rounded-md border border-[#2A3244] bg-[#0B0E14] px-2 py-1 text-xs text-white placeholder-[#5D6980] focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleLoadCustomAccentFont}
                        className="rounded-md border border-[#2C3548] bg-[#181E2B] px-2.5 py-1 text-xs font-medium text-[#E2E8F0] hover:bg-[#232C3F] whitespace-nowrap"
                      >
                        Usar
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="accent-color-picker" className="block text-[11px] text-[#CBD5E1]">
                        Cor de destaque
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="accent-color-picker"
                          type="color"
                          value={kinetic.accentColor}
                          onChange={(e) => updateKinetic({ accentColor: e.target.value })}
                          className="h-7 w-8 cursor-pointer rounded border border-[#2A3244] bg-[#0B0E14] p-0.5"
                        />
                        {ACCENT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Cor de destaque ${hex}`}
                            onClick={() => updateKinetic({ accentColor: hex })}
                            className={`h-5 w-5 rounded border ${
                              kinetic.accentColor.toLowerCase() === hex.toLowerCase()
                                ? 'border-white scale-110'
                                : 'border-[#334155]'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <label htmlFor="accent-scale-slider" className="text-[#CBD5E1]">
                          Escala
                        </label>
                        <span className="font-mono-tabular text-[#94A3B8]">
                          {kinetic.accentScale.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="accent-scale-slider"
                        type="range"
                        min={1.1}
                        max={2.4}
                        step={0.05}
                        value={kinetic.accentScale}
                        onChange={(e) => updateKinetic({ accentScale: Number(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Scope Footer: Saved Presets & Global Promotion */}
          <div className="shrink-0 space-y-2 border-t border-[#232936] bg-[#0D1017] p-3">
            {isCustomMode ? (
              <>
                {savedCustomPresets.length > 0 && (
                  <div className="space-y-1">
                    <label htmlFor="apply-saved-preset-select" className="sr-only">
                      Aplicar estilo personalizado salvo
                    </label>
                    <select
                      id="apply-saved-preset-select"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          onApplySavedPreset(e.target.value);
                          e.target.value = '';
                        }
                      }}
                      className="w-full rounded-md border border-[#2A3244] bg-[#141925] px-2.5 py-1.5 text-xs text-[#E2E8F0] focus:border-blue-500 focus:outline-none"
                    >
                      <option value="" disabled>
                        Aplicar estilo salvo ({savedCustomPresets.length})...
                      </option>
                      {savedCustomPresets.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handlePromote}
                  className={`flex w-full items-center justify-center gap-1.5 rounded-md border py-2 text-xs font-medium transition-colors ${
                    promotedFeedback
                      ? 'border-emerald-600/70 bg-emerald-600/20 text-emerald-300'
                      : 'border-[#2C3548] bg-[#181E2B] text-[#E2E8F0] hover:border-[#3E4C68] hover:bg-[#222B3E] hover:text-white'
                  }`}
                >
                  {promotedFeedback ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Padrão Global atualizado</span>
                    </>
                  ) : (
                    <>
                      <Layers className="h-3.5 w-3.5" />
                      <span>Definir este visual como Padrão Global</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <p className="text-[11px] leading-relaxed text-[#7C889F]">
                Todas as alterações feitas aqui atualizam o <span className="text-[#CBD5E1]">Padrão Global</span> da apresentação.
              </p>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
