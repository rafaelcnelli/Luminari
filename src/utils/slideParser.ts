import type { Song, SplitMode } from '../types/presentation';

/**
 * Splits raw song lyrics into presentation slides.
 * - 'double-newline': blank lines (\n\n) delimit slides (Holyrics standard).
 * - 'single-newline': each non-empty line becomes its own slide.
 */
export function parseLyricsToSlides(lyrics: string, splitMode: SplitMode = 'double-newline'): string[] {
  const normalized = lyrics.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  if (splitMode === 'single-newline') {
    return normalized
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
  }

  return normalized
    .split(/\n[ \t]*\n+/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trimEnd())
        .join('\n')
        .trim(),
    )
    .filter((block) => block.length > 0);
}

export interface NavigationTarget {
  songId: string;
  slideIndex: number;
}

/**
 * Computes the next or previous slide target across the current song (and adjacent songs if enabled).
 */
export function navigateSlide(
  songs: Song[],
  currentSongId: string | null,
  currentSlideIndex: number,
  direction: 'next' | 'prev',
  autoAdvanceNextSong: boolean,
): NavigationTarget | null {
  if (songs.length === 0) return null;

  const songIdx = currentSongId ? songs.findIndex((s) => s.id === currentSongId) : 0;
  const activeIdx = songIdx >= 0 ? songIdx : 0;
  const currentSong = songs[activeIdx];
  const currentSlides = parseLyricsToSlides(currentSong.lyrics, currentSong.splitMode);

  if (direction === 'next') {
    if (currentSlides.length > 0 && currentSlideIndex < currentSlides.length - 1) {
      return { songId: currentSong.id, slideIndex: currentSlideIndex + 1 };
    }
    if (!autoAdvanceNextSong) {
      return null;
    }
    // Find next song that has at least 1 slide
    for (let i = activeIdx + 1; i < songs.length; i++) {
      const nextSlides = parseLyricsToSlides(songs[i].lyrics, songs[i].splitMode);
      if (nextSlides.length > 0) {
        return { songId: songs[i].id, slideIndex: 0 };
      }
    }
    return null;
  }

  // direction === 'prev'
  if (currentSlides.length > 0 && currentSlideIndex > 0) {
    return { songId: currentSong.id, slideIndex: Math.min(currentSlideIndex - 1, currentSlides.length - 1) };
  }
  if (!autoAdvanceNextSong) {
    return null;
  }
  // Find previous song that has at least 1 slide and jump to its last slide
  for (let i = activeIdx - 1; i >= 0; i--) {
    const prevSlides = parseLyricsToSlides(songs[i].lyrics, songs[i].splitMode);
    if (prevSlides.length > 0) {
      return { songId: songs[i].id, slideIndex: prevSlides.length - 1 };
    }
  }
  return null;
}

/**
 * Pure helper to reorder an array of songs cleanly.
 */
export function reorderSongs(songs: Song[], fromIndex: number, toIndex: number): Song[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= songs.length ||
    toIndex >= songs.length ||
    fromIndex === toIndex
  ) {
    return songs;
  }
  const copy = [...songs];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}
