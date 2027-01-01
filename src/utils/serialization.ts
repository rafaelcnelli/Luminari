import type {
  AnimatedPresetId,
  AnimationGranularity,
  BackgroundType,
  BibleLayoutMode,
  BibleObsBackground,
  BibleSettings,
  BibleThemeId,
  BibleTranslationCode,
  KineticConfig,
  KineticEasing,
  KineticLayoutMode,
  KineticVisualStyle,
  Presentation,
  SavedCustomPreset,
  SlideOverride,
  SlideStyle,
  Song,
  SongStyleMode,
  SplitMode,
  TextAlignment,
  TransitionEffect,
  WordOverride,
} from '../types/presentation';
import { createDefaultBibleSettings } from './bibleData';
import { createDefaultKineticConfig, createDefaultStyle } from './defaultData';
import { cloneStyle } from './styleResolver';

const VALID_SPLIT_MODES: ReadonlySet<string> = new Set<SplitMode>(['double-newline', 'single-newline']);
const VALID_STYLE_MODES: ReadonlySet<string> = new Set<SongStyleMode>(['global', 'custom']);
const VALID_ALIGNMENTS: ReadonlySet<string> = new Set<TextAlignment>(['left', 'center', 'right']);
const VALID_BG_TYPES: ReadonlySet<string> = new Set<BackgroundType>(['solid', 'gradient', 'image', 'animated']);
const VALID_ANIMATED_PRESETS: ReadonlySet<string> = new Set<AnimatedPresetId>([
  'midnight-aurora',
  'golden-particles',
  'deep-nebula',
  'warm-waves',
  'violet-kinetic',
  'paper-grain',
  'acoustic-mist',
  'stage-ember',
  'sepia-noise',
  'neon-vignette',
]);
const VALID_TRANSITIONS: ReadonlySet<string> = new Set<TransitionEffect>([
  'none',
  'fade',
  'cross-fade',
  'slide-up',
  'slide-up-mask',
  'slide-left',
  'zoom-in',
  'zoom-out',
  'blur',
  'blur-tracking-in',
  'float-up-fade',
  'pop-bounce',
  'mask-reveal',
  'wipe-block',
  'scale-y-out',
  'rotate-in',
  'split-sides',
  'slam-in',
  'expand-fade',
  'typewriter',
  'scroll-up-cut',
  'flicker-on',
  'crt-off',
]);
const VALID_GRANULARITIES: ReadonlySet<string> = new Set<AnimationGranularity>([
  'block',
  'line',
  'word',
  'char',
]);
const VALID_LAYOUTS: ReadonlySet<string> = new Set<KineticLayoutMode>([
  'standard',
  'stepped',
  'hero-top',
  'alternating',
  'progressive',
]);
const VALID_EASINGS: ReadonlySet<string> = new Set<KineticEasing>([
  'smooth',
  'bouncy',
  'cinematic',
  'snappy',
]);
const VALID_VISUAL_STYLES: ReadonlySet<string> = new Set<KineticVisualStyle>([
  'none',
  'editorial-italic',
  'poster-bars',
  'stage-echo',
  'typewriter-cursor',
  'neon-glow',
]);
const VALID_BIBLE_TRANSLATIONS: ReadonlySet<string> = new Set<BibleTranslationCode>([
  'ARA',
  'ARC09',
  'ACF11',
  'NAA',
  'NTLH',
  'NVT',
  'KJA',
]);
const VALID_BIBLE_LAYOUTS: ReadonlySet<string> = new Set<BibleLayoutMode>([
  'fullscreen',
  'lower-third',
]);
const VALID_BIBLE_THEMES: ReadonlySet<string> = new Set<BibleThemeId>([
  'classic-midnight',
  'warm-gold',
  'minimal-slate',
  'inherit-global',
]);
const VALID_BIBLE_OBS_BGS: ReadonlySet<string> = new Set<BibleObsBackground>([
  'theme',
  'chroma-green',
  'transparent',
]);

function sanitizeBibleSettings(raw: unknown): BibleSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const base = createDefaultBibleSettings();
  const b = raw as Record<string, unknown>;
  return {
    translation:
      typeof b.translation === 'string' && VALID_BIBLE_TRANSLATIONS.has(b.translation)
        ? (b.translation as BibleTranslationCode)
        : base.translation,
    layout:
      typeof b.layout === 'string' && VALID_BIBLE_LAYOUTS.has(b.layout)
        ? (b.layout as BibleLayoutMode)
        : base.layout,
    theme:
      typeof b.theme === 'string' && VALID_BIBLE_THEMES.has(b.theme)
        ? (b.theme as BibleThemeId)
        : base.theme,
    obsBackground:
      typeof b.obsBackground === 'string' && VALID_BIBLE_OBS_BGS.has(b.obsBackground)
        ? (b.obsBackground as BibleObsBackground)
        : base.obsBackground,
    fontFamily:
      typeof b.fontFamily === 'string' && b.fontFamily.trim()
        ? b.fontFamily.trim()
        : base.fontFamily,
    fontScale: clamp(Number(b.fontScale), 0.8, 1.35, base.fontScale),
    showTranslationBadge:
      typeof b.showTranslationBadge === 'boolean'
        ? b.showTranslationBadge
        : base.showTranslationBadge,
    showVerseNumbers:
      typeof b.showVerseNumbers === 'boolean' ? b.showVerseNumbers : base.showVerseNumbers,
  };
}

function clamp(val: number, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.min(max, Math.max(min, val));
}

function sanitizeKinetic(raw: unknown): KineticConfig {
  const base = createDefaultKineticConfig();
  if (!raw || typeof raw !== 'object') return base;
  const k = raw as Record<string, unknown>;

  const visualStyle: KineticVisualStyle =
    typeof k.visualStyle === 'string' && VALID_VISUAL_STYLES.has(k.visualStyle)
      ? (k.visualStyle as KineticVisualStyle)
      : 'none';

  return {
    granularity:
      typeof k.granularity === 'string' && VALID_GRANULARITIES.has(k.granularity)
        ? (k.granularity as AnimationGranularity)
        : base.granularity,
    staggerMs: clamp(Number(k.staggerMs), 20, 300, base.staggerMs),
    easing:
      typeof k.easing === 'string' && VALID_EASINGS.has(k.easing)
        ? (k.easing as KineticEasing)
        : base.easing,
    layoutMode:
      typeof k.layoutMode === 'string' && VALID_LAYOUTS.has(k.layoutMode)
        ? (k.layoutMode as KineticLayoutMode)
        : base.layoutMode,
    accentFontFamily:
      typeof k.accentFontFamily === 'string' && k.accentFontFamily.trim()
        ? k.accentFontFamily.trim()
        : base.accentFontFamily,
    accentColor:
      typeof k.accentColor === 'string' && k.accentColor.trim()
        ? k.accentColor.trim()
        : base.accentColor,
    accentScale: clamp(Number(k.accentScale), 1.0, 2.4, base.accentScale),
    lineGapEm: clamp(Number(k.lineGapEm), 0.05, 0.65, base.lineGapEm),
    visualStyle,
    barBgColor: typeof k.barBgColor === 'string' && k.barBgColor.trim() ? k.barBgColor.trim() : undefined,
    echoStrokeColor:
      typeof k.echoStrokeColor === 'string' && k.echoStrokeColor.trim()
        ? k.echoStrokeColor.trim()
        : undefined,
    lineHeight:
      typeof k.lineHeight === 'number' && !Number.isNaN(k.lineHeight)
        ? clamp(k.lineHeight, 0.9, 1.8, 1.24)
        : undefined,
  };
}

export function sanitizeStyle(raw: unknown): SlideStyle {
  const base = createDefaultStyle();
  if (!raw || typeof raw !== 'object') return base;
  const s = raw as Record<string, unknown>;
  const bg = (s.background && typeof s.background === 'object' ? s.background : {}) as Record<string, unknown>;

  const weight =
    s.fontWeight === 300 ||
    s.fontWeight === 400 ||
    s.fontWeight === 600 ||
    s.fontWeight === 700 ||
    s.fontWeight === 800
      ? s.fontWeight
      : base.fontWeight;

  return {
    fontFamily: typeof s.fontFamily === 'string' && s.fontFamily.trim() ? s.fontFamily.trim() : base.fontFamily,
    fontSizeVw: clamp(Number(s.fontSizeVw), 2.5, 10, base.fontSizeVw),
    fontWeight: weight,
    uppercase: typeof s.uppercase === 'boolean' ? s.uppercase : base.uppercase,
    textAlign:
      typeof s.textAlign === 'string' && VALID_ALIGNMENTS.has(s.textAlign)
        ? (s.textAlign as TextAlignment)
        : base.textAlign,
    textColor: typeof s.textColor === 'string' && s.textColor.trim() ? s.textColor : base.textColor,
    textShadow: typeof s.textShadow === 'boolean' ? s.textShadow : base.textShadow,
    textShadowIntensity: clamp(Number(s.textShadowIntensity), 1, 3, base.textShadowIntensity),
    textStroke: typeof s.textStroke === 'boolean' ? s.textStroke : base.textStroke,
    textStrokeWidth: clamp(Number(s.textStrokeWidth), 1, 4, base.textStrokeWidth),
    textStrokeColor:
      typeof s.textStrokeColor === 'string' && s.textStrokeColor.trim()
        ? s.textStrokeColor
        : base.textStrokeColor,
    background: {
      type:
        typeof bg.type === 'string' && VALID_BG_TYPES.has(bg.type)
          ? (bg.type as BackgroundType)
          : base.background.type,
      solidColor:
        typeof bg.solidColor === 'string' && bg.solidColor.trim() ? bg.solidColor : base.background.solidColor,
      gradientStart:
        typeof bg.gradientStart === 'string' && bg.gradientStart.trim()
          ? bg.gradientStart
          : base.background.gradientStart,
      gradientEnd:
        typeof bg.gradientEnd === 'string' && bg.gradientEnd.trim()
          ? bg.gradientEnd
          : base.background.gradientEnd,
      gradientAngle: clamp(Number(bg.gradientAngle), 0, 360, base.background.gradientAngle),
      imageUrl: typeof bg.imageUrl === 'string' && bg.imageUrl.trim() ? bg.imageUrl : null,
      animatedPreset:
        typeof bg.animatedPreset === 'string' && VALID_ANIMATED_PRESETS.has(bg.animatedPreset)
          ? (bg.animatedPreset as AnimatedPresetId)
          : base.background.animatedPreset,
      overlayOpacity: clamp(Number(bg.overlayOpacity), 0, 85, base.background.overlayOpacity),
    },
    enterEffect:
      typeof s.enterEffect === 'string' && VALID_TRANSITIONS.has(s.enterEffect)
        ? (s.enterEffect as TransitionEffect)
        : base.enterEffect,
    exitEffect:
      typeof s.exitEffect === 'string' && VALID_TRANSITIONS.has(s.exitEffect)
        ? (s.exitEffect as TransitionEffect)
        : base.exitEffect,
    transitionDurationMs: clamp(Number(s.transitionDurationMs), 100, 1200, base.transitionDurationMs),
    waitForExitBeforeEnter:
      typeof s.waitForExitBeforeEnter === 'boolean' ? s.waitForExitBeforeEnter : true,
    kinetic: sanitizeKinetic(s.kinetic),
  };
}

function sanitizeWordOverride(raw: unknown): WordOverride | null {
  if (!raw || typeof raw !== 'object') return null;
  const w = raw as Record<string, unknown>;
  const out: WordOverride = {};

  if (typeof w.offsetX === 'number' && !Number.isNaN(w.offsetX)) {
    out.offsetX = clamp(w.offsetX, -45, 45, 0);
  }
  if (typeof w.offsetY === 'number' && !Number.isNaN(w.offsetY)) {
    out.offsetY = clamp(w.offsetY, -45, 45, 0);
  }
  if (typeof w.fontFamily === 'string' && w.fontFamily.trim()) {
    out.fontFamily = w.fontFamily.trim();
  }
  if (typeof w.fontScale === 'number' && !Number.isNaN(w.fontScale)) {
    out.fontScale = clamp(w.fontScale, 0.5, 3.0, 1);
  }
  if (typeof w.color === 'string' && w.color.trim()) {
    out.color = w.color.trim();
  }
  if (typeof w.bold === 'boolean') {
    out.bold = w.bold;
  }
  if (typeof w.italic === 'boolean') {
    out.italic = w.italic;
  }
  if (typeof w.uppercase === 'boolean') {
    out.uppercase = w.uppercase;
  }
  if (typeof w.highlightBg === 'string' && w.highlightBg.trim()) {
    out.highlightBg = w.highlightBg.trim();
  } else if (w.highlightBg === null) {
    out.highlightBg = null;
  }
  if (typeof w.rotationDeg === 'number' && !Number.isNaN(w.rotationDeg)) {
    out.rotationDeg = clamp(w.rotationDeg, -30, 30, 0);
  }
  if (typeof w.enterDelayMs === 'number' && !Number.isNaN(w.enterDelayMs)) {
    out.enterDelayMs = clamp(w.enterDelayMs, 0, 1500, 0);
  }

  return Object.keys(out).length > 0 ? out : null;
}

function sanitizeSlideOverrides(raw: unknown): Record<number, SlideOverride> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<number, SlideOverride> = {};

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const slideIdx = Number(key);
    if (!Number.isInteger(slideIdx) || slideIdx < 0 || !val || typeof val !== 'object') continue;
    const rec = val as Record<string, unknown>;
    const sanitizedWords: Record<number, WordOverride> = {};

    if (rec.wordOverrides && typeof rec.wordOverrides === 'object') {
      for (const [wKey, wVal] of Object.entries(rec.wordOverrides as Record<string, unknown>)) {
        const wIdx = Number(wKey);
        if (!Number.isInteger(wIdx) || wIdx < 0) continue;
        const cleanWord = sanitizeWordOverride(wVal);
        if (cleanWord) sanitizedWords[wIdx] = cleanWord;
      }
    }

    const styleOverride = rec.styleOverride ? sanitizeStyle(rec.styleOverride) : undefined;
    const hasWords = Object.keys(sanitizedWords).length > 0;
    if (styleOverride || hasWords) {
      result[slideIdx] = {
        styleOverride,
        wordOverrides: hasWords ? sanitizedWords : undefined,
      };
    }
  }

  return result;
}

export function exportPresentationToJson(presentation: Presentation): string {
  const payload: Presentation = {
    ...presentation,
    version: 2,
    updatedAt: new Date().toISOString(),
  };
  return JSON.stringify(payload, null, 2);
}

export function parsePresentationJson(
  raw: string,
): { ok: true; data: Presentation } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Arquivo JSON inválido: estrutura principal não encontrada.' };
    }

    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.songs)) {
      return { ok: false, error: 'Arquivo JSON inválido: lista de músicas ausente.' };
    }

    // Legacy v1 support: if globalStyle is absent, seed globalStyle from first song's style or default
    const firstLegacyStyle =
      obj.songs.length > 0 && obj.songs[0] && typeof obj.songs[0] === 'object'
        ? (obj.songs[0] as Record<string, unknown>).style
        : undefined;

    const globalStyle = obj.globalStyle
      ? sanitizeStyle(obj.globalStyle)
      : firstLegacyStyle
        ? sanitizeStyle(firstLegacyStyle)
        : createDefaultStyle();

    const savedCustomPresets: SavedCustomPreset[] = Array.isArray(obj.savedCustomPresets)
      ? obj.savedCustomPresets
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .map((p, idx) => ({
            id: typeof p.id === 'string' && p.id.trim() ? p.id : `preset-${Date.now()}-${idx}`,
            name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : `Estilo ${idx + 1}`,
            style: sanitizeStyle(p.style),
            createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
          }))
      : [];

    const sanitizedSongs: Song[] = obj.songs.map((item, idx) => {
      const record = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;

      // Handle both v2 (styleMode + customStyle) and legacy v1 (song.style)
      const hasLegacyStyleOnly =
        record.style !== undefined && record.customStyle === undefined && record.styleMode === undefined;
      const styleMode: SongStyleMode =
        typeof record.styleMode === 'string' && VALID_STYLE_MODES.has(record.styleMode)
          ? (record.styleMode as SongStyleMode)
          : hasLegacyStyleOnly
            ? 'custom'
            : 'global';

      const customStyle: SlideStyle | null =
        record.customStyle && typeof record.customStyle === 'object'
          ? sanitizeStyle(record.customStyle)
          : hasLegacyStyleOnly
            ? sanitizeStyle(record.style)
            : null;

      return {
        id:
          typeof record.id === 'string' && record.id.trim()
            ? record.id
            : `imported-song-${Date.now()}-${idx}`,
        title:
          typeof record.title === 'string' && record.title.trim()
            ? record.title.trim()
            : `Música ${idx + 1}`,
        lyrics: typeof record.lyrics === 'string' ? record.lyrics : '',
        splitMode:
          typeof record.splitMode === 'string' && VALID_SPLIT_MODES.has(record.splitMode)
            ? (record.splitMode as SplitMode)
            : 'double-newline',
        styleMode,
        customStyle,
        slideOverrides: sanitizeSlideOverrides(record.slideOverrides),
      };
    });

    const presentation: Presentation = {
      version: 2,
      projectName:
        typeof obj.projectName === 'string' && obj.projectName.trim()
          ? obj.projectName.trim()
          : 'Apresentação Importada',
      globalStyle,
      savedCustomPresets,
      songs: sanitizedSongs,
      autoAdvanceNextSong:
        typeof obj.autoAdvanceNextSong === 'boolean' ? obj.autoAdvanceNextSong : true,
      bibleSettings: sanitizeBibleSettings(obj.bibleSettings),
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    };

    return { ok: true, data: presentation };
  } catch {
    return { ok: false, error: 'Não foi possível ler o arquivo JSON. Verifique o formato.' };
  }
}

export function createSongFromTxt(filename: string, content: string, _baseStyle?: SlideStyle): Song {
  const cleanTitle = filename
    .replace(/\.txt$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  return {
    id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: cleanTitle || 'Música Importada',
    lyrics: content.replace(/\r\n/g, '\n').trim(),
    splitMode: 'double-newline',
    styleMode: 'global',
    customStyle: _baseStyle ? cloneStyle(_baseStyle) : null,
    slideOverrides: {},
  };
}

export function sanitizeFilename(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_ ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase();
  return clean || 'apresentacao';
}

export function buildGoogleFontUrl(fontFamily: string): string {
  const trimmed = fontFamily.trim();
  if (!trimmed) return '';
  const encoded = encodeURIComponent(trimmed).replace(/%20/g, '+');
  const lower = trimmed.toLowerCase();

  // Single-weight display fonts (requesting extra weights causes HTTP 400 on Google Fonts CSS2)
  const singleWeightFonts = new Set([
    'permanent marker',
    'pacifico',
    'bebas neue',
    'anton',
    'archivo black',
  ]);
  if (singleWeightFonts.has(lower)) {
    return `https://fonts.googleapis.com/css2?family=${encoded}&display=swap`;
  }

  // Instrument Serif only supports regular 400 + italic 400
  if (lower === 'instrument serif') {
    return `https://fonts.googleapis.com/css2?family=${encoded}:ital@0;1&display=swap`;
  }

  // Space Mono only supports 400 and 700 (regular + italic)
  if (lower === 'space mono') {
    return `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,400;0,700;1,400;1,700&display=swap`;
  }

  // Cormorant Garamond supports light 300 through bold 700 + italics
  if (lower === 'cormorant garamond') {
    return `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,300;0,400;0,600;0,700;1,400;1,700&display=swap`;
  }

  // Inter supports ExtraBold 800
  if (lower === 'inter') {
    return `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,400;0,600;0,700;0,800;1,400;1,700&display=swap`;
  }

  return `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,400;0,600;0,700;1,400;1,700&display=swap`;
}
