import type {
  BibleProjectionPayload,
  BibleSettings,
  BibleTranslationCode,
  BibleVerseDisplayItem,
  SlideStyle,
  Song,
} from '../types/presentation';
import {
  BIBLE_BOOKS,
  BIBLE_THEMES,
  OFFLINE_FALLBACK_CHAPTERS,
  getBibleBookById,
  getBibleTranslationOption,
  type BibleBookMeta,
} from './bibleData';
import { createDefaultKineticConfig, createDefaultStyle } from './defaultData';
import { cloneStyle } from './styleResolver';

export interface ParsedBibleReference {
  book: BibleBookMeta;
  chapter: number;
  startVerse?: number;
  endVerse?: number;
}

export interface BibleSearchHit {
  bookId: number;
  bookName: string;
  bookAbbrev: string;
  chapter: number;
  verse: number;
  text: string;
}

export interface BibleChapterResult {
  verses: BibleVerseDisplayItem[];
  source: 'online' | 'cache' | 'offline-fallback';
  error?: string;
}

const CHAPTER_CACHE_PREFIX = 'luminastage_bible_v1_';
const memoryChapterCache = new Map<string, BibleVerseDisplayItem[]>();

function normalizeToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.,;]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips footnote superscripts, Strong's numbers, highlight marks, and HTML tags
 * returned by public Bible APIs so projection output is spotless.
 */
export function stripBibleHtml(raw: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, '')
    .replace(/<S[^>]*>[\s\S]*?<\/S>/gi, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();

  // Some Almeida editions wrap multi-verse speeches in ASCII single quotes across verse boundaries
  const singleQuoteCount = (text.match(/'/g) ?? []).length;
  if (singleQuoteCount % 2 === 1) {
    text = text.replace(/^'\s*/, '').replace(/\s*'$/, '');
  } else if (text.startsWith("'") && text.endsWith("'") && singleQuoteCount === 2) {
    text = text.slice(1, -1).trim();
  }

  return text;
}

/**
 * Matches a book query against canonical Portuguese book names, abbreviations, and aliases.
 * Prioritizes exact matches (with João preferred over Jó when typing "jo" without accent).
 */
export function findBibleBook(bookQuery: string): BibleBookMeta | null {
  const rawLower = bookQuery.trim().toLowerCase();
  const norm = normalizeToken(bookQuery);
  if (!norm) return null;

  // Distinguish "jó" (with accent) vs "jo" (commonly João in Brazilian churches)
  if (rawLower === 'jó' || norm === 'job') {
    return BIBLE_BOOKS.find((b) => b.id === 18) ?? null;
  }
  if (norm === 'jo' || norm === 'joao') {
    return BIBLE_BOOKS.find((b) => b.id === 43) ?? null;
  }

  const compact = norm.replace(/\s+/g, '');

  // 1. Exact name, abbrev, or alias match
  for (const book of BIBLE_BOOKS) {
    const bookNorm = normalizeToken(book.name);
    const abbrevNorm = normalizeToken(book.abbrev);
    if (
      bookNorm === norm ||
      bookNorm.replace(/\s+/g, '') === compact ||
      abbrevNorm === norm ||
      abbrevNorm === compact ||
      book.aliases.some((a) => {
        const an = normalizeToken(a);
        return an === norm || an.replace(/\s+/g, '') === compact;
      })
    ) {
      return book;
    }
  }

  // 2. Prefix match (e.g. "sal", "rom", "filip", "apoc", "1cor")
  if (compact.length >= 2) {
    for (const book of BIBLE_BOOKS) {
      const bookNorm = normalizeToken(book.name);
      if (bookNorm.startsWith(norm) || bookNorm.replace(/\s+/g, '').startsWith(compact)) {
        return book;
      }
    }
  }

  return null;
}

/**
 * Parses Portuguese Bible references typed by an operator:
 * Examples: "Jo 3:16", "João 3 16-18", "1Co 13:4-7", "Sl 23", "Rm 8.28", "Fp 4:6,7"
 */
export function parseBibleReference(input: string): ParsedBibleReference | null {
  const cleaned = input.trim();
  if (!cleaned) return null;

  // Capture leading book name (optional leading 1/2/3/I/II/III + letters/spaces) followed by chapter and optional verse range
  const match = cleaned.match(
    /^((?:[1-3]|I{1,3})\s*[A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)?|[A-Za-zÀ-ÿ]+(?:\s+[A-Za-zÀ-ÿ]+)?)\s+(\d{1,3})(?:\s*[:.,\s]\s*(\d{1,3})(?:\s*[-–aA]\s*(\d{1,3}))?)?$/,
  );
  if (!match) return null;

  const [, rawBook, rawChapter, rawStartVerse, rawEndVerse] = match;
  const book = findBibleBook(rawBook);
  if (!book) return null;

  const chapter = Math.max(1, Math.min(book.chapters, Number(rawChapter)));
  if (!Number.isFinite(chapter)) return null;

  const startVerse = rawStartVerse ? Math.max(1, Number(rawStartVerse)) : undefined;
  let endVerse = rawEndVerse ? Math.max(1, Number(rawEndVerse)) : startVerse;
  if (startVerse !== undefined && endVerse !== undefined && endVerse < startVerse) {
    endVerse = startVerse;
  }

  return {
    book,
    chapter,
    startVerse,
    endVerse,
  };
}

export function formatBibleReference(
  bookName: string,
  chapter: number,
  startVerse?: number,
  endVerse?: number,
  translationShortLabel?: string,
): string {
  let base = `${bookName} ${chapter}`;
  if (startVerse !== undefined) {
    base +=
      endVerse !== undefined && endVerse > startVerse
        ? `:${startVerse}-${endVerse}`
        : `:${startVerse}`;
  }
  return translationShortLabel ? `${base} · ${translationShortLabel}` : base;
}

function readChapterFromStorage(cacheKey: string): BibleVerseDisplayItem[] | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(CHAPTER_CACHE_PREFIX + cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BibleVerseDisplayItem[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore storage quota/parse errors
  }
  return null;
}

function writeChapterToStorage(cacheKey: string, verses: BibleVerseDisplayItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CHAPTER_CACHE_PREFIX + cacheKey, JSON.stringify(verses));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchBibleChapter(
  translation: BibleTranslationCode,
  bookId: number,
  chapter: number,
  signal?: AbortSignal,
): Promise<BibleChapterResult> {
  const cacheKey = `${translation}:${bookId}:${chapter}`;
  const memHit = memoryChapterCache.get(cacheKey);
  if (memHit && memHit.length > 0) {
    return { verses: memHit, source: 'cache' };
  }

  const storedHit = readChapterFromStorage(cacheKey);
  if (storedHit && storedHit.length > 0) {
    memoryChapterCache.set(cacheKey, storedHit);
    return { verses: storedHit, source: 'cache' };
  }

  try {
    const url = `https://bolls.life/get-text/${encodeURIComponent(translation)}/${bookId}/${chapter}/`;
    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const raw = (await res.json()) as Array<{ verse?: number; text?: string }>;
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new Error('Capítulo vazio');
    }

    const verses: BibleVerseDisplayItem[] = raw
      .filter((item) => typeof item.verse === 'number' && typeof item.text === 'string')
      .map((item) => ({
        verse: item.verse as number,
        text: stripBibleHtml(item.text as string),
      }))
      .filter((v) => v.text.length > 0)
      .sort((a, b) => a.verse - b.verse);

    if (verses.length === 0) {
      throw new Error('Sem versículos válidos');
    }

    memoryChapterCache.set(cacheKey, verses);
    writeChapterToStorage(cacheKey, verses);
    return { verses, source: 'online' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }

    const fallback = OFFLINE_FALLBACK_CHAPTERS[`${bookId}:${chapter}`];
    if (fallback && fallback.length > 0) {
      return {
        verses: fallback,
        source: 'offline-fallback',
        error: 'Sem conexão no momento — exibindo versão offline salva.',
      };
    }

    return {
      verses: [],
      source: 'offline-fallback',
      error: 'Não foi possível carregar este capítulo online. Verifique a conexão com a internet.',
    };
  }
}

export async function searchBibleVerses(
  translation: BibleTranslationCode,
  query: string,
  signal?: AbortSignal,
): Promise<{ hits: BibleSearchHit[]; offline: boolean }> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return { hits: [], offline: false };
  }

  try {
    const url = `https://bolls.life/v2/find/${encodeURIComponent(translation)}?search=${encodeURIComponent(trimmed)}&limit=35`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      results?: Array<{ book?: number; chapter?: number; verse?: number; text?: string }>;
    };
    const rows = Array.isArray(data.results) ? data.results : [];
    const hits: BibleSearchHit[] = rows
      .map((row) => {
        const book = typeof row.book === 'number' ? getBibleBookById(row.book) : undefined;
        if (!book || typeof row.chapter !== 'number' || typeof row.verse !== 'number') {
          return null;
        }
        return {
          bookId: book.id,
          bookName: book.name,
          bookAbbrev: book.abbrev,
          chapter: row.chapter,
          verse: row.verse,
          text: stripBibleHtml(row.text ?? ''),
        };
      })
      .filter((h): h is BibleSearchHit => Boolean(h && h.text));

    return { hits, offline: false };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }

    // Offline fallback search across built-in chapters
    const normQuery = normalizeToken(trimmed);
    const offlineHits: BibleSearchHit[] = [];
    for (const [key, verses] of Object.entries(OFFLINE_FALLBACK_CHAPTERS)) {
      const [bookIdStr, chapterStr] = key.split(':');
      const book = getBibleBookById(Number(bookIdStr));
      if (!book) continue;
      for (const v of verses) {
        if (normalizeToken(v.text).includes(normQuery)) {
          offlineHits.push({
            bookId: book.id,
            bookName: book.name,
            bookAbbrev: book.abbrev,
            chapter: Number(chapterStr),
            verse: v.verse,
            text: v.text,
          });
        }
      }
    }
    return { hits: offlineHits, offline: true };
  }
}

export function buildBibleProjectionPayload(params: {
  book: BibleBookMeta;
  chapter: number;
  verses: BibleVerseDisplayItem[];
  settings: BibleSettings;
}): BibleProjectionPayload {
  const sorted = [...params.verses].sort((a, b) => a.verse - b.verse);
  const startVerse = sorted[0]?.verse ?? 1;
  const endVerse = sorted[sorted.length - 1]?.verse ?? startVerse;
  const translationOpt = getBibleTranslationOption(params.settings.translation);

  return {
    reference: formatBibleReference(
      params.book.name,
      params.chapter,
      startVerse,
      endVerse,
      params.settings.showTranslationBadge ? translationOpt.shortLabel : undefined,
    ),
    translationCode: params.settings.translation,
    translationShortLabel: translationOpt.shortLabel,
    bookId: params.book.id,
    bookName: params.book.name,
    chapter: params.chapter,
    startVerse,
    endVerse,
    verses: sorted,
    layout: params.settings.layout,
    theme: params.settings.theme,
    obsBackground: params.settings.obsBackground,
    fontFamily: params.settings.fontFamily,
    fontScale: params.settings.fontScale,
    showTranslationBadge: params.settings.showTranslationBadge,
    showVerseNumbers: params.settings.showVerseNumbers,
  };
}

/**
 * Converts a selected Bible passage (1 or more verses) into a ready-to-project Setlist Song
 * so the operator can also keep Scripture readings inside the worship service order & .json export.
 */
export function buildBibleSongForSetlist(params: {
  book: BibleBookMeta;
  chapter: number;
  verses: BibleVerseDisplayItem[];
  settings: BibleSettings;
  globalStyle: SlideStyle;
  groupSize?: 1 | 2;
}): Song {
  const sorted = [...params.verses].sort((a, b) => a.verse - b.verse);
  const startVerse = sorted[0]?.verse ?? 1;
  const endVerse = sorted[sorted.length - 1]?.verse ?? startVerse;
  const translationOpt = getBibleTranslationOption(params.settings.translation);
  const groupSize = params.groupSize ?? 1;

  const slides: string[] = [];
  for (let i = 0; i < sorted.length; i += groupSize) {
    const chunk = sorted.slice(i, i + groupSize);
    const first = chunk[0].verse;
    const last = chunk[chunk.length - 1].verse;
    const refLabel = formatBibleReference(
      params.book.name,
      params.chapter,
      first,
      last,
      params.settings.showTranslationBadge ? translationOpt.shortLabel : undefined,
    );
    const body = chunk
      .map((v) => (chunk.length > 1 ? `${v.verse}. ${v.text}` : v.text))
      .join('\n');
    slides.push(`*${refLabel}*\n${body}`);
  }

  const theme = BIBLE_THEMES[params.settings.theme];
  const customStyle: SlideStyle =
    params.settings.theme === 'inherit-global'
      ? cloneStyle(params.globalStyle)
      : createDefaultStyle({
          fontFamily: params.settings.fontFamily,
          fontSizeVw: Math.round(4.1 * params.settings.fontScale * 10) / 10,
          fontWeight: 400,
          uppercase: false,
          textAlign: 'center',
          textColor: theme.textColor,
          textShadow: true,
          textShadowIntensity: 1.5,
          background: {
            type: 'gradient',
            solidColor: '#0A1324',
            gradientStart:
              params.settings.theme === 'warm-gold'
                ? '#2B1F11'
                : params.settings.theme === 'minimal-slate'
                  ? '#171A21'
                  : '#162847',
            gradientEnd:
              params.settings.theme === 'warm-gold'
                ? '#090705'
                : params.settings.theme === 'minimal-slate'
                  ? '#07080B'
                  : '#050811',
            gradientAngle: 155,
            imageUrl: null,
            animatedPreset: 'midnight-aurora',
            overlayOpacity: 20,
          },
          enterEffect: 'fade',
          exitEffect: 'fade',
          transitionDurationMs: 420,
          waitForExitBeforeEnter: true,
          kinetic: createDefaultKineticConfig({
            granularity: 'block',
            layoutMode: 'standard',
            accentFontFamily: 'Montserrat',
            accentColor: theme.accentColor,
            accentScale: 0.72,
            lineGapEm: 0.42,
            lineHeight: 1.38,
          }),
        });

  const title = `Bíblia · ${formatBibleReference(
    params.book.name,
    params.chapter,
    startVerse,
    endVerse,
    translationOpt.shortLabel,
  )}`;

  return {
    id: `bible-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    lyrics: slides.join('\n\n'),
    splitMode: 'double-newline',
    styleMode: params.settings.theme === 'inherit-global' ? 'global' : 'custom',
    customStyle: params.settings.theme === 'inherit-global' ? null : customStyle,
    slideOverrides: {},
  };
}
