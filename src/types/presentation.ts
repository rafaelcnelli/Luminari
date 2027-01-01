export type SplitMode = 'double-newline' | 'single-newline';

export type TextAlignment = 'left' | 'center' | 'right';

export type BackgroundType = 'solid' | 'gradient' | 'image' | 'animated';

export type SongStyleMode = 'global' | 'custom';

export type AnimatedPresetId =
  | 'midnight-aurora'
  | 'golden-particles'
  | 'deep-nebula'
  | 'warm-waves'
  | 'violet-kinetic'
  | 'paper-grain'
  | 'acoustic-mist'
  | 'stage-ember'
  | 'sepia-noise'
  | 'neon-vignette';

export type TransitionEffect =
  | 'none'
  | 'fade'
  | 'cross-fade'
  | 'slide-up'
  | 'slide-up-mask'
  | 'slide-left'
  | 'zoom-in'
  | 'zoom-out'
  | 'blur'
  | 'blur-tracking-in'
  | 'float-up-fade'
  | 'pop-bounce'
  | 'mask-reveal'
  | 'wipe-block'
  | 'scale-y-out'
  | 'rotate-in'
  | 'split-sides'
  | 'slam-in'
  | 'expand-fade'
  | 'typewriter'
  | 'scroll-up-cut'
  | 'flicker-on'
  | 'crt-off';

export type AnimationGranularity = 'block' | 'line' | 'word' | 'char';

export type KineticLayoutMode =
  | 'standard'
  | 'stepped'
  | 'hero-top'
  | 'alternating'
  | 'progressive';

export type KineticEasing = 'smooth' | 'bouncy' | 'cinematic' | 'snappy';

export type KineticVisualStyle =
  | 'none'
  | 'editorial-italic'
  | 'poster-bars'
  | 'stage-echo'
  | 'typewriter-cursor'
  | 'neon-glow';

export interface KineticConfig {
  granularity: AnimationGranularity;
  staggerMs: number; // 20 to 300 ms between units
  easing: KineticEasing;
  layoutMode: KineticLayoutMode;
  accentFontFamily: string;
  accentColor: string;
  accentScale: number; // 1.1 to 2.4 multiplier
  lineGapEm: number; // 0.05 to 0.65
  visualStyle?: KineticVisualStyle;
  barBgColor?: string;
  echoStrokeColor?: string;
  lineHeight?: number;
}

export interface BackgroundConfig {
  type: BackgroundType;
  solidColor: string;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  imageUrl: string | null;
  animatedPreset: AnimatedPresetId;
  overlayOpacity: number; // 0 to 85 (%)
}

export interface SlideStyle {
  fontFamily: string;
  fontSizeVw: number; // 2.5 to 10 (maps to cqw in preview / vw on stage)
  fontWeight: 300 | 400 | 600 | 700 | 800;
  uppercase: boolean;
  textAlign: TextAlignment;
  textColor: string;
  textShadow: boolean;
  textShadowIntensity: number; // 1 to 3
  textStroke: boolean;
  textStrokeWidth: number; // 1 to 4 px proportional
  textStrokeColor: string;
  background: BackgroundConfig;
  enterEffect: TransitionEffect;
  exitEffect: TransitionEffect;
  transitionDurationMs: number; // 100 to 1200
  /** When true (default), waits for the previous slide to fully exit before entering the next slide. */
  waitForExitBeforeEnter?: boolean;
  kinetic: KineticConfig;
}

/**
 * Per-word visual & positional override stored relative to the 16:9 stage.
 */
export interface WordOverride {
  offsetX?: number; // percentage (-45 to +45) of 16:9 stage width
  offsetY?: number; // percentage (-45 to +45) of 16:9 stage height
  fontFamily?: string;
  fontScale?: number; // multiplier relative to slide base size (0.5 to 3.0)
  color?: string;
  bold?: boolean;
  italic?: boolean;
  uppercase?: boolean;
  highlightBg?: string | null; // optional background highlight behind word
  rotationDeg?: number; // -30 to +30 degrees
  enterDelayMs?: number; // 0 to 1500 ms individual entrance delay
}

/**
 * Per-slide customization inside a song's custom version.
 */
export interface SlideOverride {
  styleOverride?: SlideStyle;
  wordOverrides?: Record<number, WordOverride>;
}

/**
 * User-saved reusable custom style preset (from "Salvar/Duplicar estilo personalizado").
 */
export interface SavedCustomPreset {
  id: string;
  name: string;
  style: SlideStyle;
  createdAt: string;
}

export interface Song {
  id: string;
  title: string;
  lyrics: string;
  splitMode: SplitMode;
  styleMode: SongStyleMode;
  /** Always preserved even when switching back to 'global'. */
  customStyle: SlideStyle | null;
  /** Per-slide style & per-word visual overrides (active when styleMode === 'custom'). */
  slideOverrides: Record<number, SlideOverride>;
}

export type BibleTranslationCode = 'ARA' | 'ARC09' | 'ACF11' | 'NAA' | 'NTLH' | 'NVT' | 'KJA';

export type BibleLayoutMode = 'fullscreen' | 'lower-third';

export type BibleThemeId = 'classic-midnight' | 'warm-gold' | 'minimal-slate' | 'inherit-global';

export type BibleObsBackground = 'theme' | 'chroma-green' | 'transparent';

export interface BibleSettings {
  translation: BibleTranslationCode;
  layout: BibleLayoutMode;
  theme: BibleThemeId;
  obsBackground: BibleObsBackground;
  fontFamily: string;
  fontScale: number; // 0.8 to 1.35
  showTranslationBadge: boolean;
  showVerseNumbers: boolean;
}

export interface BibleVerseDisplayItem {
  verse: number;
  text: string;
}

export interface BibleProjectionPayload {
  reference: string;
  translationCode: BibleTranslationCode;
  translationShortLabel: string;
  bookId: number;
  bookName: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  verses: BibleVerseDisplayItem[];
  layout: BibleLayoutMode;
  theme: BibleThemeId;
  obsBackground: BibleObsBackground;
  fontFamily: string;
  fontScale: number;
  showTranslationBadge: boolean;
  showVerseNumbers: boolean;
}

export interface Presentation {
  version: number;
  projectName: string;
  globalStyle: SlideStyle;
  savedCustomPresets: SavedCustomPreset[];
  songs: Song[];
  autoAdvanceNextSong: boolean;
  bibleSettings?: BibleSettings;
  updatedAt: string;
}

export interface LiveProjectionState {
  songId: string | null;
  songTitle: string;
  styleMode: SongStyleMode;
  slideIndex: number;
  totalSlides: number;
  slideText: string;
  style: SlideStyle;
  wordOverrides: Record<number, WordOverride>;
  usedFonts: string[];
  isBlackout: boolean;
  isCleared: boolean;
  revision: number;
  /** When non-null, renders a dedicated Bible verse slide (Fullscreen or Lower Third OBS). */
  bible?: BibleProjectionPayload | null;
}

export type ProjectionChannelMessage =
  | { type: 'SYNC_STATE'; payload: LiveProjectionState }
  | { type: 'REQUEST_STATE' }
  | { type: 'REMOTE_COMMAND'; command: 'NEXT' | 'PREV' | 'TOGGLE_BLACKOUT' | 'TOGGLE_CLEAR' }
  | { type: 'PING_RECEIVER' }
  | { type: 'PONG_RECEIVER'; screenLabel?: string; isFullscreen?: boolean }
  | { type: 'RECEIVER_CLOSED' }
  | { type: 'IDENTIFY_SCREEN'; label: string; resolution: string }
  | { type: 'CLOSE_PROJECTION' };

export const CURATED_GOOGLE_FONTS: readonly string[] = [
  'Inter',
  'Montserrat',
  'Oswald',
  'Playfair Display',
  'Bebas Neue',
  'Poppins',
  'Roboto',
  'Cinzel',
  'Lora',
  'Anton',
  'Syne',
  'Unbounded',
  'Permanent Marker',
  'Caveat',
  'Pacifico',
  'Instrument Serif',
  'Cormorant Garamond',
  'Archivo Black',
  'Space Mono',
  'Chakra Petch',
];

export const ACCENT_GOOGLE_FONTS: readonly string[] = [
  'Permanent Marker',
  'Instrument Serif',
  'Cormorant Garamond',
  'Caveat',
  'Pacifico',
  'Playfair Display',
  'Archivo Black',
  'Space Mono',
  'Chakra Petch',
  'Bebas Neue',
  'Syne',
  'Unbounded',
  'Cinzel',
  'Anton',
  'Montserrat',
];

export const TRANSITION_OPTIONS: ReadonlyArray<{ value: TransitionEffect; label: string }> = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'fade', label: 'Fade (Suave)' },
  { value: 'cross-fade', label: 'Cross-Fade Editorial' },
  { value: 'slide-up', label: 'Slide de Baixo' },
  { value: 'slide-up-mask', label: 'Máscara Subindo (Editorial)' },
  { value: 'slide-left', label: 'Slide da Esquerda' },
  { value: 'mask-reveal', label: 'Revelação por Máscara' },
  { value: 'wipe-block', label: 'Corte em Tarja (Wipe)' },
  { value: 'scale-y-out', label: 'Colapso Vertical (Saída)' },
  { value: 'pop-bounce', label: 'Pop Elástico' },
  { value: 'slam-in', label: 'Impacto de Palco (Slam)' },
  { value: 'expand-fade', label: 'Dispersão Horizontal (Saída)' },
  { value: 'rotate-in', label: 'Inclinação Cinética' },
  { value: 'split-sides', label: 'Encontro Lateral (Linhas)' },
  { value: 'typewriter', label: 'Digitação (Typewriter)' },
  { value: 'scroll-up-cut', label: 'Rolo de Papel Subindo (Saída)' },
  { value: 'blur', label: 'Blur / Desfoque' },
  { value: 'blur-tracking-in', label: 'Névoa + Espaçamento (Entrada)' },
  { value: 'float-up-fade', label: 'Flutuar para Cima (Saída)' },
  { value: 'flicker-on', label: 'Pulso Neon (Lâmpada)' },
  { value: 'crt-off', label: 'Desligar TV CRT (Saída)' },
  { value: 'zoom-in', label: 'Zoom In' },
  { value: 'zoom-out', label: 'Zoom Out' },
];

export const GRANULARITY_OPTIONS: ReadonlyArray<{ value: AnimationGranularity; label: string }> = [
  { value: 'block', label: 'Bloco' },
  { value: 'line', label: 'Linhas' },
  { value: 'word', label: 'Palavras' },
  { value: 'char', label: 'Letras' },
];

export const KINETIC_LAYOUT_OPTIONS: ReadonlyArray<{
  value: KineticLayoutMode;
  label: string;
  description: string;
}> = [
  { value: 'standard', label: 'Clássico', description: 'Alinhamento tradicional do bloco' },
  { value: 'stepped', label: 'Escalonado', description: 'Linhas deslocadas em diagonal dinâmica' },
  { value: 'hero-top', label: 'Impacto + Legenda', description: '1ª linha em destaque grande + corpo abaixo' },
  { value: 'alternating', label: 'Alternado Esq/Dir', description: 'Versos intercalados nos lados opostos' },
  { value: 'progressive', label: 'Foco Progressivo', description: 'Contraste de escala entre versos' },
];

export const KINETIC_EASING_OPTIONS: ReadonlyArray<{ value: KineticEasing; label: string }> = [
  { value: 'smooth', label: 'Suave' },
  { value: 'bouncy', label: 'Elástico (Impacto)' },
  { value: 'cinematic', label: 'Cinematográfico' },
  { value: 'snappy', label: 'Rápido / Direto' },
];

export const ANIMATED_BACKGROUND_PRESETS: ReadonlyArray<{
  id: AnimatedPresetId;
  label: string;
  previewGradient: string;
}> = [
  {
    id: 'midnight-aurora',
    label: 'Aurora Noturna',
    previewGradient: 'linear-gradient(135deg, #061326 0%, #0f2a4a 50%, #071929 100%)',
  },
  {
    id: 'golden-particles',
    label: 'Partículas Douradas',
    previewGradient: 'linear-gradient(135deg, #161109 0%, #33220c 55%, #120d08 100%)',
  },
  {
    id: 'violet-kinetic',
    label: 'Violeta Cinético',
    previewGradient: 'linear-gradient(135deg, #9333ea 0%, #6d28d9 55%, #2e1065 100%)',
  },
  {
    id: 'paper-grain',
    label: 'Papel Texturizado',
    previewGradient: 'linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 55%, #d1d5db 100%)',
  },
  {
    id: 'acoustic-mist',
    label: 'Névoa Azul',
    previewGradient: 'radial-gradient(circle at 50% 50%, #13294B 0%, #071124 85%)',
  },
  {
    id: 'stage-ember',
    label: 'Brasa de Palco',
    previewGradient: 'linear-gradient(135deg, #1F0718 0%, #4A1219 60%, #7C2D12 100%)',
  },
  {
    id: 'sepia-noise',
    label: 'Grafite Sépia',
    previewGradient: 'linear-gradient(135deg, #1A1816 0%, #26221E 60%, #141210 100%)',
  },
  {
    id: 'neon-vignette',
    label: 'Noite Neon',
    previewGradient: 'radial-gradient(circle at 50% 50%, #180A2E 0%, #080412 85%)',
  },
  {
    id: 'deep-nebula',
    label: 'Nebulosa Profunda',
    previewGradient: 'linear-gradient(135deg, #0c0d24 0%, #1d1a46 50%, #091326 100%)',
  },
  {
    id: 'warm-waves',
    label: 'Ondas de Luz Quente',
    previewGradient: 'linear-gradient(135deg, #1d0c12 0%, #3d1620 50%, #180d14 100%)',
  },
];

export const GRADIENT_PRESETS: ReadonlyArray<{
  label: string;
  start: string;
  end: string;
  angle: number;
}> = [
  { label: 'Noite Azul', start: '#071121', end: '#142d52', angle: 135 },
  { label: 'Violeta Impacto', start: '#9333ea', end: '#31107a', angle: 125 },
  { label: 'Âmbar Profundo', start: '#1c1208', end: '#4a2c10', angle: 145 },
  { label: 'Vinho Clássico', start: '#1a0910', end: '#451426', angle: 135 },
  { label: 'Grafite Minimal', start: '#0a0c10', end: '#1f2533', angle: 180 },
];

export interface KineticStylePreset {
  id: string;
  label: string;
  subtitle: string;
  swatchBackground: string;
  swatchTextColor: string;
  swatchAccentColor: string;
  swatchFontFamily: string;
  swatchSampleText: string;
  swatchVisual?: KineticVisualStyle;
  apply: (current: SlideStyle, includeThemeColors: boolean) => SlideStyle;
}
