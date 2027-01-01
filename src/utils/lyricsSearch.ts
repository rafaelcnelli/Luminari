export type LyricsSource = 'lrclib' | 'lyrics.ovh';

export interface SearchSongResult {
  id: string;
  title: string;
  artist: string;
  album?: string;
  durationSec?: number;
  source: LyricsSource;
  lyrics: string | null;
  hasInlineLyrics: boolean;
  isChristian?: boolean;
}

export interface SearchSongsOptions {
  onlyChristian?: boolean;
}

export interface SearchSongsResponse {
  results: SearchSongResult[];
  allResults: SearchSongResult[];
  hiddenNonChristianCount: number;
  hadNetworkError: boolean;
  errorMessage?: string;
}

export interface ExternalLyricsSite {
  id: 'letras' | 'cifraclub' | 'vagalume' | 'google';
  name: string;
  description: string;
  url: string;
}

export interface CleanLyricsOptions {
  removeChords: boolean;
  removeSectionTags: boolean;
  maxLinesPerSlide: 0 | 2 | 4;
}

interface LrcLibItem {
  id?: number;
  trackName?: string;
  name?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
}

interface LyricsOvhSuggestItem {
  id?: number;
  title?: string;
  title_short?: string;
  duration?: number;
  artist?: { name?: string };
  album?: { title?: string };
}

interface LyricsOvhSuggestPayload {
  data?: LyricsOvhSuggestItem[];
}

interface LyricsOvhV1Payload {
  lyrics?: string;
  error?: string;
}

const LRCLIB_CLIENT_HEADER = 'LuminaStage v1.0 (https://github.com/rafaelcnelli/Luminari)';

export function normalizeSearchKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function formatDurationMmSs(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '';
  }
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Curated normalized tokens for Christian, Gospel, Evangelical, and Worship artists (BR + Intl).
 */
const CHRISTIAN_ARTIST_PATTERNS: readonly string[] = [
  'gabriela rocha',
  'fernandinho',
  'aline barros',
  'isadora pompeo',
  'isaias saad',
  'gabriel guedes',
  'preto no branco',
  'casa worship',
  'morada',
  'ministerio zoe',
  'diante do trono',
  'ana paula valadao',
  'andre valadao',
  'nivea soares',
  'juliano son',
  'livres para adorar',
  'kemuel',
  'laura souguellis',
  'rodolfo abrantes',
  'eyshila',
  'damares',
  'anderson freire',
  'bruna karla',
  'midian lima',
  'cassiane',
  'thalles roberto',
  'regis danese',
  'andre e felipe',
  'theo rubia',
  'drops ina',
  'dunamis',
  'alessandro vilas boas',
  'fhop',
  'marcelo markes',
  'lukas agustinho',
  'eli soares',
  'daniela araujo',
  'leonardo goncalves',
  'fernanda brum',
  'kleber lucas',
  'davi sacer',
  'toque no altar',
  'trazendo a arca',
  'renascer praise',
  'voz da verdade',
  'harpa crista',
  'cantor crista',
  'cantor cristao',
  'hinario',
  'hinario adventista',
  'novo som',
  'oficina g3',
  'catedral',
  'rosa de saron',
  'padre marcelo rossi',
  'padre fabio de melo',
  'frei gilson',
  'comunidade catolica shalom',
  'shalom',
  'colo de deus',
  'anjos de resgate',
  'eliana ribeiro',
  'suely facanha',
  'julliany souza',
  'leo brandao',
  'valesca mayssa',
  'sarah farias',
  'maria marcal',
  'stella laura',
  'kellen byanca',
  'heloisa rosa',
  'ludmila ferber',
  'alvaro tito',
  'shirley carvalhaes',
  'cristina mel',
  'elaine martins',
  'elaine de jesus',
  'lauriete',
  'vanilda bordieri',
  'flordelis',
  'marquinhos gomes',
  'paulo cesar baruk',
  'aristeu pires',
  'adhemar de campos',
  'asaraph',
  'asaph borba',
  'vencedores por cristo',
  'comunidade de nilopolis',
  'comunidade da graca',
  'igreja batista da lagoinha',
  'central 3',
  'som do reino',
  'marcos almeida',
  'palavrantiga',
  'projeto sola',
  'vpc',
  'mauro henrique',
  'priscilla alcantara',
  'marcelo aguiar',
  'kleber lucas',
  'lucas silva',
  'ton carfi',
  'jotta a',
  'gabriel arocha',
  'wesley santos',
  'felipe rodrigues',
  'jefferson e suellen',
  'jefferson & suellen',
  'kemilly santos',
  'gerson rufino',
  'mattos nascimento',
  'armando filho',
  'silas magalhaes',
  'nani azevedo',
  'davi silva',
  'samuel messias',
  'marcus salles',
  'arthur callazans',
  'fhop music',
  'get worship',
  'videira',
  'verbo da vida',
  'nova igreja',
  'advec',
  'pib curitiba',
  'hillsong',
  'bethel music',
  'bethel',
  'elevation worship',
  'maverick city',
  'phil wickham',
  'brandon lake',
  'chris tomlin',
  'kari jobe',
  'cody carnes',
  'lauren daigle',
  'jesus culture',
  'passion',
  'planetshakers',
  'gateway worship',
  'matt redman',
  'michael w smith',
  'sinach',
  'cece winans',
  'kirk franklin',
  'tobymac',
  'casting crowns',
  'mercyme',
  'for king country',
  'red rocks worship',
  'upperroom',
  'we the kingdom',
  'charity gayle',
  'israel houghton',
  'don moen',
  'marcos witt',
  'barak',
  'miel san marcos',
  'christine d clario',
  'worship',
  'gospel',
  'louvor',
  'adoracao',
  'ministerio',
  'igreja',
  'church',
  'choir',
  'hymn',
  'praise',
];

const CHRISTIAN_KEYWORDS: readonly string[] = [
  'jesus',
  'deus',
  'senhor',
  'cristo',
  'espirito santo',
  'holy spirit',
  'aleluia',
  'hallelujah',
  'amem',
  'amen',
  'adoracao',
  'adorar',
  'worship',
  'louvor',
  'louvar',
  'praise',
  'salvador',
  'savior',
  'saviour',
  'cruz',
  'graca',
  'grace',
  'misericordia',
  'evangelho',
  'gospel',
  'evangelica',
  'evangelico',
  'crista',
  'cristao',
  'biblia',
  'salmo',
  'psalm',
  'yeshua',
  'yahweh',
  'jeova',
  'jehovah',
  'abba',
  'hosana',
  'hosanna',
  'emanuel',
  'emmanuel',
  'cordeiro',
  'gloria',
  'redentor',
  'messias',
  'ressurreicao',
  'calvario',
  'harpa',
  'hino',
  'igreja',
  'church',
  'altissimo',
  'soberano',
  'todo poderoso',
  'rei dos reis',
  'principe da paz',
  'filho de deus',
  'pai celestial',
  'sangue de jesus',
  'santo de israel',
  'grandioso es tu',
  'porque ele vive',
  'bondade de deus',
  'tu es santo',
  'eu te louvarei',
  'deus poderoso',
  'teu amor',
  'teu espirito',
  'teu nome',
  'teu poder',
  'tua graca',
  'tua gloria',
  'tua presenca',
  'me prostro',
  'em tua presenca',
  'santo espirito',
  'leao da tribo',
  'coracao quebrantado',
  'fe em deus',
  'glorifica',
  'exaltado',
  'majestade',
  'onipotente',
  'eterno deus',
  'el shaddai',
  'adonai',
  'shammah',
  'nissi',
  'jireh',
  'rapha',
  'shalom',
  'god',
  'lord',
  'christ',
  'heaven',
  'almighty',
  'redeemer',
  'lamb of god',
  'king of kings',
  'holy god',
  'our father',
  'blessed',
  'amen',
];

function containsNormalizedToken(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${escaped}(?:\\s|$)`).test(haystack);
}

/**
 * Returns true if the query itself already explicitly targets Christian/gospel music.
 */
export function queryContainsChristianTerm(rawQuery: string): boolean {
  const norm = normalizeSearchKey(rawQuery);
  if (!norm) return false;
  if (CHRISTIAN_ARTIST_PATTERNS.some((a) => containsNormalizedToken(norm, a))) return true;
  return CHRISTIAN_KEYWORDS.some((kw) => containsNormalizedToken(norm, kw));
}

/**
 * Scores how strongly a track matches Christian / Gospel / Evangelical / Worship music.
 * Higher score = stronger match; 0 means no Christian/gospel indicators detected.
 */
export function scoreChristianRelevance(
  item: Pick<SearchSongResult, 'title' | 'artist' | 'album' | 'lyrics'>,
): number {
  const artistNorm = normalizeSearchKey(item.artist);
  const titleNorm = normalizeSearchKey(item.title);
  const albumNorm = normalizeSearchKey(item.album ?? '');
  const lyricsNorm = normalizeSearchKey(item.lyrics ?? '');

  let score = 0;

  for (const pattern of CHRISTIAN_ARTIST_PATTERNS) {
    if (containsNormalizedToken(artistNorm, pattern)) {
      score += 10;
      break;
    }
  }

  if (containsNormalizedToken(albumNorm, 'gospel') || containsNormalizedToken(albumNorm, 'worship') || containsNormalizedToken(albumNorm, 'louvor') || containsNormalizedToken(albumNorm, 'adoracao') || containsNormalizedToken(albumNorm, 'ao vivo')) {
    if (containsNormalizedToken(albumNorm, 'ao vivo') && score === 0) {
      // "Ao Vivo" alone is common in secular music too — do not boost unless paired with another cue
    } else {
      score += 4;
    }
  }

  for (const kw of CHRISTIAN_KEYWORDS) {
    if (containsNormalizedToken(titleNorm, kw)) {
      score += 5;
    }
    if (containsNormalizedToken(albumNorm, kw)) {
      score += 2;
    }
  }

  if (lyricsNorm) {
    let lyricHits = 0;
    for (const kw of CHRISTIAN_KEYWORDS) {
      if (containsNormalizedToken(lyricsNorm, kw)) {
        lyricHits += 1;
        if (lyricHits >= 4) break;
      }
    }
    if (lyricHits >= 2) {
      score += lyricHits * 2;
    } else if (lyricHits === 1 && score > 0) {
      score += 1;
    }
  }

  return score;
}

export function isLikelyChristianSong(
  item: Pick<SearchSongResult, 'title' | 'artist' | 'album' | 'lyrics'>,
): boolean {
  return scoreChristianRelevance(item) > 0;
}

/**
 * Safe https:// deep links to popular Brazilian lyrics & chord websites.
 * When `onlyChristian` is true, appends "gospel" automatically if the query doesn't already specify it.
 */
export function buildExternalLyricsSites(
  rawQuery: string,
  onlyChristian = true,
): ExternalLyricsSite[] {
  const baseQuery = rawQuery.trim();
  const shouldAppendGospel =
    Boolean(baseQuery) && onlyChristian && !queryContainsChristianTerm(baseQuery);
  const q = shouldAppendGospel ? `${baseQuery} gospel` : baseQuery;
  const encoded = encodeURIComponent(q);

  return [
    {
      id: 'letras',
      name: 'Letras.mus.br',
      description: onlyChristian ? 'Letras gospel e louvores' : 'Letras e traduções',
      url: baseQuery
        ? `https://www.letras.mus.br/?q=${encoded}#gsc.tab=0&gsc.q=${encoded}`
        : 'https://www.letras.mus.br/mais-acessadas/gospel/',
    },
    {
      id: 'cifraclub',
      name: 'Cifra Club',
      description: onlyChristian ? 'Cifras e letras gospel' : 'Cifras e letras completas',
      url: baseQuery
        ? `https://www.cifraclub.com.br/?q=${encoded}`
        : 'https://www.cifraclub.com.br/estilos/gospel/',
    },
    {
      id: 'vagalume',
      name: 'Vagalume',
      description: onlyChristian ? 'Busca gospel por trecho ou cantor' : 'Busca por trecho ou artista',
      url: baseQuery
        ? `https://www.vagalume.com.br/search.php?q=${encoded}`
        : 'https://www.vagalume.com.br/browse/style/gospel.html',
    },
    {
      id: 'google',
      name: onlyChristian ? 'Google Gospel' : 'Google Letras',
      description: 'Achar por trecho da letra',
      url: baseQuery
        ? `https://www.google.com/search?q=${encodeURIComponent(
            onlyChristian ? `${q} letra` : `${baseQuery} letra`,
          )}`
        : 'https://www.google.com/search?q=letras+gospel',
    },
  ];
}

// Matches chords like G, Am, D/F#, Em7, C9, Bb7M, Fm7(b5), A4(7/9), C#m7+, G°, Eaug
const SINGLE_CHORD_REGEX =
  /^[A-G](?:#|b)?(?:maj|min|dim|aug|sus|add|m|M|\+|-|°|ø|º)?[0-9]{0,2}(?:M|[+#-])?(?:\([^)]*\))?(?:[0-9#bM+\-°ø/]*)(?:\/[A-G](?:#|b)?)?$/;

const REPEAT_MARKER_REGEX = /^(?:x\d+|\d+x|bis|\(x\d+\)|\(\d+x\))$/i;

const GUITAR_TAB_LINE_REGEX = /^[eEBGDAdg]\|[-0-9hHpPbBrRsS/\\~xX| ]{4,}/;

const BRACKETED_SECTION_REGEX =
  /^\[(?:intro|introdução|verso|verse|estrofe|refrão|refrao|chorus|pré-refrão|pre-refrao|pre-chorus|ponte|bridge|final|outro|ending|solo|interlúdio|interludio|instrumental|passagem|tag|coro|prima|segunda|parte|parte\s+\d+|verso\s+\d+|estrofe\s+\d+|refrão\s+\d+|refrao\s+\d+|ponte\s+\d+|declamação|declamacao|ministração|ministracao|repete)[^\]]*\]$/i;

const BRACKETED_SECTION_PREFIX_REGEX =
  /^\[(?:intro|introdução|verso|verse|estrofe|refrão|refrao|chorus|pré-refrão|pre-refrao|pre-chorus|ponte|bridge|final|outro|ending|solo|interlúdio|interludio|instrumental|passagem|tag|coro|prima|segunda|parte|parte\s+\d+|verso\s+\d+|estrofe\s+\d+|refrão\s+\d+|refrao\s+\d+|ponte\s+\d+|declamação|declamacao|ministração|ministracao|repete)[^\]]*\]\s*(.*)$/i;

const LABEL_ONLY_SECTION_REGEX =
  /^(?:intro|introdução|verso|verse|estrofe|refrão|refrao|chorus|pré-refrão|pre-refrao|pre-chorus|ponte|bridge|final|outro|solo|interlúdio|interludio|instrumental|passagem|tag|coro|parte|declamação|declamacao|ministração|ministracao)(?:\s+\d+[a-z]?)?(?:\s*\([^)]*\))?\s*:?\s*$/i;

const INLINE_METADATA_LINE_REGEX =
  /^(?:tom|afinação|afinacao|capotraste|capo|bpm|andamento|compasso|ritmo|batida|tuning|key)\s*:/i;

const INLINE_CHORD_HEADER_REGEX =
  /^(?:intro|introdução|solo|passagem|interlúdio|interludio|base|rif[fs]?|turnaround)\s*:\s*(.*)$/i;

/**
 * Detects whether a single line consists exclusively of musical chords (e.g. from Cifra Club).
 * Carefully avoids false positives on Portuguese sentences like "A paz" or standalone "É".
 */
export function isChordOnlyLine(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) return false;
  if (GUITAR_TAB_LINE_REGEX.test(trimmed)) return true;

  const headerMatch = trimmed.match(INLINE_CHORD_HEADER_REGEX);
  const candidate = headerMatch ? headerMatch[1].trim() : trimmed;
  if (!candidate) return Boolean(headerMatch);

  // Strip structural separators while keeping parenthesized chord extensions like Fm7(b5) intact
  const cleaned = candidate.replace(/[|•·[\]{}:–—]+/g, ' ').trim();
  if (!cleaned) return false;

  const tokens = cleaned
    .split(/\s+/)
    .map((t) => {
      // Unwrap standalone outer grouping parens like "(G" or "C)" without breaking "Fm7(b5)"
      let s = t.replace(/^\(+/, '');
      const openCount = (s.match(/\(/g) ?? []).length;
      const closeCount = (s.match(/\)/g) ?? []).length;
      if (closeCount > openCount) {
        s = s.replace(/\)+$/, '');
      }
      return s;
    })
    .filter(Boolean);
  if (tokens.length === 0) return false;

  let chordCount = 0;
  for (const token of tokens) {
    if (REPEAT_MARKER_REGEX.test(token)) continue;
    // Reject tokens containing accented Portuguese characters (e.g. "É", "À", "Ó")
    if (/[áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(token)) return false;
    if (!SINGLE_CHORD_REGEX.test(token)) return false;
    chordCount += 1;
  }

  if (chordCount === 0) return false;

  // Guard against standalone Portuguese single-letter words "A" and "E"
  if (tokens.length === 1 && (tokens[0] === 'A' || tokens[0] === 'E') && !headerMatch) {
    return false;
  }

  return true;
}

/**
 * Strips inline bracketed section labels like `[Refrão]`, `[Intro] G D Em`, or `Tom: G`.
 */
export function isSectionOrMetadataLine(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) return false;
  if (GUITAR_TAB_LINE_REGEX.test(trimmed)) return true;
  if (INLINE_METADATA_LINE_REGEX.test(trimmed)) return true;
  if (BRACKETED_SECTION_REGEX.test(trimmed)) return true;
  const bracketPrefix = trimmed.match(BRACKETED_SECTION_PREFIX_REGEX);
  if (bracketPrefix && (!bracketPrefix[1].trim() || isChordOnlyLine(bracketPrefix[1]))) {
    return true;
  }
  if (LABEL_ONLY_SECTION_REGEX.test(trimmed)) return true;
  // Also handle inline `Intro: G D Em C` when metadata cleanup is requested
  const headerMatch = trimmed.match(INLINE_CHORD_HEADER_REGEX);
  if (headerMatch && (!headerMatch[1].trim() || isChordOnlyLine(trimmed))) {
    return true;
  }
  return false;
}

/**
 * Cleans copied lyrics/chords from sites like Cifra Club, Letras.mus.br, or Vagalume
 * and optionally splits long stanzas into projection-ready slide blocks.
 */
export function cleanLyricsText(rawText: string, options: CleanLyricsOptions): string {
  const normalized = rawText.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const filtered: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      // Preserve single blank separator between stanzas
      if (filtered.length > 0 && filtered[filtered.length - 1] !== '') {
        filtered.push('');
      }
      continue;
    }

    if (options.removeSectionTags && isSectionOrMetadataLine(trimmed)) {
      continue;
    }

    if (options.removeChords && isChordOnlyLine(trimmed)) {
      continue;
    }

    // Strip inline trailing/leading chord markers like `[C]`, `[G/B]` when removeChords is enabled
    const cleanedLine = options.removeChords
      ? trimmed
          .replace(/\[([A-G](?:#|b)?(?:maj|min|dim|aug|sus|add|m|M|\+|-|°|ø|º)?[0-9]{0,2}(?:\([^)]*\))?(?:\/[A-G](?:#|b)?)?)\]/g, '')
          .replace(/\s{2,}/g, ' ')
          .trim()
      : trimmed;

    if (!cleanedLine) continue;
    filtered.push(cleanedLine);
  }

  while (filtered.length > 0 && filtered[filtered.length - 1] === '') {
    filtered.pop();
  }

  const joined = filtered.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!joined || options.maxLinesPerSlide === 0) {
    return joined;
  }

  // Re-chunk each stanza so no slide exceeds maxLinesPerSlide
  const stanzas = joined
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((block) => block.length > 0);

  const chunks: string[] = [];
  for (const stanza of stanzas) {
    for (let i = 0; i < stanza.length; i += options.maxLinesPerSlide) {
      chunks.push(stanza.slice(i, i + options.maxLinesPerSlide).join('\n'));
    }
  }

  return chunks.join('\n\n');
}

function deduplicateResults(items: SearchSongResult[]): SearchSongResult[] {
  const map = new Map<string, SearchSongResult>();

  for (const item of items) {
    const key = `${normalizeSearchKey(item.artist)}::${normalizeSearchKey(item.title)}`;
    if (!key || key === '::') continue;

    const existing = map.get(key);
    if (!existing) {
      map.set(key, item);
      continue;
    }

    // Prefer results that already include full plain lyrics inline
    if (!existing.hasInlineLyrics && item.hasInlineLyrics) {
      map.set(key, {
        ...item,
        album: item.album || existing.album,
        durationSec: item.durationSec ?? existing.durationSec,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.hasInlineLyrics !== b.hasInlineLyrics) {
      return a.hasInlineLyrics ? -1 : 1;
    }
    return 0;
  });
}

async function fetchLrcLibSearch(query: string, signal?: AbortSignal): Promise<SearchSongResult[]> {
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    signal,
    headers: {
      'Lrclib-Client': LRCLIB_CLIENT_HEADER,
    },
  });
  if (!res.ok) {
    throw new Error(`LRCLIB HTTP ${res.status}`);
  }
  const data = (await res.json()) as LrcLibItem[];
  if (!Array.isArray(data)) return [];

  const results: SearchSongResult[] = [];
  for (const item of data) {
    if (item.instrumental) continue;
    const title = (item.trackName ?? item.name ?? '').trim();
    const artist = (item.artistName ?? '').trim();
    if (!title || !artist) continue;
    const plain = typeof item.plainLyrics === 'string' ? item.plainLyrics.trim() : '';
    results.push({
      id: `lrclib-${item.id ?? `${artist}-${title}`}`,
      title,
      artist,
      album: item.albumName?.trim() || undefined,
      durationSec: typeof item.duration === 'number' ? item.duration : undefined,
      source: 'lrclib',
      lyrics: plain || null,
      hasInlineLyrics: plain.length > 0,
    });
  }
  return results;
}

async function fetchLyricsOvhSuggest(
  query: string,
  signal?: AbortSignal,
): Promise<SearchSongResult[]> {
  const url = `https://api.lyrics.ovh/suggest/${encodeURIComponent(query)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Lyrics.ovh HTTP ${res.status}`);
  }
  const payload = (await res.json()) as LyricsOvhSuggestPayload;
  if (!Array.isArray(payload?.data)) return [];

  const results: SearchSongResult[] = [];
  for (const item of payload.data) {
    const title = (item.title_short ?? item.title ?? '').trim();
    const artist = (item.artist?.name ?? '').trim();
    if (!title || !artist) continue;
    results.push({
      id: `ovh-${item.id ?? `${artist}-${title}`}`,
      title,
      artist,
      album: item.album?.title?.trim() || undefined,
      durationSec: typeof item.duration === 'number' ? item.duration : undefined,
      source: 'lyrics.ovh',
      lyrics: null,
      hasInlineLyrics: false,
    });
  }
  return results;
}

/**
 * Searches real public CORS-enabled lyrics APIs (LRCLIB + Lyrics.ovh) in parallel.
 * By default filters and prioritizes Christian, Gospel, Evangelical, and Worship tracks.
 */
export async function searchSongsOnline(
  rawQuery: string,
  signal?: AbortSignal,
  options: SearchSongsOptions = {},
): Promise<SearchSongsResponse> {
  const query = rawQuery.trim();
  const onlyChristian = options.onlyChristian ?? true;
  if (!query) {
    return { results: [], allResults: [], hiddenNonChristianCount: 0, hadNetworkError: false };
  }

  const queries: Promise<SearchSongResult[]>[] = [
    fetchLrcLibSearch(query, signal),
    fetchLyricsOvhSuggest(query, signal),
  ];

  // When Christian/Gospel mode is active and the term itself doesn't name an artist/gospel keyword,
  // add a parallel gospel-hinted search on LRCLIB to surface worship versions reliably.
  if (onlyChristian && !queryContainsChristianTerm(query)) {
    queries.push(fetchLrcLibSearch(`${query} gospel`, signal));
    queries.push(fetchLrcLibSearch(`${query} worship`, signal));
  }

  const settled = await Promise.allSettled(queries);

  if (signal?.aborted) {
    return { results: [], allResults: [], hiddenNonChristianCount: 0, hadNetworkError: false };
  }

  const combined: SearchSongResult[] = [];
  let fulfilledCount = 0;

  for (const entry of settled) {
    if (entry.status === 'fulfilled') {
      fulfilledCount += 1;
      combined.push(...entry.value);
    }
  }

  if (fulfilledCount === 0) {
    return {
      results: [],
      allResults: [],
      hiddenNonChristianCount: 0,
      hadNetworkError: true,
      errorMessage:
        'Não foi possível consultar os catálogos online no momento. Verifique sua conexão ou abra a busca direta nos sites brasileiros abaixo.',
    };
  }

  const dedupedWithScore = deduplicateResults(combined).map((item) => {
    const score = scoreChristianRelevance(item);
    return {
      item: {
        ...item,
        isChristian: score > 0,
      },
      score,
    };
  });

  dedupedWithScore.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.item.hasInlineLyrics !== b.item.hasInlineLyrics) {
      return a.item.hasInlineLyrics ? -1 : 1;
    }
    return 0;
  });

  const allResults = dedupedWithScore.map((entry) => entry.item).slice(0, 40);
  const christianResults = dedupedWithScore
    .filter((entry) => entry.score > 0)
    .map((entry) => entry.item)
    .slice(0, 30);

  return {
    results: onlyChristian ? christianResults : allResults,
    allResults,
    hiddenNonChristianCount: Math.max(0, allResults.length - christianResults.length),
    hadNetworkError: false,
  };
}

/**
 * Fetches full plain lyrics for a selected search result (using inline lyrics when available,
 * otherwise querying Lyrics.ovh /v1 and falling back to LRCLIB /api/get).
 */
export async function fetchLyricsForResult(
  result: SearchSongResult,
  signal?: AbortSignal,
): Promise<{ lyrics: string | null; source: LyricsSource; error?: string }> {
  if (result.lyrics && result.lyrics.trim().length > 0) {
    return { lyrics: result.lyrics.trim(), source: result.source };
  }

  // Try Lyrics.ovh direct endpoint
  try {
    const ovhUrl = `https://api.lyrics.ovh/v1/${encodeURIComponent(result.artist)}/${encodeURIComponent(result.title)}`;
    const res = await fetch(ovhUrl, { signal });
    if (res.ok) {
      const data = (await res.json()) as LyricsOvhV1Payload;
      const text = typeof data.lyrics === 'string' ? data.lyrics.replace(/\r\n?/g, '\n').trim() : '';
      if (text) {
        return { lyrics: text, source: 'lyrics.ovh' };
      }
    }
  } catch {
    if (signal?.aborted) {
      return { lyrics: null, source: result.source };
    }
  }

  // Fallback to LRCLIB exact match
  try {
    const lrcUrl = `https://lrclib.net/api/get?track_name=${encodeURIComponent(result.title)}&artist_name=${encodeURIComponent(result.artist)}`;
    const res = await fetch(lrcUrl, {
      signal,
      headers: {
        'Lrclib-Client': LRCLIB_CLIENT_HEADER,
      },
    });
    if (res.ok) {
      const data = (await res.json()) as LrcLibItem;
      const text = typeof data.plainLyrics === 'string' ? data.plainLyrics.trim() : '';
      if (text) {
        return { lyrics: text, source: 'lrclib' };
      }
    }
  } catch {
    if (signal?.aborted) {
      return { lyrics: null, source: result.source };
    }
  }

  return {
    lyrics: null,
    source: result.source,
    error:
      'Letra completa indisponível automaticamente para esta faixa. Use os botões acima para abrir no Letras.mus.br ou Cifra Club, copie e cole na aba "Colar Letra ou Cifra".',
  };
}
