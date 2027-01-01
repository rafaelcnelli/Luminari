import { buildGoogleFontUrl } from './serialization';

const loadedFonts = new Set<string>(['Montserrat', 'Playfair Display', 'Plus Jakarta Sans', 'JetBrains Mono']);

/**
 * Dynamically injects a Google Fonts <link> stylesheet into document.head
 * so both the Operator Console and Projection Window render any chosen font live.
 */
export function loadGoogleFont(fontFamily: string): void {
  if (typeof document === 'undefined') return;
  const trimmed = fontFamily.trim();
  if (!trimmed) return;

  const key = trimmed.toLowerCase();
  if (loadedFonts.has(trimmed) || loadedFonts.has(key)) return;

  const linkId = `gf-${key.replace(/[^a-z0-9]+/g, '-')}`;
  if (document.getElementById(linkId)) {
    loadedFonts.add(trimmed);
    return;
  }

  const href = buildGoogleFontUrl(trimmed);
  if (!href) return;

  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
  loadedFonts.add(trimmed);
}

/**
 * Loads an entire deduplicated Set / iterable of Google Fonts into document.head.
 */
export function loadGoogleFonts(fontFamilies: Iterable<string>): void {
  const unique = new Set<string>();
  for (const font of fontFamilies) {
    const trimmed = font.trim();
    if (trimmed) unique.add(trimmed);
  }
  unique.forEach((font) => loadGoogleFont(font));
}
