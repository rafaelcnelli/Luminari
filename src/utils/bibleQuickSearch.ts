import { BIBLE_BOOKS, type BibleBookMeta } from './bibleData';

export type QuickBibleTestament = 'AT' | 'NT';
export type QuickBibleStep = 'testament' | 'book' | 'chapter' | 'verse';

export interface NumericAutocompleteResult {
  sanitizedDigits: string;
  matches: number[];
  uniqueMatch: number | null;
  exactMatch: number | null;
}

export function normalizeQuickQuery(value: string): string {
  const base = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.,;:/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Convert Roman numeral book prefixes when followed by space (e.g. "ii co" -> "2 co")
  return base
    .replace(/^iii\s+/, '3 ')
    .replace(/^ii\s+/, '2 ')
    .replace(/^i\s+/, '1 ');
}

function getBooksInScope(testament?: QuickBibleTestament | null): readonly BibleBookMeta[] {
  if (!testament) return BIBLE_BOOKS;
  return BIBLE_BOOKS.filter((b) => b.testament === testament);
}

/**
 * Filters canonical Portuguese Bible books for fast keyboard autocomplete.
 * Prioritizes leading name/abbreviation matches, and falls back to word-prefix
 * matching (e.g. "cor" -> 1 Coríntios, 2 Coríntios) only when no leading match exists.
 */
export function filterBooksForQuickSearch(
  rawQuery: string,
  testament?: QuickBibleTestament | null,
): BibleBookMeta[] {
  const pool = getBooksInScope(testament);
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return [...pool];
  }

  // Exact accented "jó" distinguishes Jó (AT) from João (NT) immediately
  if (trimmed.toLowerCase() === 'jó') {
    const job = pool.find((b) => b.id === 18);
    if (job) return [job];
  }

  const norm = normalizeQuickQuery(trimmed);
  const compact = norm.replace(/\s+/g, '');
  if (!compact) return [...pool];

  const primaryMatches = pool.filter((book) => {
    const bookNorm = normalizeQuickQuery(book.name);
    const bookCompact = bookNorm.replace(/\s+/g, '');
    const abbrevCompact = normalizeQuickQuery(book.abbrev).replace(/\s+/g, '');

    if (bookNorm.startsWith(norm) || bookCompact.startsWith(compact)) {
      return true;
    }

    if (compact.length >= 2) {
      if (abbrevCompact === compact || abbrevCompact.startsWith(compact)) {
        return true;
      }
      if (
        book.aliases.some((alias) => {
          const aliasCompact = normalizeQuickQuery(alias).replace(/\s+/g, '');
          return aliasCompact === compact || (compact.length >= 3 && aliasCompact.startsWith(compact));
        })
      ) {
        return true;
      }
    }

    return false;
  });

  if (primaryMatches.length > 0) {
    return primaryMatches;
  }

  // Secondary fallback: match word prefix inside numbered books (e.g. "cor" -> 1/2 Coríntios, "ped" -> 1/2 Pedro)
  const wordMatches = pool.filter((book) => {
    const words = normalizeQuickQuery(book.name).split(' ');
    return words.some((word) => word.startsWith(compact));
  });
  if (wordMatches.length > 0) {
    return wordMatches;
  }

  // Final forgiving substring match
  return pool.filter((book) => {
    const bookCompact = normalizeQuickQuery(book.name).replace(/\s+/g, '');
    return bookCompact.includes(compact);
  });
}

/**
 * Returns the unique matching Bible book when the operator has typed enough characters
 * (>= 2, or exact accented "jó") to narrow the list down to a single unambiguous book.
 */
export function findUniqueBookMatch(
  rawQuery: string,
  testament?: QuickBibleTestament | null,
): BibleBookMeta | null {
  const trimmed = rawQuery.trim();
  if (!trimmed) return null;

  if (trimmed.toLowerCase() === 'jó') {
    const pool = getBooksInScope(testament);
    return pool.find((b) => b.id === 18) ?? null;
  }

  const compact = normalizeQuickQuery(trimmed).replace(/\s+/g, '');
  if (compact.length < 2) {
    return null;
  }

  const matches = filterBooksForQuickSearch(trimmed, testament);
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Resolves prefix-based numeric autocomplete for chapter or verse numbers in 1..maxNumber.
 * Example: maxNumber = 21 (João):
 *  - "3"  -> matches [3] -> uniqueMatch = 3 (no 30..39 exists!)
 *  - "1"  -> matches [1, 10..19] -> uniqueMatch = null, exactMatch = 1
 *  - "16" -> matches [16] -> uniqueMatch = 16
 */
export function resolveNumericAutocomplete(
  rawQuery: string,
  maxNumber: number,
): NumericAutocompleteResult {
  const digitsOnly = rawQuery.replace(/\D+/g, '').replace(/^0+/, '');
  if (!digitsOnly || maxNumber < 1) {
    return {
      sanitizedDigits: '',
      matches: [],
      uniqueMatch: null,
      exactMatch: null,
    };
  }

  const matches: number[] = [];
  for (let n = 1; n <= maxNumber; n += 1) {
    if (String(n).startsWith(digitsOnly)) {
      matches.push(n);
    }
  }

  const parsedExact = Number(digitsOnly);
  const exactMatch =
    Number.isInteger(parsedExact) && parsedExact >= 1 && parsedExact <= maxNumber
      ? parsedExact
      : null;

  return {
    sanitizedDigits: digitsOnly,
    matches,
    uniqueMatch: matches.length === 1 ? matches[0] : null,
    exactMatch,
  };
}
