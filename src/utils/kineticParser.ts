import type {
  AnimationGranularity,
  KineticConfig,
  KineticLayoutMode,
} from '../types/presentation';

export interface KineticSegment {
  text: string;
  highlighted: boolean;
}

export interface KineticWordToken {
  text: string;
  highlighted: boolean;
  index: number;
}

export interface KineticCharToken {
  char: string;
  highlighted: boolean;
  index: number;
}

export interface KineticLine {
  lineIndex: number;
  rawText: string;
  isHeroLine: boolean;
  segments: KineticSegment[];
  words: KineticWordToken[];
  chars: KineticCharToken[];
}

/**
 * Parses inline *highlighted* markers inside a single line of lyrics.
 * Example: "*JESUS* é o Senhor" -> [{ text: "JESUS", highlighted: true }, { text: " é o Senhor", highlighted: false }]
 */
export function parseInlineHighlights(line: string, forceHighlight = false): KineticSegment[] {
  if (!line) return [];
  if (forceHighlight) {
    return [{ text: line.replace(/\*([^*]+)\*/g, '$1'), highlighted: true }];
  }

  const segments: KineticSegment[] = [];
  const regex = /\*([^*\n]+)\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: line.slice(lastIndex, match.index), highlighted: false });
    }
    segments.push({ text: match[1], highlighted: true });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    segments.push({ text: line.slice(lastIndex), highlighted: false });
  }

  return segments.length > 0 ? segments : [{ text: line, highlighted: false }];
}

/**
 * Strips inline *highlight* markers for plain-text previews (like slide card captions or aria-labels).
 */
export function stripHighlightMarkers(text: string): string {
  return text.replace(/\*([^*\n]+)\*/g, '$1');
}

/**
 * Tokenizes a multi-line slide into lines, words, and characters with sequential animation indices
 * so stagger delays flow seamlessly across the entire slide.
 */
export function buildKineticLines(
  slideText: string,
  layoutMode: KineticLayoutMode,
): KineticLine[] {
  if (!slideText.trim()) return [];

  const rawLines = slideText.replace(/\r\n/g, '\n').split('\n');
  let wordCounter = 0;
  let charCounter = 0;

  return rawLines.map((rawLine, lineIndex) => {
    const isHeroLine = layoutMode === 'hero-top' && lineIndex === 0;
    const segments = parseInlineHighlights(rawLine, isHeroLine);

    const words: KineticWordToken[] = [];
    const chars: KineticCharToken[] = [];

    for (const seg of segments) {
      // Split words while preserving spaces cleanly as inter-word gaps
      const parts = seg.text.split(/(\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          // Whitespace separator attached to next visual gap; skip incrementing word index
          continue;
        }
        words.push({
          text: part,
          highlighted: seg.highlighted,
          index: wordCounter++,
        });
      }

      for (const ch of Array.from(seg.text)) {
        chars.push({
          char: ch,
          highlighted: seg.highlighted,
          index: ch === ' ' ? charCounter : charCounter++,
        });
      }
    }

    return {
      lineIndex,
      rawText: rawLine,
      isHeroLine,
      segments,
      words,
      chars,
    };
  });
}

/**
 * Computes capped stagger delay in ms for a given unit index so long stanzas never take too long.
 */
export function computeStaggerDelayMs(
  index: number,
  granularity: AnimationGranularity,
  staggerMs: number,
): number {
  if (granularity === 'block' || index <= 0) return 0;
  const effectiveStep = granularity === 'char' ? Math.min(staggerMs, 65) : staggerMs;
  const maxDelay = granularity === 'char' ? 1400 : 1800;
  return Math.min(index * effectiveStep, maxDelay);
}

/**
 * Calculates total exit animation duration (including per-line/word/char stagger)
 * so sequential transitions wait until the outgoing slide is completely gone.
 */
export function computeTotalExitDurationMs(
  text: string,
  durationMs: number,
  kinetic: Pick<KineticConfig, 'granularity' | 'staggerMs' | 'layoutMode'>,
  exitEffect: string,
  hasWordOverrides = false,
): number {
  if (!text || exitEffect === 'none') return 0;

  // Whole-block exits animate the entire block together regardless of granularity
  if (
    kinetic.granularity === 'block' ||
    exitEffect === 'scroll-up-cut' ||
    exitEffect === 'crt-off'
  ) {
    return durationMs;
  }

  const lines = buildKineticLines(text, kinetic.layoutMode);
  if (lines.length === 0) return durationMs;

  if (kinetic.granularity === 'line') {
    const maxLineIndex = lines[lines.length - 1].lineIndex;
    const lineDelay = computeStaggerDelayMs(
      maxLineIndex,
      'line',
      Math.min(kinetic.staggerMs, 60),
    );
    return durationMs + lineDelay;
  }

  if (kinetic.granularity === 'char' && !hasWordOverrides) {
    let maxCharIndex = 0;
    for (const line of lines) {
      for (const ch of line.chars) {
        if (ch.char !== ' ' && ch.index > maxCharIndex) {
          maxCharIndex = ch.index;
        }
      }
    }
    const charDelay = computeStaggerDelayMs(maxCharIndex, 'char', 18);
    return durationMs + charDelay;
  }

  // Word granularity (or char falling back to word rendering when per-word overrides exist)
  let maxWordIndex = 0;
  for (const line of lines) {
    for (const word of line.words) {
      if (word.index > maxWordIndex) {
        maxWordIndex = word.index;
      }
    }
  }
  const wordDelay = computeStaggerDelayMs(
    maxWordIndex,
    'word',
    Math.min(kinetic.staggerMs, 35),
  );
  return durationMs + wordDelay;
}

/**
 * Wraps the selected range inside a textarea with *...* highlight markers (or removes them if already wrapped).
 */
export function toggleHighlightSelection(
  fullText: string,
  selectionStart: number,
  selectionEnd: number,
): { nextText: string; nextStart: number; nextEnd: number } {
  const start = Math.max(0, Math.min(selectionStart, fullText.length));
  const end = Math.max(start, Math.min(selectionEnd, fullText.length));

  if (start === end) {
    const inserted = '*destaque*';
    const nextText = fullText.slice(0, start) + inserted + fullText.slice(end);
    return { nextText, nextStart: start + 1, nextEnd: start + inserted.length - 1 };
  }

  const selected = fullText.slice(start, end);
  // If already wrapped inside asterisks, unwrap cleanly
  if (selected.startsWith('*') && selected.endsWith('*') && selected.length >= 2) {
    const unwrapped = selected.slice(1, -1);
    return {
      nextText: fullText.slice(0, start) + unwrapped + fullText.slice(end),
      nextStart: start,
      nextEnd: start + unwrapped.length,
    };
  }

  const wrapped = `*${selected}*`;
  return {
    nextText: fullText.slice(0, start) + wrapped + fullText.slice(end),
    nextStart: start + 1,
    nextEnd: end + 1,
  };
}
