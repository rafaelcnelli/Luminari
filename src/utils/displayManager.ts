import type { SlideStyle, Song, WordOverride } from '../types/presentation';
import { navigateSlide, parseLyricsToSlides } from './slideParser';
import { resolveEffectiveSlide } from './styleResolver';

/**
 * Browser Window Management API types (Chrome / Edge / Opera / Brave desktop).
 * Declared locally so TypeScript compiles cleanly across all lib versions.
 */
export interface BrowserScreenDetailed {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  left: number;
  top: number;
  width: number;
  height: number;
  isPrimary: boolean;
  isInternal?: boolean;
  devicePixelRatio?: number;
  label?: string;
}

export interface BrowserScreenDetails extends EventTarget {
  screens: BrowserScreenDetailed[];
  currentScreen: BrowserScreenDetailed;
}

export interface DisplayScreenInfo {
  id: string;
  index: number;
  label: string;
  resolution: string;
  left: number;
  top: number;
  width: number;
  height: number;
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
  isPrimary: boolean;
  isCurrent: boolean;
  isInternal: boolean;
}

export interface NormalizedMonitorBox {
  screen: DisplayScreenInfo;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export interface NextSlidePreviewData {
  songId: string;
  songTitle: string;
  slideIndex: number;
  totalSlides: number;
  slideText: string;
  style: SlideStyle;
  wordOverrides: Record<number, WordOverride>;
  isNextSong: boolean;
}

export type ScreenDetectionStatus =
  | 'idle'
  | 'granted'
  | 'denied'
  | 'unsupported';

export function isWindowManagementSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof (window as Window & { getScreenDetails?: unknown }).getScreenDetails === 'function';
}

export function isBrowserExtendedScreen(): boolean {
  if (typeof window === 'undefined' || !window.screen) return false;
  return Boolean((window.screen as Screen & { isExtended?: boolean }).isExtended);
}

/**
 * Converts raw ScreenDetailed objects (from window.getScreenDetails) into
 * stable, human-friendly DisplayScreenInfo records for the UI.
 */
export function normalizeScreenList(
  rawScreens: ReadonlyArray<BrowserScreenDetailed>,
  currentScreen?: BrowserScreenDetailed | null,
): DisplayScreenInfo[] {
  return rawScreens.map((s, idx) => {
    const isCurrent = currentScreen
      ? s === currentScreen ||
        (s.left === currentScreen.left &&
          s.top === currentScreen.top &&
          s.width === currentScreen.width &&
          s.height === currentScreen.height)
      : idx === 0;

    const cleanHardwareLabel = s.label?.trim();
    const fallbackLabel = s.isPrimary
      ? `Tela ${idx + 1} (Principal)`
      : `Tela ${idx + 1} (Externa)`;

    return {
      id: `screen-${idx}-${s.left}x${s.top}-${s.width}x${s.height}`,
      index: idx,
      label: cleanHardwareLabel ? `Tela ${idx + 1} · ${cleanHardwareLabel}` : fallbackLabel,
      resolution: `${Math.round(s.width)} × ${Math.round(s.height)}`,
      left: Math.round(s.left),
      top: Math.round(s.top),
      width: Math.round(s.width),
      height: Math.round(s.height),
      availLeft: Math.round(s.availLeft ?? s.left),
      availTop: Math.round(s.availTop ?? s.top),
      availWidth: Math.round(s.availWidth ?? s.width),
      availHeight: Math.round(s.availHeight ?? s.height),
      isPrimary: Boolean(s.isPrimary),
      isCurrent,
      isInternal: Boolean(s.isInternal),
    };
  });
}

/**
 * Creates a single fallback display entry from window.screen before the user
 * grants Window Management API permission (or on browsers without it).
 */
export function getFallbackSingleScreen(): DisplayScreenInfo {
  if (typeof window === 'undefined' || !window.screen) {
    return {
      id: 'screen-0-default',
      index: 0,
      label: 'Tela 1 (Principal)',
      resolution: '1920 × 1080',
      left: 0,
      top: 0,
      width: 1920,
      height: 1080,
      availLeft: 0,
      availTop: 0,
      availWidth: 1920,
      availHeight: 1080,
      isPrimary: true,
      isCurrent: true,
      isInternal: true,
    };
  }

  const s = window.screen as Screen & { availLeft?: number; availTop?: number };
  const availLeft = Math.round(s.availLeft ?? 0);
  const availTop = Math.round(s.availTop ?? 0);
  const width = Math.round(s.width || 1920);
  const height = Math.round(s.height || 1080);

  return {
    id: `screen-0-${availLeft}x${availTop}-${width}x${height}`,
    index: 0,
    label: 'Tela 1 (Monitor Atual)',
    resolution: `${width} × ${height}`,
    left: availLeft,
    top: availTop,
    width,
    height,
    availLeft,
    availTop,
    availWidth: Math.round(s.availWidth || width),
    availHeight: Math.round(s.availHeight || height),
    isPrimary: true,
    isCurrent: true,
    isInternal: true,
  };
}

/**
 * Picks the best default screen for the projector/audience output:
 * prefers an external non-current monitor, then any non-current monitor, then primary.
 */
export function pickDefaultProjectionScreen(
  screens: ReadonlyArray<DisplayScreenInfo>,
): DisplayScreenInfo | null {
  if (screens.length === 0) return null;
  const externalNonCurrent = screens.find((s) => !s.isCurrent && !s.isInternal);
  if (externalNonCurrent) return externalNonCurrent;
  const anyNonCurrent = screens.find((s) => !s.isCurrent);
  if (anyNonCurrent) return anyNonCurrent;
  const nonPrimary = screens.find((s) => !s.isPrimary);
  if (nonPrimary) return nonPrimary;
  return screens[0];
}

/**
 * Builds the window.open feature string to place the clean projection window
 * directly inside the selected physical screen's bounds.
 */
export function computeWindowFeaturesForScreen(screen: DisplayScreenInfo | null): string {
  if (!screen) {
    return 'popup=yes,width=1280,height=720,menubar=no,toolbar=no,location=no,status=no';
  }
  const width = Math.max(640, screen.availWidth || screen.width);
  const height = Math.max(400, screen.availHeight || screen.height);
  return [
    'popup=yes',
    `left=${screen.availLeft}`,
    `top=${screen.availTop}`,
    `width=${width}`,
    `height=${height}`,
    'menubar=no',
    'toolbar=no',
    'location=no',
    'status=no',
  ].join(',');
}

/**
 * Computes normalized percentage boxes (0..100%) for rendering a visual
 * arrangement diagram of all connected PC displays (handles negative left/top).
 */
export function computeMonitorMapLayout(
  screens: ReadonlyArray<DisplayScreenInfo>,
): NormalizedMonitorBox[] {
  if (screens.length === 0) return [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of screens) {
    minX = Math.min(minX, s.left);
    minY = Math.min(minY, s.top);
    maxX = Math.max(maxX, s.left + s.width);
    maxY = Math.max(maxY, s.top + s.height);
  }

  const totalW = Math.max(1, maxX - minX);
  const totalH = Math.max(1, maxY - minY);

  return screens.map((screen) => ({
    screen,
    xPct: Math.round(((screen.left - minX) / totalW) * 1000) / 10,
    yPct: Math.round(((screen.top - minY) / totalH) * 1000) / 10,
    wPct: Math.round((screen.width / totalW) * 1000) / 10,
    hPct: Math.round((screen.height / totalH) * 1000) / 10,
  }));
}

/**
 * Requests physical PC screen details via the browser Window Management API.
 */
export async function requestPcScreenDetails(): Promise<{
  status: ScreenDetectionStatus;
  screens: DisplayScreenInfo[];
  rawDetails: BrowserScreenDetails | null;
}> {
  if (!isWindowManagementSupported()) {
    return {
      status: 'unsupported',
      screens: [getFallbackSingleScreen()],
      rawDetails: null,
    };
  }

  try {
    const win = window as unknown as {
      getScreenDetails: () => Promise<BrowserScreenDetails>;
    };
    const details = await win.getScreenDetails();
    const normalized = normalizeScreenList(details.screens, details.currentScreen);
    return {
      status: 'granted',
      screens: normalized.length > 0 ? normalized : [getFallbackSingleScreen()],
      rawDetails: details,
    };
  } catch {
    return {
      status: 'denied',
      screens: [getFallbackSingleScreen()],
      rawDetails: null,
    };
  }
}

/**
 * Formats presenter elapsed timer seconds into HH:MM:SS.
 */
export function formatElapsedTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

/**
 * Computes the next slide preview for PowerPoint Presenter View,
 * seamlessly spanning into the next song when autoAdvanceNextSong is enabled.
 */
export function resolveNextSlidePreview(
  songs: Song[],
  globalStyle: SlideStyle,
  liveSongId: string | null,
  liveSlideIndex: number,
  autoAdvanceNextSong: boolean,
): NextSlidePreviewData | null {
  const target = navigateSlide(songs, liveSongId, liveSlideIndex, 'next', autoAdvanceNextSong);
  if (!target) return null;

  const targetSong = songs.find((s) => s.id === target.songId);
  if (!targetSong) return null;

  const slides = parseLyricsToSlides(targetSong.lyrics, targetSong.splitMode);
  const slideText = slides[target.slideIndex];
  if (slideText === undefined) return null;

  const resolved = resolveEffectiveSlide(targetSong, globalStyle, target.slideIndex);
  return {
    songId: targetSong.id,
    songTitle: targetSong.title,
    slideIndex: target.slideIndex,
    totalSlides: slides.length,
    slideText,
    style: resolved.style,
    wordOverrides: resolved.wordOverrides,
    isNextSong: target.songId !== liveSongId,
  };
}
