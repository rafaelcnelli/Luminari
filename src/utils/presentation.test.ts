import test from 'node:test';
import assert from 'node:assert/strict';
import { navigateSlide, parseLyricsToSlides, reorderSongs } from './slideParser';
import {
  buildGoogleFontUrl,
  createSongFromTxt,
  exportPresentationToJson,
  parsePresentationJson,
} from './serialization';
import { createDefaultStyle, createInitialPresentation, KINETIC_STYLE_PRESETS } from './defaultData';
import {
  buildKineticLines,
  computeStaggerDelayMs,
  computeTotalExitDurationMs,
  parseInlineHighlights,
  stripHighlightMarkers,
  toggleHighlightSelection,
} from './kineticParser';
import {
  collectPresentationFonts,
  collectSlideFonts,
  computeDragOffsetPercent,
  resolveEffectiveSlide,
} from './styleResolver';
import {
  computeMonitorMapLayout,
  computeWindowFeaturesForScreen,
  formatElapsedTimer,
  normalizeScreenList,
  pickDefaultProjectionScreen,
  resolveNextSlidePreview,
  type BrowserScreenDetailed,
} from './displayManager';
import {
  buildExternalLyricsSites,
  cleanLyricsText,
  formatDurationMmSs,
  isChordOnlyLine,
  isLikelyChristianSong,
  isSectionOrMetadataLine,
  queryContainsChristianTerm,
  scoreChristianRelevance,
} from './lyricsSearch';
import {
  filterBooksForQuickSearch,
  findUniqueBookMatch,
  resolveNumericAutocomplete,
} from './bibleQuickSearch';
import {
  BIBLE_BOOKS,
  BIBLE_TRANSLATIONS,
  createDefaultBibleSettings,
} from './bibleData';
import {
  buildBibleProjectionPayload,
  buildBibleSongForSetlist,
  formatBibleReference,
  parseBibleReference,
  stripBibleHtml,
} from './bibleService';

test('parseLyricsToSlides splits by blank lines (double-newline mode)', () => {
  const lyrics = 'Linha 1\nLinha 2\n\nLinha 3\nLinha 4\n\n\nLinha 5';
  const slides = parseLyricsToSlides(lyrics, 'double-newline');
  assert.deepEqual(slides, ['Linha 1\nLinha 2', 'Linha 3\nLinha 4', 'Linha 5']);
});

test('parseLyricsToSlides handles Windows CRLF and whitespace-only separator lines', () => {
  const lyrics = 'Estrofe A\r\nVerso 2\r\n   \r\nEstrofe B';
  const slides = parseLyricsToSlides(lyrics, 'double-newline');
  assert.deepEqual(slides, ['Estrofe A\nVerso 2', 'Estrofe B']);
});

test('parseLyricsToSlides splits by single line when single-newline mode is active', () => {
  const lyrics = 'Linha 1\nLinha 2\n\nLinha 3';
  const slides = parseLyricsToSlides(lyrics, 'single-newline');
  assert.deepEqual(slides, ['Linha 1', 'Linha 2', 'Linha 3']);
});

test('navigateSlide moves within song and auto-advances to next song when enabled', () => {
  const pres = createInitialPresentation();
  const [song1, song2] = pres.songs;
  const song1Slides = parseLyricsToSlides(song1.lyrics, song1.splitMode);

  assert.deepEqual(navigateSlide(pres.songs, song1.id, 0, 'next', true), {
    songId: song1.id,
    slideIndex: 1,
  });
  assert.deepEqual(navigateSlide(pres.songs, song1.id, song1Slides.length - 1, 'next', true), {
    songId: song2.id,
    slideIndex: 0,
  });
  assert.equal(navigateSlide(pres.songs, song1.id, song1Slides.length - 1, 'next', false), null);
  assert.deepEqual(navigateSlide(pres.songs, song2.id, 0, 'prev', true), {
    songId: song1.id,
    slideIndex: song1Slides.length - 1,
  });
});

test('reorderSongs moves items without mutating original array', () => {
  const pres = createInitialPresentation();
  const reordered = reorderSongs(pres.songs, 0, 1);
  assert.equal(reordered[0].id, pres.songs[1].id);
  assert.equal(pres.songs[0].id, 'song-grandioso');
});

test('resolveEffectiveSlide cascades Global -> Custom Song -> Slide Override -> Word Overrides cleanly', () => {
  const pres = createInitialPresentation();
  const [globalSong, luzSong, estacoesSong] = pres.songs;

  // Global song uses globalStyle and ignores overrides
  const rGlobal = resolveEffectiveSlide(globalSong, pres.globalStyle, 0);
  assert.equal(rGlobal.style.fontFamily, pres.globalStyle.fontFamily);
  assert.equal(rGlobal.hasAnySlideCustomization, false);

  // Custom song with slide 2 override uses Cinzel on slide 2, Playfair Display on slide 0
  const rLuz0 = resolveEffectiveSlide(luzSong, pres.globalStyle, 0);
  const rLuz2 = resolveEffectiveSlide(luzSong, pres.globalStyle, 2);
  assert.equal(rLuz0.style.fontFamily, 'Playfair Display');
  assert.equal(rLuz0.hasSlideStyleOverride, false);
  assert.equal(rLuz2.style.fontFamily, 'Cinzel');
  assert.equal(rLuz2.hasSlideStyleOverride, true);

  // Custom song with word overrides on slide 0 preserves them when toggled to global and back
  const rEst0 = resolveEffectiveSlide(estacoesSong, pres.globalStyle, 0);
  assert.equal(rEst0.hasWordOverrides, true);
  assert.equal(rEst0.wordOverrides[0]?.fontFamily, 'Permanent Marker');

  const toggledToGlobal = { ...estacoesSong, styleMode: 'global' as const };
  const rToggled = resolveEffectiveSlide(toggledToGlobal, pres.globalStyle, 0);
  assert.equal(rToggled.style.fontFamily, pres.globalStyle.fontFamily);
  assert.deepEqual(rToggled.wordOverrides, {});
  // Underlying customStyle and slideOverrides remain intact inside the song!
  assert.equal(toggledToGlobal.slideOverrides[0]?.wordOverrides?.[0]?.fontFamily, 'Permanent Marker');
});

test('collectSlideFonts and collectPresentationFonts deduplicate all fonts in use via Set', () => {
  const pres = createInitialPresentation();
  const allFonts = collectPresentationFonts(pres);
  assert.ok(allFonts.includes('Montserrat'));
  assert.ok(allFonts.includes('Cinzel'));
  assert.ok(allFonts.includes('Permanent Marker'));
  assert.ok(allFonts.includes('Unbounded'));
  assert.equal(allFonts.length, new Set(allFonts).size);

  const slideFonts = collectSlideFonts(pres.globalStyle, {
    0: { fontFamily: 'Oswald' },
    1: { fontFamily: 'Oswald' },
    2: { fontFamily: 'Bebas Neue' },
  });
  assert.ok(slideFonts.includes('Oswald'));
  assert.ok(slideFonts.includes('Bebas Neue'));
  assert.equal(slideFonts.filter((f) => f === 'Oswald').length, 1);
});

test('computeDragOffsetPercent converts pixels to relative % and applies magnetic center snapping', () => {
  // Moving 100px right on a 1000px canvas = +10%
  const free = computeDragOffsetPercent(0, 0, 100, -50, 1000, 500, 1.4);
  assert.equal(free.offsetX, 10);
  assert.equal(free.offsetY, -10);
  assert.equal(free.snappedX, false);
  assert.equal(free.snappedY, false);

  // Near center within threshold (1.0%) snaps magnetically to 0
  const snapped = computeDragOffsetPercent(0, 0, 10, -5, 1000, 500, 1.4);
  assert.equal(snapped.offsetX, 0);
  assert.equal(snapped.offsetY, 0);
  assert.equal(snapped.snappedX, true);
  assert.equal(snapped.snappedY, true);

  // Clamped within [-45, +45]
  const clamped = computeDragOffsetPercent(40, -40, 500, -500, 1000, 500, 1.4);
  assert.equal(clamped.offsetX, 45);
  assert.equal(clamped.offsetY, -45);
});

test('JSON v2 export/import round-trips globalStyle, slideOverrides, wordOverrides, and migrates v1 legacy JSON', () => {
  const pres = createInitialPresentation();
  const json = exportPresentationToJson(pres);
  const parsed = parsePresentationJson(json);

  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.version, 2);
    assert.equal(parsed.data.globalStyle.fontFamily, 'Montserrat');
    assert.equal(parsed.data.songs[0].styleMode, 'global');
    assert.equal(parsed.data.songs[1].slideOverrides[2]?.styleOverride?.fontFamily, 'Cinzel');
    assert.equal(parsed.data.songs[2].slideOverrides[0]?.wordOverrides?.[0]?.rotationDeg, -3);
  }

  // Legacy v1 JSON (single song.style without styleMode/globalStyle) migrates gracefully
  const legacyRaw = JSON.stringify({
    version: 1,
    projectName: 'Culto Legado',
    songs: [{ id: 'old-1', title: 'Hino Antigo', lyrics: 'Verso 1', style: { fontFamily: 'Inter' } }],
  });
  const legacyParsed = parsePresentationJson(legacyRaw);
  assert.equal(legacyParsed.ok, true);
  if (legacyParsed.ok) {
    assert.equal(legacyParsed.data.globalStyle.fontFamily, 'Inter');
    assert.equal(legacyParsed.data.songs[0].styleMode, 'custom');
    assert.equal(legacyParsed.data.songs[0].customStyle?.fontFamily, 'Inter');
  }

  assert.equal(parsePresentationJson('{bad json').ok, false);
});

test('createSongFromTxt, buildGoogleFontUrl, and kineticParser work cleanly', () => {
  const song = createSongFromTxt('hino_da_vitoria.txt', 'Verso 1\r\n\r\nVerso 2', createDefaultStyle());
  assert.equal(song.title, 'hino da vitoria');
  assert.equal(song.styleMode, 'global');

  assert.equal(
    buildGoogleFontUrl('Permanent Marker'),
    'https://fonts.googleapis.com/css2?family=Permanent+Marker&display=swap',
  );
  assert.ok(buildGoogleFontUrl('Playfair Display').includes('ital,wght'));

  assert.equal(stripHighlightMarkers('*JESUS*\nas estações mudaram'), 'JESUS\nas estações mudaram');
  const lines = buildKineticLines('JESUS\nas estações mudaram,', 'hero-top');
  assert.equal(lines[0].isHeroLine, true);
  assert.equal(computeStaggerDelayMs(3, 'word', 100), 300);
  assert.equal(toggleHighlightSelection('Grandioso és Tu', 0, 9).nextText, '*Grandioso* és Tu');
  assert.equal(parseInlineHighlights('Tua *graça*').length, 2);
});

test('KINETIC_STYLE_PRESETS contains all 10 presets and respects includeThemeColors=false', () => {
  assert.equal(KINETIC_STYLE_PRESETS.length, 10);
  const ids = KINETIC_STYLE_PRESETS.map((p) => p.id);
  for (const expectedId of [
    'editorial-contrast',
    'acoustic-mist',
    'brutalist-poster',
    'stage-echo',
    'typewriter-chronicle',
    'neon-pulse',
  ]) {
    assert.ok(ids.includes(expectedId), `Missing preset ${expectedId}`);
  }

  const base = createDefaultStyle({
    textColor: '#12AB34',
    background: {
      type: 'solid',
      solidColor: '#223344',
      gradientStart: '#111111',
      gradientEnd: '#222222',
      gradientAngle: 90,
      imageUrl: null,
      animatedPreset: 'midnight-aurora',
      overlayOpacity: 35,
    },
  });

  // With includeThemeColors = false, ALL 10 presets must preserve background & textColor
  for (const preset of KINETIC_STYLE_PRESETS) {
    const applied = preset.apply(base, false);
    assert.equal(applied.textColor, '#12AB34', `${preset.id} mutated textColor when false`);
    assert.equal(applied.background.type, 'solid', `${preset.id} mutated background.type when false`);
    assert.equal(applied.background.solidColor, '#223344', `${preset.id} mutated solidColor when false`);
  }

  // Spot-check key visual specs with includeThemeColors = true
  const editorial = KINETIC_STYLE_PRESETS.find((p) => p.id === 'editorial-contrast')!.apply(base, true);
  assert.equal(editorial.fontFamily, 'Inter');
  assert.equal(editorial.fontWeight, 800);
  assert.equal(editorial.kinetic.accentFontFamily, 'Instrument Serif');
  assert.equal(editorial.kinetic.visualStyle, 'editorial-italic');
  assert.equal(editorial.enterEffect, 'slide-up-mask');
  assert.equal(editorial.exitEffect, 'cross-fade');
  assert.equal(editorial.background.solidColor, '#0A0A0A');

  const brutalist = KINETIC_STYLE_PRESETS.find((p) => p.id === 'brutalist-poster')!.apply(base, true);
  assert.equal(brutalist.fontFamily, 'Anton');
  assert.equal(brutalist.uppercase, true);
  assert.equal(brutalist.kinetic.visualStyle, 'poster-bars');
  assert.equal(brutalist.kinetic.barBgColor, '#D9FF00');
  assert.equal(brutalist.kinetic.lineHeight, 1.05);
  assert.equal(brutalist.enterEffect, 'wipe-block');
  assert.equal(brutalist.exitEffect, 'scale-y-out');

  const brutalistNoColors = KINETIC_STYLE_PRESETS.find((p) => p.id === 'brutalist-poster')!.apply(base, false);
  assert.equal(brutalistNoColors.kinetic.visualStyle, 'poster-bars');
  assert.equal(brutalistNoColors.kinetic.barBgColor, undefined);

  const neon = KINETIC_STYLE_PRESETS.find((p) => p.id === 'neon-pulse')!.apply(base, true);
  assert.equal(neon.fontFamily, 'Chakra Petch');
  assert.equal(neon.kinetic.visualStyle, 'neon-glow');
  assert.equal(neon.enterEffect, 'flicker-on');
  assert.equal(neon.exitEffect, 'crt-off');
  assert.equal(neon.background.animatedPreset, 'neon-vignette');
});

test('buildGoogleFontUrl builds valid CSS2 font URLs for all 6 new kinetic fonts', () => {
  assert.equal(
    buildGoogleFontUrl('Instrument Serif'),
    'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=swap',
  );
  assert.equal(
    buildGoogleFontUrl('Archivo Black'),
    'https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap',
  );
  assert.equal(
    buildGoogleFontUrl('Anton'),
    'https://fonts.googleapis.com/css2?family=Anton&display=swap',
  );
  assert.ok(buildGoogleFontUrl('Space Mono').includes('wght@0,400;0,700'));
  assert.ok(buildGoogleFontUrl('Cormorant Garamond').includes('0,300'));
  assert.ok(buildGoogleFontUrl('Inter').includes('0,800'));
  assert.ok(buildGoogleFontUrl('Chakra Petch').includes('Chakra+Petch'));
});

test('JSON v2 serialization round-trips new kinetic visual styles, transitions, and animated backgrounds', () => {
  const pres = createInitialPresentation();
  const base = createDefaultStyle();
  const brutalistStyle = KINETIC_STYLE_PRESETS.find((p) => p.id === 'brutalist-poster')!.apply(base, true);
  const echoStyle = KINETIC_STYLE_PRESETS.find((p) => p.id === 'stage-echo')!.apply(base, true);
  const mistStyle = KINETIC_STYLE_PRESETS.find((p) => p.id === 'acoustic-mist')!.apply(base, true);

  pres.globalStyle = mistStyle;
  pres.songs[1].styleMode = 'custom';
  pres.songs[1].customStyle = brutalistStyle;
  pres.songs[1].slideOverrides[0] = { styleOverride: echoStyle };

  const json = exportPresentationToJson(pres);
  const parsed = parsePresentationJson(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.globalStyle.fontFamily, 'Cormorant Garamond');
    assert.equal(parsed.data.globalStyle.fontWeight, 300);
    assert.equal(parsed.data.globalStyle.enterEffect, 'blur-tracking-in');
    assert.equal(parsed.data.globalStyle.exitEffect, 'float-up-fade');
    assert.equal(parsed.data.globalStyle.background.animatedPreset, 'acoustic-mist');

    const songCustom = parsed.data.songs[1].customStyle!;
    assert.equal(songCustom.kinetic.visualStyle, 'poster-bars');
    assert.equal(songCustom.kinetic.barBgColor, '#D9FF00');
    assert.equal(songCustom.kinetic.lineHeight, 1.05);
    assert.equal(songCustom.enterEffect, 'wipe-block');
    assert.equal(songCustom.exitEffect, 'scale-y-out');

    const slideOv = parsed.data.songs[1].slideOverrides[0]?.styleOverride!;
    assert.equal(slideOv.kinetic.visualStyle, 'stage-echo');
    assert.equal(slideOv.kinetic.echoStrokeColor, '#FF6B4A');
    assert.equal(slideOv.enterEffect, 'slam-in');
    assert.equal(slideOv.exitEffect, 'expand-fade');
    assert.equal(slideOv.background.animatedPreset, 'stage-ember');
  }
});

test('displayManager normalizes multi-monitor layouts, picks external projector screen, and builds window features', () => {
  const laptop: BrowserScreenDetailed = {
    left: 0,
    top: 0,
    width: 1920,
    height: 1080,
    availLeft: 0,
    availTop: 0,
    availWidth: 1920,
    availHeight: 1040,
    isPrimary: true,
    isInternal: true,
    label: 'Notebook',
  };
  const projectorLeft: BrowserScreenDetailed = {
    left: -1920,
    top: 0,
    width: 1920,
    height: 1080,
    availLeft: -1920,
    availTop: 0,
    availWidth: 1920,
    availHeight: 1080,
    isPrimary: false,
    isInternal: false,
    label: 'Epson HDMI',
  };

  const normalized = normalizeScreenList([laptop, projectorLeft], laptop);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].isCurrent, true);
  assert.equal(normalized[1].isCurrent, false);
  assert.equal(normalized[1].label, 'Tela 2 · Epson HDMI');

  // Auto-picks external non-current monitor as default projection target
  const picked = pickDefaultProjectionScreen(normalized);
  assert.equal(picked?.id, normalized[1].id);

  const features = computeWindowFeaturesForScreen(picked);
  assert.ok(features.includes('left=-1920'));
  assert.ok(features.includes('width=1920'));
  assert.ok(features.includes('height=1080'));
  assert.ok(features.includes('popup=yes'));

  // Monitor map handles negative x offsets cleanly (0%..100%)
  const boxes = computeMonitorMapLayout(normalized);
  assert.equal(boxes.length, 2);
  assert.equal(boxes[1].xPct, 0);
  assert.equal(boxes[0].xPct, 50);
  assert.equal(boxes[0].wPct, 50);
  assert.equal(boxes[1].wPct, 50);

  assert.equal(formatElapsedTimer(0), '00:00:00');
  assert.equal(formatElapsedTimer(3665), '01:01:05');
});

test('resolveNextSlidePreview resolves next slide within song and seamlessly transitions to next song', () => {
  const pres = createInitialPresentation();
  const [song1, song2] = pres.songs;
  const song1Slides = parseLyricsToSlides(song1.lyrics, song1.splitMode);

  // Next slide inside song 1
  const nextInSong = resolveNextSlidePreview(pres.songs, pres.globalStyle, song1.id, 0, true);
  assert.ok(nextInSong);
  assert.equal(nextInSong.songId, song1.id);
  assert.equal(nextInSong.slideIndex, 1);
  assert.equal(nextInSong.isNextSong, false);

  // Last slide of song 1 previews Slide 1 of song 2 with song 2's custom style
  const nextAcrossSong = resolveNextSlidePreview(
    pres.songs,
    pres.globalStyle,
    song1.id,
    song1Slides.length - 1,
    true,
  );
  assert.ok(nextAcrossSong);
  assert.equal(nextAcrossSong.songId, song2.id);
  assert.equal(nextAcrossSong.slideIndex, 0);
  assert.equal(nextAcrossSong.isNextSong, true);
  assert.equal(nextAcrossSong.style.fontFamily, 'Playfair Display');

  // With autoAdvanceNextSong=false at end of song 1, returns null
  const noNext = resolveNextSlidePreview(
    pres.songs,
    pres.globalStyle,
    song1.id,
    song1Slides.length - 1,
    false,
  );
  assert.equal(noNext, null);
});

test('lyricsSearch detects chord lines accurately without false positives on Portuguese lyrics', () => {
  assert.equal(isChordOnlyLine('G        D/F#      Em7      C9'), true);
  assert.equal(isChordOnlyLine('Bb7M  Eb  Fm7(b5)  G7(b9)'), true);
  assert.equal(isChordOnlyLine('| C  G/B | Am7  F | x2'), true);
  assert.equal(isChordOnlyLine('Intro: G  D  Em  C'), true);
  assert.equal(isChordOnlyLine('E|---3-2-0-------'), true);

  // Portuguese lyric lines must NOT be flagged as chord lines
  assert.equal(isChordOnlyLine('A paz que eu sinto'), false);
  assert.equal(isChordOnlyLine('E o Teu amor me alcançou'), false);
  assert.equal(isChordOnlyLine('É'), false);
  assert.equal(isChordOnlyLine('A'), false);
  assert.equal(isChordOnlyLine('E'), false);
  assert.equal(isChordOnlyLine('Amém'), false);

  assert.equal(isSectionOrMetadataLine('[Refrão]'), true);
  assert.equal(isSectionOrMetadataLine('Tom: G'), true);
  assert.equal(isSectionOrMetadataLine('Capotraste: 2ª casa'), true);
  assert.equal(isSectionOrMetadataLine('Porque Ele vive, posso crer no amanhã'), false);
});

test('cleanLyricsText removes Cifra Club chords/tags and optionally splits into 2-line slides', () => {
  const raw = [
    'Tom: G',
    '[Intro] G  D  Em  C',
    'Intro: G  D  Em  C',
    '',
    '[Refrão]',
    'G        D/F#      Em7',
    'Porque Ele vive, posso crer no amanhã',
    'C9              D',
    'Porque Ele vive, temor não há',
    'G              D',
    'Mas eu bem sei, eu sei, que a minha vida',
    'Em7         C           G',
    'Está nas mãos do meu Jesus, que vivo está',
  ].join('\n');

  const cleaned = cleanLyricsText(raw, {
    removeChords: true,
    removeSectionTags: true,
    maxLinesPerSlide: 0,
  });

  assert.equal(
    cleaned,
    [
      'Porque Ele vive, posso crer no amanhã',
      'Porque Ele vive, temor não há',
      'Mas eu bem sei, eu sei, que a minha vida',
      'Está nas mãos do meu Jesus, que vivo está',
    ].join('\n'),
  );

  const chunked = cleanLyricsText(raw, {
    removeChords: true,
    removeSectionTags: true,
    maxLinesPerSlide: 2,
  });
  const slides = parseLyricsToSlides(chunked, 'double-newline');
  assert.equal(slides.length, 2);
  assert.equal(slides[0], 'Porque Ele vive, posso crer no amanhã\nPorque Ele vive, temor não há');

  const sites = buildExternalLyricsSites('Porque Ele Vive');
  assert.equal(sites.length, 4);
  assert.ok(sites.every((s) => s.url.startsWith('https://')));
  assert.ok(sites.find((s) => s.id === 'letras')?.url.includes('Porque%20Ele%20Vive'));
  assert.ok(sites.find((s) => s.id === 'cifraclub')?.url.includes('Porque%20Ele%20Vive'));
  assert.equal(formatDurationMmSs(245), '4:05');
});

test('Christian/Gospel filter accurately identifies worship artists, hymns, and gospel lyrics', () => {
  // Christian artists & hymns should pass with high relevance
  assert.equal(
    isLikelyChristianSong({
      title: 'Lugar Secreto',
      artist: 'Gabriela Rocha',
      lyrics: null,
    }),
    true,
  );
  assert.equal(
    isLikelyChristianSong({
      title: 'Oceans (Where Feet May Fail)',
      artist: 'Hillsong UNITED',
      lyrics: null,
    }),
    true,
  );
  assert.equal(
    isLikelyChristianSong({
      title: 'Porque Ele Vive',
      artist: 'Harpa Cristã',
      lyrics: null,
    }),
    true,
  );
  assert.equal(
    isLikelyChristianSong({
      title: 'Canção Qualquer',
      artist: 'Artista Desconhecido',
      lyrics: 'Santo, Santo é o Senhor Jesus, aleluia ao Cordeiro de Deus',
    }),
    true,
  );

  // Secular tracks with no Christian artist/lyrics indicators should score 0
  assert.equal(
    scoreChristianRelevance({
      title: 'Evidências',
      artist: 'Chitãozinho & Xororó',
      lyrics: 'Quando digo que deixei de te amar é porque eu te amo',
    }),
    0,
  );
  assert.equal(
    isLikelyChristianSong({
      title: 'Shape of You',
      artist: 'Ed Sheeran',
      lyrics: 'The club is not the best place to find a lover',
    }),
    false,
  );

  // Gospel-aware external search links append "gospel" only when needed
  assert.equal(queryContainsChristianTerm('Gabriela Rocha'), true);
  assert.equal(queryContainsChristianTerm('Oceanos'), false);
  const gospelLinks = buildExternalLyricsSites('Oceanos', true);
  assert.ok(gospelLinks.find((s) => s.id === 'cifraclub')?.url.includes('gospel'));
  assert.ok(gospelLinks.find((s) => s.id === 'google')?.url.includes('gospel'));

  const allLinks = buildExternalLyricsSites('Oceanos', false);
  assert.ok(!allLinks.find((s) => s.id === 'cifraclub')?.url.includes('gospel'));
});

test('computeTotalExitDurationMs calculates exact exit duration across granularities and effects', () => {
  const baseKinetic = { granularity: 'word' as const, staggerMs: 80, layoutMode: 'standard' as const };

  // Empty text or 'none' exit completes immediately
  assert.equal(computeTotalExitDurationMs('', 400, baseKinetic, 'fade'), 0);
  assert.equal(computeTotalExitDurationMs('Olá mundo', 400, baseKinetic, 'none'), 0);

  // Block granularity and whole-block exits ignore stagger
  assert.equal(
    computeTotalExitDurationMs('Um dois três\nQuatro cinco', 400, { ...baseKinetic, granularity: 'block' }, 'fade'),
    400,
  );
  assert.equal(
    computeTotalExitDurationMs('Um dois três\nQuatro cinco', 420, baseKinetic, 'scroll-up-cut'),
    420,
  );
  assert.equal(
    computeTotalExitDurationMs('Um dois três\nQuatro cinco', 450, baseKinetic, 'crt-off'),
    450,
  );

  // Line stagger caps per-line step at 60ms on exit (3 lines -> maxLineIndex 2 -> 2 * 60 = 120ms)
  assert.equal(
    computeTotalExitDurationMs('L1\nL2\nL3', 300, { ...baseKinetic, granularity: 'line', staggerMs: 120 }, 'fade'),
    420,
  );

  // Word stagger caps per-word step at 35ms on exit (4 words -> maxWordIndex 3 -> 3 * 35 = 105ms)
  assert.equal(
    computeTotalExitDurationMs('Um dois três quatro', 300, { ...baseKinetic, granularity: 'word', staggerMs: 100 }, 'expand-fade'),
    405,
  );

  // Char stagger uses 18ms per non-space char when no word overrides exist ("abc de" -> indices 0,1,2,3,4 -> max 4 -> 4 * 18 = 72ms)
  assert.equal(
    computeTotalExitDurationMs('abc de', 300, { ...baseKinetic, granularity: 'char', staggerMs: 80 }, 'fade', false),
    372,
  );

  // Char falls back to word rendering when word overrides exist (2 words -> maxWordIndex 1 -> 1 * 35 = 35ms)
  assert.equal(
    computeTotalExitDurationMs('abc de', 300, { ...baseKinetic, granularity: 'char', staggerMs: 80 }, 'fade', true),
    335,
  );
});

test('waitForExitBeforeEnter defaults to true and round-trips false through JSON export/import', () => {
  const pres = createInitialPresentation();
  assert.equal(pres.globalStyle.waitForExitBeforeEnter, undefined);

  // Omitted value sanitizes to true by default
  const defaultParsed = parsePresentationJson(exportPresentationToJson(pres));
  assert.equal(defaultParsed.ok, true);
  if (defaultParsed.ok) {
    assert.equal(defaultParsed.data.globalStyle.waitForExitBeforeEnter, true);
  }

  // Explicit false persists through JSON round-trip
  pres.globalStyle = { ...pres.globalStyle, waitForExitBeforeEnter: false };
  const falseParsed = parsePresentationJson(exportPresentationToJson(pres));
  assert.equal(falseParsed.ok, true);
  if (falseParsed.ok) {
    assert.equal(falseParsed.data.globalStyle.waitForExitBeforeEnter, false);
  }
});

test('Bible parser handles Portuguese references, ranges, accents, and full 66-book canon', () => {
  assert.equal(BIBLE_BOOKS.length, 66);
  assert.equal(BIBLE_TRANSLATIONS[0].code, 'ARA');

  const jo = parseBibleReference('Jo 3:16');
  assert.ok(jo);
  assert.equal(jo.book.name, 'João');
  assert.equal(jo.chapter, 3);
  assert.equal(jo.startVerse, 16);
  assert.equal(jo.endVerse, 16);

  const range = parseBibleReference('Sl 23:1-4');
  assert.ok(range);
  assert.equal(range.book.name, 'Salmos');
  assert.equal(range.chapter, 23);
  assert.equal(range.startVerse, 1);
  assert.equal(range.endVerse, 4);

  const numberedBook = parseBibleReference('1Co 13 4-7');
  assert.ok(numberedBook);
  assert.equal(numberedBook.book.name, '1 Coríntios');
  assert.equal(numberedBook.chapter, 13);
  assert.equal(numberedBook.startVerse, 4);
  assert.equal(numberedBook.endVerse, 7);

  const jobAccent = parseBibleReference('Jó 42:2');
  assert.ok(jobAccent);
  assert.equal(jobAccent.book.name, 'Jó');

  // Plain text keyword query should return null so full-text search triggers
  assert.equal(parseBibleReference('amou o mundo'), null);

  assert.equal(
    stripBibleHtml("Porque Deus amou<sup>ⓩ</sup> <mark>o mundo</mark><br/>e deu <S>123</S>Seu Filho."),
    'Porque Deus amou o mundo e deu Seu Filho.',
  );

  assert.equal(formatBibleReference('João', 3, 16, 16, 'ARA'), 'João 3:16 · ARA');
  assert.equal(formatBibleReference('Salmos', 23, 1, 6, 'NTLH'), 'Salmos 23:1-6 · NTLH');
});

test('Bible payload, Send to Setlist conversion, and BibleSettings JSON round-trip work cleanly', () => {
  const settings = createDefaultBibleSettings({
    translation: 'NAA',
    layout: 'lower-third',
    theme: 'warm-gold',
    obsBackground: 'chroma-green',
    fontFamily: 'Inter',
    fontScale: 1.1,
  });

  const joao = BIBLE_BOOKS.find((b) => b.id === 43)!;
  const verses = [
    { verse: 16, text: 'Porque Deus amou o mundo de tal maneira.' },
    { verse: 17, text: 'Porquanto Deus enviou o seu Filho ao mundo.' },
  ];

  const payload = buildBibleProjectionPayload({
    book: joao,
    chapter: 3,
    verses,
    settings,
  });
  assert.equal(payload.reference, 'João 3:16-17 · NAA');
  assert.equal(payload.layout, 'lower-third');
  assert.equal(payload.obsBackground, 'chroma-green');

  const setlistSong = buildBibleSongForSetlist({
    book: joao,
    chapter: 3,
    verses,
    settings,
    globalStyle: createDefaultStyle(),
  });
  assert.equal(setlistSong.title, 'Bíblia · João 3:16-17 · NAA');
  assert.equal(setlistSong.styleMode, 'custom');
  const slides = parseLyricsToSlides(setlistSong.lyrics, setlistSong.splitMode);
  assert.equal(slides.length, 2);
  assert.ok(slides[0].includes('*João 3:16 · NAA*'));

  // BibleSettings persists through JSON export/import
  const pres = createInitialPresentation();
  pres.bibleSettings = settings;
  const parsed = parsePresentationJson(exportPresentationToJson(pres));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.data.bibleSettings?.translation, 'NAA');
    assert.equal(parsed.data.bibleSettings?.layout, 'lower-third');
    assert.equal(parsed.data.bibleSettings?.obsBackground, 'chroma-green');
    assert.equal(parsed.data.bibleSettings?.theme, 'warm-gold');
  }
});

test('bibleQuickSearch book autocomplete narrows by testament and auto-selects on unique match', () => {
  // Testament scoping
  assert.equal(filterBooksForQuickSearch('', 'AT').length, 39);
  assert.equal(filterBooksForQuickSearch('', 'NT').length, 27);
  assert.equal(filterBooksForQuickSearch('', null).length, 66);

  // Ambiguous prefixes should NOT auto-select prematurely
  assert.equal(findUniqueBookMatch('g'), null);
  assert.equal(findUniqueBookMatch('jo'), null);
  assert.equal(findUniqueBookMatch('ma'), null);
  assert.equal(findUniqueBookMatch('1c'), null);

  // Unique 2+ char prefixes auto-select immediately
  assert.equal(findUniqueBookMatch('ge')?.name, 'Gênesis');
  assert.equal(findUniqueBookMatch('joa')?.name, 'João');
  assert.equal(findUniqueBookMatch('sal')?.name, 'Salmos');
  assert.equal(findUniqueBookMatch('rm')?.name, 'Romanos');
  assert.equal(findUniqueBookMatch('ap')?.name, 'Apocalipse');
  assert.equal(findUniqueBookMatch('1co')?.name, '1 Coríntios');
  assert.equal(findUniqueBookMatch('ii co')?.name, '2 Coríntios');
  assert.equal(findUniqueBookMatch('mat')?.name, 'Mateus');
  assert.equal(findUniqueBookMatch('mar')?.name, 'Marcos');
  assert.equal(findUniqueBookMatch('jó')?.name, 'Jó');

  // Filtering within Novo Testamento makes "fi" still ambiguous (Filipenses, Filemom), "fili" unique
  assert.equal(findUniqueBookMatch('fi', 'NT'), null);
  assert.equal(findUniqueBookMatch('fili', 'NT')?.name, 'Filipenses');
  assert.equal(findUniqueBookMatch('file', 'NT')?.name, 'Filemom');
});

test('bibleQuickSearch numeric autocomplete resolves unique chapters and verses immediately', () => {
  // João has 21 chapters:
  // "3" -> only 3 (no 30..39) -> uniqueMatch = 3!
  const jo3 = resolveNumericAutocomplete('3', 21);
  assert.equal(jo3.uniqueMatch, 3);
  assert.deepEqual(jo3.matches, [3]);

  // "1" -> [1, 10..19] -> waits for more digits or Enter (exactMatch = 1)
  const jo1 = resolveNumericAutocomplete('1', 21);
  assert.equal(jo1.uniqueMatch, null);
  assert.equal(jo1.exactMatch, 1);
  assert.equal(jo1.matches.length, 11);

  // "15" -> only 15 -> uniqueMatch = 15!
  const jo15 = resolveNumericAutocomplete('15', 21);
  assert.equal(jo15.uniqueMatch, 15);

  // Salmos has 150 chapters: "23" -> only 23; "119" -> only 119; "999" -> no matches
  assert.equal(resolveNumericAutocomplete('23', 150).uniqueMatch, 23);
  assert.equal(resolveNumericAutocomplete('119', 150).uniqueMatch, 119);
  assert.equal(resolveNumericAutocomplete('999', 150).matches.length, 0);

  // Verses in João 3 (36 verses): "16" -> uniqueMatch = 16; "3" -> [3, 30..36] (ambiguous)
  assert.equal(resolveNumericAutocomplete('16', 36).uniqueMatch, 16);
  assert.equal(resolveNumericAutocomplete('3', 36).uniqueMatch, null);
  assert.equal(resolveNumericAutocomplete('3', 36).exactMatch, 3);
  assert.equal(resolveNumericAutocomplete('4', 36).uniqueMatch, 4);
});


