import type {
  Presentation,
  SlideOverride,
  SlideStyle,
  Song,
  WordOverride,
} from '../types/presentation';

export function cloneStyle(style: SlideStyle): SlideStyle {
  return {
    ...style,
    background: { ...style.background },
    kinetic: { ...style.kinetic },
  };
}

export function cloneSlideOverrides(
  overrides: Record<number, SlideOverride>,
): Record<number, SlideOverride> {
  const result: Record<number, SlideOverride> = {};
  for (const [key, value] of Object.entries(overrides)) {
    const idx = Number(key);
    if (Number.isNaN(idx)) continue;
    const wordCopy: Record<number, WordOverride> = {};
    if (value.wordOverrides) {
      for (const [wKey, wVal] of Object.entries(value.wordOverrides)) {
        const wIdx = Number(wKey);
        if (!Number.isNaN(wIdx) && wVal) {
          wordCopy[wIdx] = { ...wVal };
        }
      }
    }
    result[idx] = {
      styleOverride: value.styleOverride ? cloneStyle(value.styleOverride) : undefined,
      wordOverrides: Object.keys(wordCopy).length > 0 ? wordCopy : undefined,
    };
  }
  return result;
}

export function hasNonEmptyWordOverride(w: WordOverride | undefined): boolean {
  if (!w) return false;
  return (
    (w.offsetX !== undefined && w.offsetX !== 0) ||
    (w.offsetY !== undefined && w.offsetY !== 0) ||
    Boolean(w.fontFamily) ||
    (w.fontScale !== undefined && Math.abs(w.fontScale - 1) > 0.001) ||
    Boolean(w.color) ||
    w.bold !== undefined ||
    w.italic !== undefined ||
    w.uppercase !== undefined ||
    Boolean(w.highlightBg) ||
    (w.rotationDeg !== undefined && w.rotationDeg !== 0) ||
    (w.enterDelayMs !== undefined && w.enterDelayMs > 0)
  );
}

export function hasSlideCustomization(override: SlideOverride | undefined): boolean {
  if (!override) return false;
  if (override.styleOverride) return true;
  if (override.wordOverrides) {
    return Object.values(override.wordOverrides).some((w) => hasNonEmptyWordOverride(w));
  }
  return false;
}

/**
 * Resolves the song-level base style (either globalStyle or song's customStyle fallback).
 */
export function resolveSongBaseStyle(song: Song, globalStyle: SlideStyle): SlideStyle {
  if (song.styleMode === 'custom' && song.customStyle) {
    return song.customStyle;
  }
  return globalStyle;
}

export interface ResolvedSlideVisual {
  style: SlideStyle;
  wordOverrides: Record<number, WordOverride>;
  hasSlideStyleOverride: boolean;
  hasWordOverrides: boolean;
  hasAnySlideCustomization: boolean;
}

/**
 * Resolves the final effective style and per-word overrides for a specific slide.
 * When song.styleMode === 'global', always renders the clean globalStyle with no per-slide/word overrides
 * (while keeping song.customStyle and song.slideOverrides safely stored in song data).
 */
export function resolveEffectiveSlide(
  song: Song,
  globalStyle: SlideStyle,
  slideIndex: number,
): ResolvedSlideVisual {
  if (song.styleMode === 'global') {
    return {
      style: globalStyle,
      wordOverrides: {},
      hasSlideStyleOverride: false,
      hasWordOverrides: false,
      hasAnySlideCustomization: false,
    };
  }

  const baseStyle = song.customStyle ?? globalStyle;
  const slideOverride = song.slideOverrides[slideIndex];
  const hasSlideStyleOverride = Boolean(slideOverride?.styleOverride);
  const wordOverrides = slideOverride?.wordOverrides ?? {};
  const hasWordOverrides = Object.values(wordOverrides).some((w) => hasNonEmptyWordOverride(w));

  return {
    style: slideOverride?.styleOverride ?? baseStyle,
    wordOverrides,
    hasSlideStyleOverride,
    hasWordOverrides,
    hasAnySlideCustomization: hasSlideStyleOverride || hasWordOverrides,
  };
}

/**
 * Collects a deduplicated list of all Google Fonts referenced by a slide (base, kinetic accent, and every word override).
 */
export function collectSlideFonts(
  style: SlideStyle,
  wordOverrides: Record<number, WordOverride>,
): string[] {
  const fonts = new Set<string>();
  if (style.fontFamily.trim()) fonts.add(style.fontFamily.trim());
  if (style.kinetic?.accentFontFamily?.trim()) fonts.add(style.kinetic.accentFontFamily.trim());

  for (const w of Object.values(wordOverrides)) {
    if (w?.fontFamily?.trim()) {
      fonts.add(w.fontFamily.trim());
    }
  }
  return Array.from(fonts);
}

/**
 * Collects a deduplicated list of all Google Fonts referenced across the entire presentation.
 */
export function collectPresentationFonts(presentation: Presentation): string[] {
  const fonts = new Set<string>();
  const addStyle = (s: SlideStyle | null | undefined) => {
    if (!s) return;
    if (s.fontFamily.trim()) fonts.add(s.fontFamily.trim());
    if (s.kinetic?.accentFontFamily?.trim()) fonts.add(s.kinetic.accentFontFamily.trim());
  };

  addStyle(presentation.globalStyle);
  for (const preset of presentation.savedCustomPresets) {
    addStyle(preset.style);
  }
  for (const song of presentation.songs) {
    addStyle(song.customStyle);
    for (const slideOv of Object.values(song.slideOverrides)) {
      addStyle(slideOv.styleOverride);
      if (slideOv.wordOverrides) {
        for (const w of Object.values(slideOv.wordOverrides)) {
          if (w?.fontFamily?.trim()) fonts.add(w.fontFamily.trim());
        }
      }
    }
  }

  return Array.from(fonts);
}

export interface DragOffsetResult {
  offsetX: number;
  offsetY: number;
  snappedX: boolean;
  snappedY: boolean;
}

/**
 * Computes clamped relative percentage offset (%) on a 16:9 canvas with optional magnetic center snapping.
 */
export function computeDragOffsetPercent(
  startOffsetX: number,
  startOffsetY: number,
  deltaPxX: number,
  deltaPxY: number,
  rectWidth: number,
  rectHeight: number,
  snapThresholdPct = 1.4,
): DragOffsetResult {
  if (rectWidth <= 0 || rectHeight <= 0) {
    return { offsetX: startOffsetX, offsetY: startOffsetY, snappedX: false, snappedY: false };
  }

  const rawX = startOffsetX + (deltaPxX / rectWidth) * 100;
  const rawY = startOffsetY + (deltaPxY / rectHeight) * 100;

  const clampedX = Math.max(-45, Math.min(45, rawX));
  const clampedY = Math.max(-45, Math.min(45, rawY));

  const snappedX = Math.abs(clampedX) <= snapThresholdPct;
  const snappedY = Math.abs(clampedY) <= snapThresholdPct;

  return {
    offsetX: snappedX ? 0 : Math.round(clampedX * 10) / 10,
    offsetY: snappedY ? 0 : Math.round(clampedY * 10) / 10,
    snappedX,
    snappedY,
  };
}
