import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ListMusic, LayoutGrid, Sliders, X } from 'lucide-react';
import type {
  LiveProjectionState,
  Presentation,
  SavedCustomPreset,
  SlideOverride,
  SlideStyle,
  Song,
  SongStyleMode,
  SplitMode,
  WordOverride,
} from '../types/presentation';
import { createInitialPresentation } from '../utils/defaultData';
import { loadGoogleFonts } from '../utils/googleFonts';
import {
  createProjectionChannel,
  loadPresentationFromStorage,
  savePresentationToStorage,
} from '../utils/projectionSync';
import {
  createSongFromTxt,
  exportPresentationToJson,
  parsePresentationJson,
  sanitizeFilename,
} from '../utils/serialization';
import { navigateSlide, parseLyricsToSlides, reorderSongs } from '../utils/slideParser';
import {
  cloneSlideOverrides,
  cloneStyle,
  collectPresentationFonts,
  collectSlideFonts,
  hasNonEmptyWordOverride,
  resolveEffectiveSlide,
} from '../utils/styleResolver';
import {
  computeWindowFeaturesForScreen,
  getFallbackSingleScreen,
  isBrowserExtendedScreen,
  isWindowManagementSupported,
  normalizeScreenList,
  pickDefaultProjectionScreen,
  requestPcScreenDetails,
  type BrowserScreenDetails,
  type DisplayScreenInfo,
  type ScreenDetectionStatus,
} from '../utils/displayManager';
import { CenterWorkspace, type CenterTab } from './CenterWorkspace';
import { PresenterModeView } from './PresenterModeView';
import { ProjectionStage } from './ProjectionStage';
import { SetlistSidebar } from './SetlistSidebar';
import { SongSearchModal } from './SongSearchModal';
import { StyleInspectorPanel, type StyleEditScope } from './StyleInspectorPanel';
import { TopToolbar } from './TopToolbar';

interface ToastMessage {
  id: number;
  kind: 'info' | 'error';
  text: string;
}

type MobilePane = 'setlist' | 'center' | 'inspector';

function loadInitialPresentation(): Presentation {
  const saved = loadPresentationFromStorage();
  if (saved) {
    const parsed = parsePresentationJson(saved);
    if (parsed.ok) {
      return parsed.data;
    }
  }
  return createInitialPresentation();
}

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function cleanSlideOverride(override: SlideOverride): SlideOverride | undefined {
  const cleanedWords: Record<number, WordOverride> = {};
  if (override.wordOverrides) {
    for (const [k, w] of Object.entries(override.wordOverrides)) {
      const idx = Number(k);
      if (!Number.isNaN(idx) && hasNonEmptyWordOverride(w)) {
        cleanedWords[idx] = w;
      }
    }
  }
  const hasWords = Object.keys(cleanedWords).length > 0;
  if (!override.styleOverride && !hasWords) {
    return undefined;
  }
  return {
    styleOverride: override.styleOverride,
    wordOverrides: hasWords ? cleanedWords : undefined,
  };
}

export function OperatorConsole() {
  const [presentation, setPresentation] = useState<Presentation>(() => loadInitialPresentation());

  // Selected song in the editor/grid/studio vs live song currently on the projector
  const [selectedSongId, setSelectedSongId] = useState<string | null>(
    () => presentation.songs[0]?.id ?? null,
  );
  const [liveSongId, setLiveSongId] = useState<string | null>(
    () => presentation.songs[0]?.id ?? null,
  );
  const [liveSlideIndex, setLiveSlideIndex] = useState<number>(0);

  // Slide focus & per-word studio selection state
  const [focusedSlideIndex, setFocusedSlideIndex] = useState<number>(0);
  const [selectedWordIndices, setSelectedWordIndices] = useState<number[]>([]);
  const [editScope, setEditScope] = useState<StyleEditScope>('song');

  const [isBlackout, setIsBlackout] = useState<boolean>(false);
  const [isCleared, setIsCleared] = useState<boolean>(false);
  const [isFullscreenMode, setIsFullscreenMode] = useState<boolean>(false);
  const [isPresenterMode, setIsPresenterMode] = useState<boolean>(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState<boolean>(false);
  const [centerTab, setCenterTab] = useState<CenterTab>('grid');
  const [mobilePane, setMobilePane] = useState<MobilePane>('center');
  const [transitionRevision, setTransitionRevision] = useState<number>(0);
  const [secondScreenConnected, setSecondScreenConnected] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Multi-screen PC display detection state
  const [screens, setScreens] = useState<DisplayScreenInfo[]>(() => [getFallbackSingleScreen()]);
  const [targetScreenId, setTargetScreenId] = useState<string | null>(
    () => getFallbackSingleScreen().id,
  );
  const [detectionStatus, setDetectionStatus] = useState<ScreenDetectionStatus>(() =>
    isWindowManagementSupported() ? 'idle' : 'unsupported',
  );
  const [isExtendedHint, setIsExtendedHint] = useState<boolean>(() => isBrowserExtendedScreen());
  const windowManagementSupported = useMemo(() => isWindowManagementSupported(), []);

  const rawScreenDetailsRef = useRef<BrowserScreenDetails | null>(null);
  const projectionWindowRef = useRef<Window | null>(null);
  const channelRef = useRef<ReturnType<typeof createProjectionChannel> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), kind, text });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // Dynamically preload every Google Font referenced across Global, Custom, Slide, and Word overrides
  const allPresentationFontsKey = useMemo(
    () => collectPresentationFonts(presentation).join('|'),
    [presentation],
  );
  useEffect(() => {
    if (allPresentationFontsKey) {
      loadGoogleFonts(allPresentationFontsKey.split('|'));
    }
  }, [allPresentationFontsKey]);

  // Auto-save presentation state to localStorage
  useEffect(() => {
    const result = savePresentationToStorage(presentation);
    if (!result.ok && result.error) {
      showToast(result.error, 'error');
    }
  }, [presentation, showToast]);

  // Resolve selected song & live song
  const selectedSong: Song | null = useMemo(
    () => presentation.songs.find((s) => s.id === selectedSongId) ?? presentation.songs[0] ?? null,
    [presentation.songs, selectedSongId],
  );

  const selectedSlides = useMemo(
    () => (selectedSong ? parseLyricsToSlides(selectedSong.lyrics, selectedSong.splitMode) : []),
    [selectedSong],
  );

  const safeFocusedSlideIndex =
    selectedSlides.length === 0
      ? 0
      : Math.max(0, Math.min(focusedSlideIndex, selectedSlides.length - 1));

  const liveSong: Song | null = useMemo(
    () => presentation.songs.find((s) => s.id === liveSongId) ?? presentation.songs[0] ?? null,
    [presentation.songs, liveSongId],
  );

  const liveSlides = useMemo(
    () => (liveSong ? parseLyricsToSlides(liveSong.lyrics, liveSong.splitMode) : []),
    [liveSong],
  );

  const safeLiveSlideIndex =
    liveSlides.length === 0 ? 0 : Math.min(liveSlideIndex, liveSlides.length - 1);

  const liveState: LiveProjectionState = useMemo(() => {
    if (!liveSong) {
      const style = presentation.globalStyle;
      return {
        songId: null,
        songTitle: '',
        styleMode: 'global',
        slideIndex: 0,
        totalSlides: 0,
        slideText: '',
        style,
        wordOverrides: {},
        usedFonts: collectSlideFonts(style, {}),
        isBlackout,
        isCleared,
        revision: transitionRevision,
      };
    }

    const resolved = resolveEffectiveSlide(liveSong, presentation.globalStyle, safeLiveSlideIndex);
    return {
      songId: liveSong.id,
      songTitle: liveSong.title,
      styleMode: liveSong.styleMode,
      slideIndex: safeLiveSlideIndex,
      totalSlides: liveSlides.length,
      slideText: liveSlides[safeLiveSlideIndex] ?? '',
      style: resolved.style,
      wordOverrides: resolved.wordOverrides,
      usedFonts: collectSlideFonts(resolved.style, resolved.wordOverrides),
      isBlackout,
      isCleared,
      revision: transitionRevision,
    };
  }, [
    liveSong,
    presentation.globalStyle,
    safeLiveSlideIndex,
    liveSlides,
    isBlackout,
    isCleared,
    transitionRevision,
  ]);

  const liveStateRef = useRef<LiveProjectionState>(liveState);
  liveStateRef.current = liveState;

  // Navigation handler (Next / Prev slide across song & optional next song)
  const stepSlide = useCallback(
    (direction: 'next' | 'prev') => {
      const target = navigateSlide(
        presentation.songs,
        liveSong?.id ?? null,
        safeLiveSlideIndex,
        direction,
        presentation.autoAdvanceNextSong,
      );
      if (!target) return;
      setLiveSongId(target.songId);
      setSelectedSongId(target.songId);
      setLiveSlideIndex(target.slideIndex);
      setFocusedSlideIndex(target.slideIndex);
      setSelectedWordIndices([]);
    },
    [presentation.songs, presentation.autoAdvanceNextSong, liveSong?.id, safeLiveSlideIndex],
  );

  const stepSlideRef = useRef(stepSlide);
  stepSlideRef.current = stepSlide;

  // Initialize BroadcastChannel for real-time second-screen sync
  useEffect(() => {
    const channel = createProjectionChannel((message) => {
      if (message.type === 'REQUEST_STATE') {
        setSecondScreenConnected(true);
        channel.post({ type: 'SYNC_STATE', payload: liveStateRef.current });
      } else if (message.type === 'PONG_RECEIVER') {
        setSecondScreenConnected(true);
      } else if (message.type === 'RECEIVER_CLOSED') {
        setSecondScreenConnected(false);
        projectionWindowRef.current = null;
      } else if (message.type === 'REMOTE_COMMAND') {
        if (message.command === 'NEXT') {
          stepSlideRef.current('next');
        } else if (message.command === 'PREV') {
          stepSlideRef.current('prev');
        } else if (message.command === 'TOGGLE_BLACKOUT') {
          setIsBlackout((v) => !v);
        } else if (message.command === 'TOGGLE_CLEAR') {
          setIsCleared((v) => !v);
        }
      }
    });

    channelRef.current = channel;
    channel.post({ type: 'PING_RECEIVER' });

    // Poll closed state of opened popup window so status indicator stays accurate
    const poll = setInterval(() => {
      if (projectionWindowRef.current && projectionWindowRef.current.closed) {
        projectionWindowRef.current = null;
        setSecondScreenConnected(false);
      }
    }, 1200);

    return () => {
      clearInterval(poll);
      channel.close();
      channelRef.current = null;
    };
  }, []);

  // Refresh extended screen hint on window resize / display hotplug
  useEffect(() => {
    const updateExtended = () => setIsExtendedHint(isBrowserExtendedScreen());
    window.addEventListener('resize', updateExtended);
    return () => window.removeEventListener('resize', updateExtended);
  }, []);

  // Cleanup ScreenDetails hotplug listener on unmount
  const applyDetectedScreenDetails = useCallback((details: BrowserScreenDetails) => {
    const normalized = normalizeScreenList(details.screens, details.currentScreen);
    const list = normalized.length > 0 ? normalized : [getFallbackSingleScreen()];
    setScreens(list);
    setIsExtendedHint(list.length > 1 || isBrowserExtendedScreen());
    setTargetScreenId((prevId) => {
      if (prevId && list.some((s) => s.id === prevId)) return prevId;
      return pickDefaultProjectionScreen(list)?.id ?? list[0]?.id ?? null;
    });
    return list;
  }, []);

  useEffect(() => {
    return () => {
      rawScreenDetailsRef.current = null;
    };
  }, []);

  const targetScreen: DisplayScreenInfo | null = useMemo(
    () => screens.find((s) => s.id === targetScreenId) ?? pickDefaultProjectionScreen(screens),
    [screens, targetScreenId],
  );

  const handleDetectScreens = useCallback(
    async (silent = false): Promise<DisplayScreenInfo[]> => {
      const result = await requestPcScreenDetails();
      setDetectionStatus(result.status);

      if (result.status === 'granted' && result.rawDetails) {
        const prevDetails = rawScreenDetailsRef.current;
        if (prevDetails !== result.rawDetails) {
          const handleChange = () => {
            if (rawScreenDetailsRef.current) {
              applyDetectedScreenDetails(rawScreenDetailsRef.current);
            }
          };
          result.rawDetails.addEventListener('screenschange', handleChange);
          result.rawDetails.addEventListener('currentscreenchange', handleChange);
          rawScreenDetailsRef.current = result.rawDetails;
        }
        const list = applyDetectedScreenDetails(result.rawDetails);
        if (!silent) {
          showToast(
            list.length > 1
              ? `${list.length} telas do PC detectadas! Telão configurado para ${pickDefaultProjectionScreen(list)?.label ?? 'Tela 2'}.`
              : '1 tela detectada no PC. Conecte um datashow em modo Estender (Win + P) para projeção dedicada.',
          );
        }
        return list;
      }

      setScreens(result.screens);
      setTargetScreenId(result.screens[0]?.id ?? null);
      if (!silent) {
        if (result.status === 'denied') {
          showToast(
            'Permissão de múltiplas telas negada. Você ainda pode abrir o telão e arrastá-lo para o outro monitor.',
            'error',
          );
        } else {
          showToast(
            'Detecção automática requer Chrome ou Edge no desktop. Use "Abrir Telão" e arraste para o segundo monitor.',
          );
        }
      }
      return result.screens;
    },
    [applyDetectedScreenDetails, showToast],
  );

  // Broadcast updated live state whenever anything projected changes
  useEffect(() => {
    channelRef.current?.post({ type: 'SYNC_STATE', payload: liveState });
  }, [liveState]);

  // Keep fullscreen state synced if user exits native browser fullscreen via Esc
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreenMode(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const enterLocalFullscreen = useCallback(() => {
    setIsFullscreenMode(true);
    document.documentElement.requestFullscreen?.().catch(() => {
      // Fallback full-viewport overlay remains active even if native Fullscreen API is blocked
    });
  }, []);

  const exitLocalFullscreen = useCallback(() => {
    setIsFullscreenMode(false);
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Open or reposition Second Screen Projection Window onto a chosen PC monitor
  const openProjectionOnScreen = useCallback(
    (chosenScreen: DisplayScreenInfo | null, silent = false): boolean => {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', 'projection');
      const screenToUse = chosenScreen ?? targetScreen;

      if (projectionWindowRef.current && !projectionWindowRef.current.closed) {
        if (screenToUse) {
          try {
            projectionWindowRef.current.moveTo(screenToUse.availLeft, screenToUse.availTop);
            projectionWindowRef.current.resizeTo(
              Math.max(640, screenToUse.availWidth),
              Math.max(400, screenToUse.availHeight),
            );
          } catch {
            // Browser may restrict cross-screen moveTo without permission
          }
        }
        projectionWindowRef.current.focus();
        channelRef.current?.post({ type: 'SYNC_STATE', payload: liveStateRef.current });
        if (!silent) {
          showToast(
            screenToUse
              ? `Tela de projeção sincronizada em ${screenToUse.label}.`
              : 'Janela de projeção já está aberta e sincronizada.',
          );
        }
        return true;
      }

      const features = computeWindowFeaturesForScreen(screenToUse);
      const opened = window.open(url.toString(), 'LuminaStageProjection', features);

      if (opened) {
        projectionWindowRef.current = opened;
        setSecondScreenConnected(true);
        setTimeout(() => {
          channelRef.current?.post({ type: 'SYNC_STATE', payload: liveStateRef.current });
        }, 450);
        if (!silent) {
          showToast(
            screenToUse && !screenToUse.isCurrent
              ? `Projeção enviada para ${screenToUse.label} (${screenToUse.resolution}). Pressione F ou dê duplo clique no telão para tela cheia.`
              : 'Tela de projeção aberta. Arraste para o datashow e pressione F ou dê duplo clique para tela cheia.',
          );
        }
        return true;
      }

      showToast(
        'Pop-up bloqueado pelo navegador. Permita pop-ups para enviar ao telão ou use Tela Cheia Aqui.',
        'error',
      );
      return false;
    },
    [targetScreen, showToast],
  );

  const handleOpenSecondScreen = useCallback(() => {
    openProjectionOnScreen(targetScreen);
  }, [openProjectionOnScreen, targetScreen]);

  const handleCloseSecondScreen = useCallback(() => {
    channelRef.current?.post({ type: 'CLOSE_PROJECTION' });
    if (projectionWindowRef.current && !projectionWindowRef.current.closed) {
      projectionWindowRef.current.close();
    }
    projectionWindowRef.current = null;
    setSecondScreenConnected(false);
    showToast('Tela de projeção encerrada.');
  }, [showToast]);

  const handleIdentifyProjection = useCallback(() => {
    if (!secondScreenConnected) {
      showToast('Abra a tela de projeção primeiro para identificar o monitor.');
      return;
    }
    channelRef.current?.post({
      type: 'IDENTIFY_SCREEN',
      label: targetScreen?.label ?? 'Tela de Projeção',
      resolution: targetScreen?.resolution ?? '16:9',
    });
    showToast('Identificação exibida temporariamente no telão.');
  }, [secondScreenConnected, targetScreen, showToast]);

  const handleSelectTargetScreen = useCallback(
    (screenId: string) => {
      setTargetScreenId(screenId);
      const chosen = screens.find((s) => s.id === screenId) ?? null;
      if (chosen && secondScreenConnected) {
        openProjectionOnScreen(chosen);
      }
    },
    [screens, secondScreenConnected, openProjectionOnScreen],
  );

  const handleSwapScreens = useCallback(() => {
    if (screens.length < 2) return;
    const currentIdx = screens.findIndex((s) => s.id === targetScreen?.id);
    const nextScreen = screens[(currentIdx + 1) % screens.length];
    if (!nextScreen) return;
    setTargetScreenId(nextScreen.id);
    if (secondScreenConnected) {
      openProjectionOnScreen(nextScreen, true);
    }
    showToast(`Telão alternado para ${nextScreen.label} (${nextScreen.resolution}).`);
  }, [screens, targetScreen?.id, secondScreenConnected, openProjectionOnScreen, showToast]);

  // PowerPoint-style Presenter Mode Launch (F5)
  const handleStartPresenterMode = useCallback(async () => {
    let availableScreens = screens;
    let chosenTarget = targetScreen;

    // If extended displays exist and we haven't queried Window Management API yet, request cleanly
    if (
      windowManagementSupported &&
      detectionStatus === 'idle' &&
      isBrowserExtendedScreen()
    ) {
      availableScreens = await handleDetectScreens(true);
      chosenTarget = pickDefaultProjectionScreen(availableScreens);
    }

    setIsFullscreenMode(false);
    setIsPresenterMode(true);

    // Sync existing connected projection screen, or auto-open on external monitor if 2+ PC screens exist
    if (secondScreenConnected) {
      if (projectionWindowRef.current && !projectionWindowRef.current.closed) {
        openProjectionOnScreen(chosenTarget, true);
      } else {
        channelRef.current?.post({ type: 'SYNC_STATE', payload: liveStateRef.current });
      }
    } else if (availableScreens.length > 1) {
      openProjectionOnScreen(chosenTarget, true);
      if (chosenTarget && !chosenTarget.isCurrent) {
        showToast(
          `Modo Apresentador ativo · Projeção enviada para ${chosenTarget.label}.`,
        );
      }
    }
  }, [
    screens,
    targetScreen,
    windowManagementSupported,
    detectionStatus,
    handleDetectScreens,
    secondScreenConnected,
    openProjectionOnScreen,
    showToast,
  ]);

  const handleExitPresenterMode = useCallback(
    (alsoCloseProjection = false) => {
      setIsPresenterMode(false);
      if (alsoCloseProjection) {
        handleCloseSecondScreen();
      }
    },
    [handleCloseSecondScreen],
  );

  // Global live operation keyboard shortcuts (PowerPoint parity: F5, Arrows, Space, PageUp/Down, B, C, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!isFullscreenMode && !isPresenterMode) {
          e.preventDefault();
          setIsSearchModalOpen((open) => !open);
        }
        return;
      }

      if (isSearchModalOpen) {
        return;
      }

      if (e.key === 'F5') {
        e.preventDefault();
        if (e.shiftKey) {
          enterLocalFullscreen();
        } else {
          void handleStartPresenterMode();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (isFullscreenMode) {
          e.preventDefault();
          exitLocalFullscreen();
          return;
        }
        if (isPresenterMode) {
          e.preventDefault();
          setIsPresenterMode(false);
          return;
        }
        if (selectedWordIndices.length > 0) {
          setSelectedWordIndices([]);
          return;
        }
      }

      const isPresenting = isFullscreenMode || isPresenterMode;
      // Skip shortcuts when typing inside inputs/textareas/selects unless presenting
      const target = e.target as HTMLElement | null;
      const isEditingField =
        !isPresenting &&
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditingField || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === ' ' ||
        e.key === 'PageDown' ||
        (isPresenting && e.key === 'Enter')
      ) {
        e.preventDefault();
        stepSlide('next');
      } else if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowUp' ||
        e.key === 'PageUp' ||
        (isPresenting && e.key === 'Backspace')
      ) {
        e.preventDefault();
        stepSlide('prev');
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        setIsBlackout((v) => !v);
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        setIsCleared((v) => !v);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isFullscreenMode,
    isPresenterMode,
    isSearchModalOpen,
    selectedWordIndices.length,
    enterLocalFullscreen,
    exitLocalFullscreen,
    handleStartPresenterMode,
    stepSlide,
  ]);

  // Song Selection Helper
  const handleSelectSong = (songId: string) => {
    setSelectedSongId(songId);
    setFocusedSlideIndex(0);
    setSelectedWordIndices([]);
    setEditScope('song');
    setMobilePane('center');
  };

  // Global vs Custom Style Mode Switcher (never discards customStyle or slideOverrides!)
  const handleSetSongStyleMode = (songId: string, mode: SongStyleMode) => {
    setPresentation((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => {
        if (s.id !== songId) return s;
        if (mode === 'custom') {
          return {
            ...s,
            styleMode: 'custom',
            // First time activating custom mode copies the current Global Style as base
            customStyle: s.customStyle ?? cloneStyle(prev.globalStyle),
          };
        }
        return {
          ...s,
          styleMode: 'global',
        };
      }),
    }));

    if (mode === 'global' && songId === selectedSong?.id) {
      setSelectedWordIndices([]);
      setEditScope('song');
    }
  };

  // Setlist CRUD handlers
  const handleAddSong = () => {
    const newSong: Song = {
      id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `Nova Música ${presentation.songs.length + 1}`,
      lyrics:
        'Primeira estrofe aqui\nSegunda linha do slide\n\nSegunda estrofe aqui\nSepare slides com linha em branco',
      splitMode: 'double-newline',
      styleMode: 'global',
      customStyle: null,
      slideOverrides: {},
    };
    setPresentation((prev) => ({
      ...prev,
      songs: [...prev.songs, newSong],
    }));
    setSelectedSongId(newSong.id);
    setFocusedSlideIndex(0);
    setSelectedWordIndices([]);
    setEditScope('song');
    if (!liveSongId) {
      setLiveSongId(newSong.id);
      setLiveSlideIndex(0);
    }
    setCenterTab('editor');
    setMobilePane('center');
  };

  const handleImportSearchedSong = ({
    title,
    lyrics,
    projectImmediately,
  }: {
    title: string;
    lyrics: string;
    projectImmediately: boolean;
  }) => {
    const newSong: Song = {
      id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim() || 'Nova Música',
      lyrics,
      splitMode: 'double-newline',
      styleMode: 'global',
      customStyle: null,
      slideOverrides: {},
    };
    setPresentation((prev) => ({
      ...prev,
      songs: [...prev.songs, newSong],
    }));
    setSelectedSongId(newSong.id);
    setFocusedSlideIndex(0);
    setSelectedWordIndices([]);
    setEditScope('song');
    if (projectImmediately || !liveSongId) {
      setLiveSongId(newSong.id);
      setLiveSlideIndex(0);
      setIsCleared(false);
      setIsBlackout(false);
      setTransitionRevision((r) => r + 1);
    }
    setCenterTab('grid');
    setMobilePane('center');
    showToast(
      projectImmediately
        ? `"${newSong.title}" adicionada e enviada ao telão.`
        : `"${newSong.title}" adicionada ao setlist.`,
    );
  };

  const handleRenameSong = (songId: string, newTitle: string) => {
    setPresentation((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === songId ? { ...s, title: newTitle } : s)),
    }));
  };

  const handleDuplicateSong = (songId: string) => {
    const original = presentation.songs.find((s) => s.id === songId);
    if (!original) return;
    const copy: Song = {
      ...original,
      id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${original.title} (Cópia)`,
      customStyle: original.customStyle ? cloneStyle(original.customStyle) : null,
      slideOverrides: cloneSlideOverrides(original.slideOverrides),
    };
    setPresentation((prev) => {
      const idx = prev.songs.findIndex((s) => s.id === songId);
      const nextSongs = [...prev.songs];
      nextSongs.splice(idx + 1, 0, copy);
      return { ...prev, songs: nextSongs };
    });
    setSelectedSongId(copy.id);
    setFocusedSlideIndex(0);
    setSelectedWordIndices([]);
  };

  const handleDeleteSong = (songId: string) => {
    setPresentation((prev) => {
      const remaining = prev.songs.filter((s) => s.id !== songId);
      if (selectedSongId === songId) {
        setSelectedSongId(remaining[0]?.id ?? null);
        setFocusedSlideIndex(0);
        setSelectedWordIndices([]);
      }
      if (liveSongId === songId) {
        setLiveSongId(remaining[0]?.id ?? null);
        setLiveSlideIndex(0);
      }
      return { ...prev, songs: remaining };
    });
  };

  const handleReorderSongs = (fromIndex: number, toIndex: number) => {
    setPresentation((prev) => ({
      ...prev,
      songs: reorderSongs(prev.songs, fromIndex, toIndex),
    }));
  };

  // Song lyrics & split mode editing (preserves customStyle & slideOverrides safely)
  const handleUpdateLyrics = (lyrics: string) => {
    if (!selectedSong) return;
    setPresentation((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === selectedSong.id ? { ...s, lyrics } : s)),
    }));
  };

  const handleUpdateSplitMode = (splitMode: SplitMode) => {
    if (!selectedSong) return;
    setPresentation((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => (s.id === selectedSong.id ? { ...s, splitMode } : s)),
    }));
  };

  // Style editing (routes to Global Style, Song Custom Style, or Individual Slide Style Override)
  const handleUpdateActiveStyle = (updater: (prev: SlideStyle) => SlideStyle) => {
    setPresentation((prev) => {
      const activeSong =
        prev.songs.find((s) => s.id === selectedSongId) ?? prev.songs[0] ?? null;

      if (!activeSong || activeSong.styleMode === 'global') {
        return {
          ...prev,
          globalStyle: updater(prev.globalStyle),
        };
      }

      return {
        ...prev,
        songs: prev.songs.map((s) => {
          if (s.id !== activeSong.id) return s;
          const songBase = s.customStyle ?? cloneStyle(prev.globalStyle);

          if (editScope === 'slide') {
            const currentSlideOv = s.slideOverrides[safeFocusedSlideIndex] ?? {};
            const currentSlideStyle = currentSlideOv.styleOverride
              ? cloneStyle(currentSlideOv.styleOverride)
              : cloneStyle(songBase);
            const nextSlideStyle = updater(currentSlideStyle);
            return {
              ...s,
              customStyle: songBase,
              slideOverrides: {
                ...s.slideOverrides,
                [safeFocusedSlideIndex]: {
                  ...currentSlideOv,
                  styleOverride: nextSlideStyle,
                },
              },
            };
          }

          return {
            ...s,
            customStyle: updater(cloneStyle(songBase)),
          };
        }),
      };
    });
  };

  const handleClearSlideStyleOverride = (slideIndex: number) => {
    if (!selectedSong) return;
    setPresentation((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => {
        if (s.id !== selectedSong.id) return s;
        const current = s.slideOverrides[slideIndex];
        if (!current) return s;
        const nextOverrides = { ...s.slideOverrides };
        const cleaned = cleanSlideOverride({ ...current, styleOverride: undefined });
        if (cleaned) {
          nextOverrides[slideIndex] = cleaned;
        } else {
          delete nextOverrides[slideIndex];
        }
        return { ...s, slideOverrides: nextOverrides };
      }),
    }));
    showToast(`Estilo do Slide ${String(slideIndex + 1).padStart(2, '0')} restaurado para a base da música.`);
  };

  // Per-word Override Handlers
  const updateSongWords = (
    slideIndex: number,
    mutator: (currentWords: Record<number, WordOverride>) => Record<number, WordOverride>,
  ) => {
    if (!selectedSong) return;
    setPresentation((prev) => ({
      ...prev,
      songs: prev.songs.map((s) => {
        if (s.id !== selectedSong.id) return s;
        const ensuredCustomStyle = s.customStyle ?? cloneStyle(prev.globalStyle);
        const existingSlideOv = s.slideOverrides[slideIndex] ?? {};
        const nextWords = mutator({ ...(existingSlideOv.wordOverrides ?? {}) });
        const nextOverrides = { ...s.slideOverrides };
        const cleaned = cleanSlideOverride({
          ...existingSlideOv,
          wordOverrides: nextWords,
        });
        if (cleaned) {
          nextOverrides[slideIndex] = cleaned;
        } else {
          delete nextOverrides[slideIndex];
        }
        return {
          ...s,
          styleMode: 'custom',
          customStyle: ensuredCustomStyle,
          slideOverrides: nextOverrides,
        };
      }),
    }));
  };

  const handleUpdateWordOverrides = (
    slideIndex: number,
    wordIndices: number[],
    patch: Partial<WordOverride>,
  ) => {
    updateSongWords(slideIndex, (words) => {
      for (const idx of wordIndices) {
        const merged: WordOverride = { ...(words[idx] ?? {}), ...patch };
        if (hasNonEmptyWordOverride(merged)) {
          words[idx] = merged;
        } else {
          delete words[idx];
        }
      }
      return words;
    });
  };

  const handleBatchUpdateWordPositions = (
    slideIndex: number,
    updates: Record<number, { offsetX: number; offsetY: number }>,
  ) => {
    updateSongWords(slideIndex, (words) => {
      for (const [k, pos] of Object.entries(updates)) {
        const idx = Number(k);
        if (Number.isNaN(idx)) continue;
        const merged: WordOverride = {
          ...(words[idx] ?? {}),
          offsetX: pos.offsetX,
          offsetY: pos.offsetY,
        };
        if (hasNonEmptyWordOverride(merged)) {
          words[idx] = merged;
        } else {
          delete words[idx];
        }
      }
      return words;
    });
  };

  const handleNudgeWords = (
    slideIndex: number,
    wordIndices: number[],
    dx: number,
    dy: number,
  ) => {
    updateSongWords(slideIndex, (words) => {
      for (const idx of wordIndices) {
        const cur = words[idx] ?? {};
        const nextX = Math.round(Math.max(-45, Math.min(45, (cur.offsetX ?? 0) + dx)) * 10) / 10;
        const nextY = Math.round(Math.max(-45, Math.min(45, (cur.offsetY ?? 0) + dy)) * 10) / 10;
        const merged: WordOverride = { ...cur, offsetX: nextX, offsetY: nextY };
        if (hasNonEmptyWordOverride(merged)) {
          words[idx] = merged;
        } else {
          delete words[idx];
        }
      }
      return words;
    });
  };

  const handleAlignWordsCenter = (slideIndex: number, wordIndices: number[]) => {
    handleUpdateWordOverrides(slideIndex, wordIndices, { offsetX: 0, offsetY: 0 });
  };

  const handleResetWordPositions = (slideIndex: number, wordIndices: number[]) => {
    handleUpdateWordOverrides(slideIndex, wordIndices, {
      offsetX: undefined,
      offsetY: undefined,
    });
  };

  const handleResetWordStyles = (slideIndex: number, wordIndices: number[]) => {
    handleUpdateWordOverrides(slideIndex, wordIndices, {
      fontFamily: undefined,
      fontScale: undefined,
      color: undefined,
      bold: undefined,
      italic: undefined,
      uppercase: undefined,
      highlightBg: null,
      rotationDeg: undefined,
      enterDelayMs: undefined,
    });
  };

  // Custom Preset Save / Apply / Reset / Promote to Global
  const handleSaveCustomPreset = (name: string) => {
    if (!selectedSong) return;
    const resolved = resolveEffectiveSlide(
      selectedSong,
      presentation.globalStyle,
      safeFocusedSlideIndex,
    );
    const sourceStyle =
      editScope === 'slide'
        ? resolved.style
        : (selectedSong.customStyle ?? presentation.globalStyle);

    const newPreset: SavedCustomPreset = {
      id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      style: cloneStyle(sourceStyle),
      createdAt: new Date().toISOString(),
    };
    setPresentation((prev) => ({
      ...prev,
      savedCustomPresets: [newPreset, ...prev.savedCustomPresets],
    }));
    showToast(`Estilo personalizado "${name}" salvo para reutilização.`);
  };

  const handleApplySavedPreset = (presetId: string) => {
    const preset = presentation.savedCustomPresets.find((p) => p.id === presetId);
    if (!preset) return;
    handleUpdateActiveStyle(() => cloneStyle(preset.style));
    setTransitionRevision((r) => r + 1);
    showToast(`Estilo "${preset.name}" aplicado.`);
  };

  const handlePromoteToGlobal = () => {
    if (!selectedSong) return;
    const resolved = resolveEffectiveSlide(
      selectedSong,
      presentation.globalStyle,
      safeFocusedSlideIndex,
    );
    const sourceStyle =
      editScope === 'slide'
        ? resolved.style
        : (selectedSong.customStyle ?? presentation.globalStyle);

    setPresentation((prev) => ({
      ...prev,
      globalStyle: cloneStyle(sourceStyle),
    }));
    showToast('Padrão Global atualizado com este visual.');
  };

  const handleResetSongCustomization = () => {
    if (!selectedSong) return;
    setPresentation((prev) => ({
      ...prev,
      songs: prev.songs.map((s) =>
        s.id === selectedSong.id
          ? {
              ...s,
              customStyle: cloneStyle(prev.globalStyle),
              slideOverrides: {},
            }
          : s,
      ),
    }));
    setSelectedWordIndices([]);
    setEditScope('song');
    showToast(`Personalização de "${selectedSong.title}" resetada para o Padrão Global.`);
  };

  const handleProjectSlide = (songId: string, slideIndex: number) => {
    setLiveSongId(songId);
    setLiveSlideIndex(slideIndex);
    setTransitionRevision((r) => r + 1);
  };

  // JSON & TXT Import / Export
  const handleExportJson = () => {
    const json = exportPresentationToJson(presentation);
    triggerFileDownload(
      `${sanitizeFilename(presentation.projectName)}.json`,
      json,
      'application/json;charset=utf-8',
    );
    showToast('Apresentação exportada em .json.');
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      const content = await file.text();
      const result = parsePresentationJson(content);
      if (!result.ok) {
        showToast(result.error, 'error');
        return;
      }
      setPresentation(result.data);
      const firstId = result.data.songs[0]?.id ?? null;
      setSelectedSongId(firstId);
      setLiveSongId(firstId);
      setLiveSlideIndex(0);
      setFocusedSlideIndex(0);
      setSelectedWordIndices([]);
      setEditScope('song');
      showToast(
        `Apresentação "${result.data.projectName}" importada (${result.data.songs.length} músicas).`,
      );
    } catch {
      showToast('Erro ao ler o arquivo selecionado.', 'error');
    }
  };

  const handleExportTxt = () => {
    if (!selectedSong) return;
    triggerFileDownload(
      `${sanitizeFilename(selectedSong.title)}.txt`,
      selectedSong.lyrics,
      'text/plain;charset=utf-8',
    );
    showToast(`Letra de "${selectedSong.title}" exportada em .txt.`);
  };

  const handleImportTxtFile = async (file: File) => {
    try {
      const content = await file.text();
      const newSong = createSongFromTxt(file.name, content);
      setPresentation((prev) => ({
        ...prev,
        songs: [...prev.songs, newSong],
      }));
      setSelectedSongId(newSong.id);
      setLiveSongId(newSong.id);
      setLiveSlideIndex(0);
      setFocusedSlideIndex(0);
      setSelectedWordIndices([]);
      setEditScope('song');
      setCenterTab('grid');
      showToast(`Letra "${newSong.title}" importada com sucesso.`);
    } catch {
      showToast('Erro ao importar arquivo de texto (.txt).', 'error');
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090B0F] text-[#F1F5F9]">
      {/* Top Operator Toolbar */}
      <TopToolbar
        projectName={presentation.projectName}
        onProjectNameChange={(projectName) =>
          setPresentation((prev) => ({ ...prev, projectName }))
        }
        isBlackout={isBlackout}
        isCleared={isCleared}
        onToggleBlackout={() => setIsBlackout((v) => !v)}
        onToggleClear={() => setIsCleared((v) => !v)}
        onExportJson={handleExportJson}
        onImportJsonFile={(file) => void handleImportJsonFile(file)}
        onExportTxt={handleExportTxt}
        onImportTxtFile={(file) => void handleImportTxtFile(file)}
        onEnterFullscreen={enterLocalFullscreen}
        onOpenSecondScreen={handleOpenSecondScreen}
        onCloseSecondScreen={handleCloseSecondScreen}
        onStartPresenterMode={() => void handleStartPresenterMode()}
        screens={screens}
        targetScreenId={targetScreen?.id ?? null}
        detectionStatus={detectionStatus}
        isExtendedHint={isExtendedHint}
        windowManagementSupported={windowManagementSupported}
        onDetectScreens={() => void handleDetectScreens(false)}
        onSelectTargetScreen={handleSelectTargetScreen}
        onSwapScreens={handleSwapScreens}
        onIdentifyProjection={handleIdentifyProjection}
        hasActiveSong={selectedSong !== null}
        secondScreenConnected={secondScreenConnected}
      />

      {/* Main 3-Column Operator Layout (responsive tabs on < lg screens) */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_370px] xl:grid-cols-[276px_minmax(0,1fr)_390px]">
        {/* Left Column: Setlist */}
        <div
          className={`min-h-0 overflow-hidden lg:block ${
            mobilePane === 'setlist' ? 'block' : 'hidden'
          }`}
        >
          <SetlistSidebar
            songs={presentation.songs}
            selectedSongId={selectedSong?.id ?? null}
            liveSongId={liveSong?.id ?? null}
            autoAdvanceNextSong={presentation.autoAdvanceNextSong}
            onSelectSong={handleSelectSong}
            onSetSongStyleMode={handleSetSongStyleMode}
            onAddSong={handleAddSong}
            onOpenSearch={() => setIsSearchModalOpen(true)}
            onRenameSong={handleRenameSong}
            onDuplicateSong={handleDuplicateSong}
            onDeleteSong={handleDeleteSong}
            onReorderSongs={handleReorderSongs}
            onToggleAutoAdvance={(autoAdvanceNextSong) =>
              setPresentation((prev) => ({ ...prev, autoAdvanceNextSong }))
            }
          />
        </div>

        {/* Center Column: Slide Grid, Lyrics Editor & 16:9 Slide Word Studio */}
        <div
          className={`min-h-0 overflow-hidden lg:block ${
            mobilePane === 'center' ? 'block' : 'hidden'
          }`}
        >
          <CenterWorkspace
            song={selectedSong}
            globalStyle={presentation.globalStyle}
            slides={selectedSlides}
            activeTab={centerTab}
            focusedSlideIndex={safeFocusedSlideIndex}
            selectedWordIndices={selectedWordIndices}
            onTabChange={setCenterTab}
            onFocusSlide={setFocusedSlideIndex}
            onSelectWords={setSelectedWordIndices}
            liveSongId={liveSong?.id ?? null}
            liveSlideIndex={safeLiveSlideIndex}
            onProjectSlide={handleProjectSlide}
            onUpdateLyrics={handleUpdateLyrics}
            onUpdateSplitMode={handleUpdateSplitMode}
            onSetSongStyleMode={(mode) => {
              if (selectedSong) handleSetSongStyleMode(selectedSong.id, mode);
            }}
            onSaveCustomPreset={handleSaveCustomPreset}
            onResetSongCustomization={handleResetSongCustomization}
            onUpdateWordOverrides={handleUpdateWordOverrides}
            onBatchUpdateWordPositions={handleBatchUpdateWordPositions}
            onResetWordPositions={handleResetWordPositions}
            onResetWordStyles={handleResetWordStyles}
            onAlignWordsCenter={handleAlignWordsCenter}
            onPrevSlide={() => stepSlide('prev')}
            onNextSlide={() => stepSlide('next')}
            onAddSong={handleAddSong}
          />
        </div>

        {/* Right Column: Live 16:9 Preview & Context-Aware Inspector */}
        <div
          className={`min-h-0 overflow-hidden lg:block ${
            mobilePane === 'inspector' ? 'block' : 'hidden'
          }`}
        >
          <StyleInspectorPanel
            liveState={liveState}
            song={selectedSong}
            globalStyle={presentation.globalStyle}
            focusedSlideIndex={safeFocusedSlideIndex}
            focusedSlideText={selectedSlides[safeFocusedSlideIndex] ?? ''}
            totalSlides={selectedSlides.length}
            editScope={editScope}
            onEditScopeChange={setEditScope}
            selectedWordIndices={selectedWordIndices}
            onClearWordSelection={() => setSelectedWordIndices([])}
            onUpdateActiveStyle={handleUpdateActiveStyle}
            onClearSlideStyleOverride={handleClearSlideStyleOverride}
            onUpdateWordOverrides={handleUpdateWordOverrides}
            onNudgeWords={handleNudgeWords}
            onAlignWordsCenter={handleAlignWordsCenter}
            onResetWordPositions={handleResetWordPositions}
            onResetWordStyles={handleResetWordStyles}
            savedCustomPresets={presentation.savedCustomPresets}
            onApplySavedPreset={handleApplySavedPreset}
            onPromoteToGlobal={handlePromoteToGlobal}
            onPreviewTransition={() => setTransitionRevision((r) => r + 1)}
          />
        </div>
      </main>

      {/* Mobile bottom pane switcher (hidden on desktop) */}
      <nav
        aria-label="Alternar painéis no celular"
        className="grid h-12 shrink-0 grid-cols-3 border-t border-[#232936] bg-[#11141B] lg:hidden"
      >
        <button
          type="button"
          onClick={() => setMobilePane('setlist')}
          aria-pressed={mobilePane === 'setlist'}
          className={`flex items-center justify-center gap-1.5 text-xs font-medium ${
            mobilePane === 'setlist' ? 'text-white bg-[#1B2232]' : 'text-[#8E9BB0]'
          }`}
        >
          <ListMusic className="h-4 w-4" />
          <span>Setlist</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('center')}
          aria-pressed={mobilePane === 'center'}
          className={`flex items-center justify-center gap-1.5 text-xs font-medium ${
            mobilePane === 'center' ? 'text-white bg-[#1B2232]' : 'text-[#8E9BB0]'
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
          <span>Slides</span>
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('inspector')}
          aria-pressed={mobilePane === 'inspector'}
          className={`flex items-center justify-center gap-1.5 text-xs font-medium ${
            mobilePane === 'inspector' ? 'text-white bg-[#1B2232]' : 'text-[#8E9BB0]'
          }`}
        >
          <Sliders className="h-4 w-4" />
          <span>Visual</span>
        </button>
      </nav>

      {/* Non-intrusive Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-16 right-4 z-[70] flex max-w-sm items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-xl lg:bottom-5 ${
            toast.kind === 'error'
              ? 'border-red-500/60 bg-[#261215] text-red-200'
              : 'border-[#2E384D] bg-[#161B26] text-[#E2E8F0]'
          }`}
        >
          <span className="flex-1 leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="rounded p-0.5 text-[#94A3B8] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* PowerPoint-style Presenter Mode Console (F5) */}
      {isPresenterMode && (
        <PresenterModeView
          projectName={presentation.projectName}
          songs={presentation.songs}
          globalStyle={presentation.globalStyle}
          autoAdvanceNextSong={presentation.autoAdvanceNextSong}
          liveSong={liveSong}
          liveSlides={liveSlides}
          liveSlideIndex={safeLiveSlideIndex}
          liveState={liveState}
          isBlackout={isBlackout}
          isCleared={isCleared}
          screens={screens}
          targetScreen={targetScreen}
          secondScreenConnected={secondScreenConnected}
          onPrevSlide={() => stepSlide('prev')}
          onNextSlide={() => stepSlide('next')}
          onProjectSlide={handleProjectSlide}
          onToggleBlackout={() => setIsBlackout((v) => !v)}
          onToggleClear={() => setIsCleared((v) => !v)}
          onReplayAnimation={() => setTransitionRevision((r) => r + 1)}
          onOpenProjectionOnTarget={handleOpenSecondScreen}
          onSwapScreens={handleSwapScreens}
          onIdentifyProjection={handleIdentifyProjection}
          onExitPresenterMode={handleExitPresenterMode}
        />
      )}

      {/* Local Fullscreen Clean Presentation Stage (100% clean, Esc exits) */}
      {isFullscreenMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Modo apresentação em tela cheia"
          className="fixed inset-0 z-50 h-screen w-screen overflow-hidden bg-black cursor-none"
        >
          <ProjectionStage
            testId="local-fullscreen-stage"
            slideText={liveState.slideText}
            style={liveState.style}
            wordOverrides={liveState.wordOverrides}
            isBlackout={liveState.isBlackout}
            isCleared={liveState.isCleared}
            revision={liveState.revision}
            className="h-full w-full"
          />
        </div>
      )}

      {/* Online Song Search & Smart Cifra Club / Letras.mus.br Paste Modal */}
      <SongSearchModal
        isOpen={isSearchModalOpen}
        existingTitles={presentation.songs.map((s) => s.title)}
        onClose={() => setIsSearchModalOpen(false)}
        onImportSong={handleImportSearchedSong}
      />
    </div>
  );
}
