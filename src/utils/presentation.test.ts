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

