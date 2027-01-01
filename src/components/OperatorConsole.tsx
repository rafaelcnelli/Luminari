import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { BookOpen, ListMusic, LayoutGrid, Sliders, X } from 'lucide-react';
import { auth, signInWithGoogle, signOutFirebase } from '../firebase';
import type {
  BibleProjectionPayload,
  BibleSettings,
  BibleVerseDisplayItem,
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
import { createDefaultBibleSettings, getBibleTranslationOption, type BibleBookMeta } from '../utils/bibleData';
import { buildBibleProjectionPayload, buildBibleSongForSetlist, formatBibleReference } from '../utils/bibleService';
import { createInitialPresentation } from '../utils/defaultData';
import { loadGoogleFonts } from '../utils/googleFonts';
import {
  createProjectionChannel,
  loadPresentationFromStorage,
  savePresentationToStorage,
} from '../utils/projectionSync';
import {
  closeRemoteSession,
  createRemoteSession,
  deleteRemoteSong,
  detectDefaultDeviceLabel,
  getOrCreateClientId,
  isValidSessionCodeFormat,
  joinRemoteSession,
  leaveRemoteSession,
  listMyActiveSessions,
  normalizeSessionCode,
  pushRemoteConfig,
  pushRemoteLiveState,
  pushRemoteSong,
  removeSessionMember,
  subscribeToRemoteSession,
  updateSessionAllowCollaborators,
  type RemoteLiveDoc,
  type RemoteSessionMember,
  type RemoteSessionMeta,
} from '../utils/remoteSessionService';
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
import { BibleQuickSearchModal, type QuickBibleSelection } from './BibleQuickSearchModal';
import { BibleWorkspace } from './BibleWorkspace';
import { CenterWorkspace, type CenterTab } from './CenterWorkspace';
import { PresenterModeView } from './PresenterModeView';
import { ProjectionStage } from './ProjectionStage';
import { RemoteControlModal } from './RemoteControlModal';
import { SetlistSidebar } from './SetlistSidebar';
import { SongSearchModal } from './SongSearchModal';
import { StyleInspectorPanel, type StyleEditScope } from './StyleInspectorPanel';
import { TopToolbar, type WorkspaceMode } from './TopToolbar';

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
  const [isBibleQuickSearchOpen, setIsBibleQuickSearchOpen] = useState<boolean>(false);
  const [bibleJumpRequest, setBibleJumpRequest] = useState<{
    id: number;
    bookId: number;
    chapter: number;
    verse: number;
    autoProject: boolean;
  } | null>(null);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>('songs');
  const [liveBible, setLiveBible] = useState<BibleProjectionPayload | null>(null);
  const [centerTab, setCenterTab] = useState<CenterTab>('grid');
  const [mobilePane, setMobilePane] = useState<MobilePane>('center');
  const [transitionRevision, setTransitionRevision] = useState<number>(0);
  const [secondScreenConnected, setSecondScreenConnected] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Firebase Auth & PC <-> Phone Remote Control state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isRemoteModalOpen, setIsRemoteModalOpen] = useState<boolean>(false);
  const [activeRemoteSession, setActiveRemoteSession] = useState<RemoteSessionMeta | null>(null);
  const [remoteMembers, setRemoteMembers] = useState<RemoteSessionMember[]>([]);
  const [myActiveSessions, setMyActiveSessions] = useState<RemoteSessionMeta[]>([]);
  const [loadingMySessions, setLoadingMySessions] = useState<boolean>(false);
  const [remoteBusy, setRemoteBusy] = useState<boolean>(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [remoteLiveFallback, setRemoteLiveFallback] = useState<RemoteLiveDoc | null>(null);
  const [pendingUrlSessionCode, setPendingUrlSessionCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const raw = new URLSearchParams(window.location.search).get('session') ?? '';
    const normalized = normalizeSessionCode(raw);
    return isValidSessionCodeFormat(normalized) ? normalized : '';
  });

  const bibleSettings: BibleSettings = useMemo(
    () => presentation.bibleSettings ?? createDefaultBibleSettings(),
    [presentation.bibleSettings],
  );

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
  const bibleStepVerseRef = useRef<((delta: -1 | 1) => void) | null>(null);

  // Anti-echo & quota-efficient cloud diff refs
  const clientIdRef = useRef<string>(getOrCreateClientId());
  const isApplyingRemoteLiveRef = useRef<boolean>(false);
  const lastPushedLiveFingerprintRef = useRef<string>('');
  const lastSyncedConfigFingerprintRef = useRef<string>('');
  const lastSyncedSongsMapRef = useRef<Map<string, string>>(new Map());
  const remoteSongOrderRef = useRef<string[]>([]);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), kind, text });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // Subscribe to Firebase Auth readiness
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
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
    if (liveBible) {
      const style = presentation.globalStyle;
      const fonts = Array.from(
        new Set([...collectSlideFonts(style, {}), liveBible.fontFamily, 'Montserrat']),
      );
      return {
        songId: liveSong?.id ?? null,
        songTitle: `Bíblia · ${liveBible.reference}`,
        styleMode: 'custom',
        slideIndex: Math.max(0, liveBible.startVerse - 1),
        totalSlides: liveBible.endVerse,
        slideText: liveBible.verses.map((v) => v.text).join(' '),
        style,
        wordOverrides: {},
        usedFonts: fonts,
        isBlackout,
        isCleared,
        revision: transitionRevision,
        bible: liveBible,
      };
    }

    if (!liveSong) {
      if (remoteLiveFallback && !remoteLiveFallback.bible && remoteLiveFallback.slideText) {
        return {
          songId: remoteLiveFallback.songId || null,
          songTitle: remoteLiveFallback.songTitle,
          styleMode: remoteLiveFallback.styleMode,
          slideIndex: remoteLiveFallback.slideIndex,
          totalSlides: remoteLiveFallback.totalSlides,
          slideText: remoteLiveFallback.slideText,
          style: remoteLiveFallback.style,
          wordOverrides: remoteLiveFallback.wordOverrides,
          usedFonts: remoteLiveFallback.usedFonts,
          isBlackout,
          isCleared,
          revision: transitionRevision,
          bible: null,
        };
      }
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
        bible: null,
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
      bible: null,
    };
  }, [
    liveBible,
    liveSong,
    remoteLiveFallback,
    presentation.globalStyle,
    safeLiveSlideIndex,
    liveSlides,
    isBlackout,
    isCleared,
    transitionRevision,
  ]);

  const liveStateRef = useRef<LiveProjectionState>(liveState);
  liveStateRef.current = liveState;
  const presentationRef = useRef<Presentation>(presentation);
  presentationRef.current = presentation;

  // Navigation handler (Next / Prev slide across song & optional next song, or verse-by-verse when Bible is live)
  const stepSlide = useCallback(
    (direction: 'next' | 'prev') => {
      if (liveBible && workspaceMode === 'bible' && bibleStepVerseRef.current) {
        bibleStepVerseRef.current(direction === 'next' ? 1 : -1);
        return;
      }
      if (liveBible) {
        setLiveBible(null);
      }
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
    [
      liveBible,
      workspaceMode,
      presentation.songs,
      presentation.autoAdvanceNextSong,
      liveSong?.id,
      safeLiveSlideIndex,
    ],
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

  // Broadcast updated live state whenever anything projected changes (PC -> Datashow BroadcastChannel)
  useEffect(() => {
    channelRef.current?.post({ type: 'SYNC_STATE', payload: liveState });
  }, [liveState]);

  // Helper fingerprints for quota-efficient cloud diffing
  const computeLiveFingerprint = useCallback((state: LiveProjectionState) => {
    return JSON.stringify({
      songId: state.songId ?? '',
      slideIndex: state.slideIndex,
      totalSlides: state.totalSlides,
      slideText: state.slideText,
      styleMode: state.styleMode,
      isBlackout: state.isBlackout,
      isCleared: state.isCleared,
      revision: state.revision,
      bible: state.bible,
      font: state.style.fontFamily,
      size: state.style.fontSizeVw,
      bg: state.style.background.type,
      bgColor: state.style.background.solidColor,
      bgGrad: `${state.style.background.gradientStart}-${state.style.background.gradientEnd}`,
      bgAnim: state.style.background.animatedPreset,
      preset: state.style.kinetic?.visualStyle,
    });
  }, []);

  const computeConfigFingerprint = useCallback((pres: Presentation) => {
    return JSON.stringify({
      projectName: pres.projectName,
      autoAdvanceNextSong: pres.autoAdvanceNextSong,
      globalStyle: pres.globalStyle,
      bibleSettings: pres.bibleSettings,
      songOrder: pres.songs.map((s) => s.id),
    });
  }, []);

  const computeSongFingerprint = useCallback((song: Song, orderIndex: number) => {
    return JSON.stringify({
      id: song.id,
      title: song.title,
      lyrics: song.lyrics,
      splitMode: song.splitMode,
      styleMode: song.styleMode,
      customStyle: song.customStyle,
      slideOverrides: song.slideOverrides,
      orderIndex,
    });
  }, []);

  const refreshMyActiveSessions = useCallback(async () => {
    const uid = firebaseUser?.uid;
    if (!uid) {
      setMyActiveSessions([]);
      return;
    }
    setLoadingMySessions(true);
    try {
      const list = await listMyActiveSessions(uid);
      setMyActiveSessions(list);
    } catch {
      // Non-fatal
    } finally {
      setLoadingMySessions(false);
    }
  }, [firebaseUser?.uid]);

  // Refresh user's active sessions whenever Remote Modal opens while signed in
  useEffect(() => {
    if (isRemoteModalOpen && authReady && firebaseUser && !activeRemoteSession) {
      void refreshMyActiveSessions();
    }
  }, [isRemoteModalOpen, authReady, firebaseUser, activeRemoteSession, refreshMyActiveSessions]);

  const handleJoinRemoteSession = useCallback(
    async (rawCode: string) => {
      if (!firebaseUser) {
        setRemoteError('Entre com sua conta Google primeiro para conectar.');
        return;
      }
      setRemoteBusy(true);
      setRemoteError(null);
      try {
        const meta = await joinRemoteSession({
          user: firebaseUser,
          rawSessionId: rawCode,
          deviceLabel: detectDefaultDeviceLabel(),
        });
        // Prime diff caches so joining doesn't overwrite host's songs/live state before initial snapshot loads
        lastPushedLiveFingerprintRef.current = computeLiveFingerprint(liveStateRef.current);
        lastSyncedConfigFingerprintRef.current = computeConfigFingerprint(presentationRef.current);
        const map = new Map<string, string>();
        presentationRef.current.songs.forEach((s, i) => map.set(s.id, computeSongFingerprint(s, i)));
        lastSyncedSongsMapRef.current = map;

        setActiveRemoteSession(meta);
        setPendingUrlSessionCode('');
        setIsRemoteModalOpen(false);
        showToast(
          `Conectado à sala ${meta.sessionId}! Comandos agora sincronizam ao vivo com o telão.`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Não foi possível conectar à sala.';
        setRemoteError(msg);
      } finally {
        setRemoteBusy(false);
      }
    },
    [
      firebaseUser,
      computeLiveFingerprint,
      computeConfigFingerprint,
      computeSongFingerprint,
      showToast,
    ],
  );

  const handleCreateRemoteSession = useCallback(
    async (allowCollaborators: boolean) => {
      if (!firebaseUser) {
        setRemoteError('Entre com sua conta Google primeiro.');
        return;
      }
      setRemoteBusy(true);
      setRemoteError(null);
      try {
        const meta = await createRemoteSession({
          user: firebaseUser,
          clientId: clientIdRef.current,
          presentation: presentationRef.current,
          liveState: liveStateRef.current,
          deviceLabel: detectDefaultDeviceLabel(),
          allowCollaborators,
        });
        lastPushedLiveFingerprintRef.current = computeLiveFingerprint(liveStateRef.current);
        lastSyncedConfigFingerprintRef.current = computeConfigFingerprint(presentationRef.current);
        const map = new Map<string, string>();
        presentationRef.current.songs.forEach((s, i) => map.set(s.id, computeSongFingerprint(s, i)));
        lastSyncedSongsMapRef.current = map;

        setActiveRemoteSession(meta);
        showToast(
          `Sala ${meta.sessionId} criada! Escaneie o QR Code no celular para controlar o telão.`,
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao criar sessão remota.';
        setRemoteError(msg);
      } finally {
        setRemoteBusy(false);
      }
    },
    [
      firebaseUser,
      computeLiveFingerprint,
      computeConfigFingerprint,
      computeSongFingerprint,
      showToast,
    ],
  );

  const handleGoogleSignIn = useCallback(async () => {
    setRemoteBusy(true);
    setRemoteError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error && err.message.includes('popup-closed-by-user')
          ? 'Login cancelado. Clique novamente para entrar com Google.'
          : 'Não foi possível concluir o login com Google.';
      setRemoteError(msg);
    } finally {
      setRemoteBusy(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    setActiveRemoteSession(null);
    setRemoteMembers([]);
    setMyActiveSessions([]);
    await signOutFirebase();
    showToast('Conta desconectada.');
  }, [showToast]);

  const handleCloseRemoteSession = useCallback(async () => {
    if (!activeRemoteSession) return;
    setRemoteBusy(true);
    setRemoteError(null);
    try {
      await closeRemoteSession(activeRemoteSession.sessionId);
      setActiveRemoteSession(null);
      setRemoteMembers([]);
      setRemoteLiveFallback(null);
      showToast('Sessão remota encerrada.');
      setIsRemoteModalOpen(false);
    } catch {
      setRemoteError('Erro ao encerrar a sessão remota.');
    } finally {
      setRemoteBusy(false);
    }
  }, [activeRemoteSession, showToast]);

  const handleLeaveRemoteSession = useCallback(async () => {
    if (!activeRemoteSession || !firebaseUser) return;
    setRemoteBusy(true);
    setRemoteError(null);
    try {
      await leaveRemoteSession(activeRemoteSession.sessionId, firebaseUser.uid);
      setActiveRemoteSession(null);
      setRemoteMembers([]);
      setRemoteLiveFallback(null);
      showToast('Desconectado do PC.');
      setIsRemoteModalOpen(false);
    } catch {
      setRemoteError('Erro ao desconectar da sala.');
    } finally {
      setRemoteBusy(false);
    }
  }, [activeRemoteSession, firebaseUser, showToast]);

  const handleToggleAllowCollaborators = useCallback(
    async (allow: boolean) => {
      if (!activeRemoteSession) return;
      try {
        await updateSessionAllowCollaborators(activeRemoteSession.sessionId, allow);
        setActiveRemoteSession((prev) => (prev ? { ...prev, allowCollaborators: allow } : prev));
      } catch {
        setRemoteError('Não foi possível alterar permissão da equipe.');
      }
    },
    [activeRemoteSession],
  );

  const handleRemoveRemoteMember = useCallback(
    async (uid: string) => {
      if (!activeRemoteSession) return;
      try {
        await removeSessionMember(activeRemoteSession.sessionId, uid);
        showToast('Operador removido da sessão.');
      } catch {
        setRemoteError('Não foi possível remover este operador.');
      }
    },
    [activeRemoteSession, showToast],
  );

  // Auto-handle ?session=XXXXXX link scanned from QR Code
  useEffect(() => {
    if (!pendingUrlSessionCode || !authReady) return;
    if (!firebaseUser) {
      setIsRemoteModalOpen(true);
      return;
    }
    if (!activeRemoteSession) {
      void handleJoinRemoteSession(pendingUrlSessionCode);
    }
  }, [pendingUrlSessionCode, authReady, firebaseUser, activeRemoteSession, handleJoinRemoteSession]);

  // Real-time Firestore subscription when paired to an active remote session
  const activeSessionId = activeRemoteSession?.sessionId ?? null;
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeSessionId) return;

    const unsubscribe = subscribeToRemoteSession({
      sessionId: activeSessionId,
      onSession: (meta) => {
        if (!meta || meta.status === 'closed') {
          setActiveRemoteSession(null);
          setRemoteMembers([]);
          setRemoteLiveFallback(null);
          showToast('Sessão remota foi encerrada.');
          return;
        }
        setActiveRemoteSession(meta);
      },
      onLiveState: (remoteLive) => {
        if (remoteLive.updatedByClient === clientIdRef.current) return;
        isApplyingRemoteLiveRef.current = true;
        setRemoteLiveFallback(remoteLive);
        setIsBlackout(remoteLive.isBlackout);
        setIsCleared(remoteLive.isCleared);
        if (remoteLive.bible) {
          setLiveBible(remoteLive.bible);
        } else {
          setLiveBible(null);
          if (remoteLive.songId) {
            setLiveSongId(remoteLive.songId);
            setSelectedSongId(remoteLive.songId);
          }
          setLiveSlideIndex(remoteLive.slideIndex);
          setFocusedSlideIndex(remoteLive.slideIndex);
        }
        setTransitionRevision((r) => r + 1);
      },
      onConfig: (remoteConfig) => {
        remoteSongOrderRef.current = remoteConfig.songOrder;
        if (remoteConfig.updatedByClient === clientIdRef.current) return;
        setPresentation((prev) => {
          const mergedGlobalStyle = cloneStyle(remoteConfig.globalStyle);
          // Preserve local PC base64 background image if cloud stripped oversized imageUrl
          if (
            !mergedGlobalStyle.background.imageUrl &&
            prev.globalStyle.background.type === 'image' &&
            prev.globalStyle.background.imageUrl
          ) {
            mergedGlobalStyle.background.type = 'image';
            mergedGlobalStyle.background.imageUrl = prev.globalStyle.background.imageUrl;
          }
          const orderMap = new Map(remoteConfig.songOrder.map((id, i) => [id, i]));
          const reorderedSongs =
            remoteConfig.songOrder.length > 0
              ? [...prev.songs].sort(
                  (a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999),
                )
              : prev.songs;

          const nextPres: Presentation = {
            ...prev,
            projectName: remoteConfig.projectName,
            autoAdvanceNextSong: remoteConfig.autoAdvanceNextSong,
            globalStyle: mergedGlobalStyle,
            bibleSettings: remoteConfig.bibleSettings,
            songs: reorderedSongs,
          };
          lastSyncedConfigFingerprintRef.current = computeConfigFingerprint(nextPres);
          return nextPres;
        });
      },
      onSongs: (remoteSongs) => {
        if (remoteSongs.length === 0) return;
        const allFromMe =
          remoteSongs.every((s) => s.updatedByClient === clientIdRef.current) &&
          remoteSongs.length === presentationRef.current.songs.length;
        if (allFromMe) return;

        setPresentation((prev) => {
          const prevMap = new Map(prev.songs.map((s) => [s.id, s]));
          const orderMap = new Map(remoteSongOrderRef.current.map((id, i) => [id, i]));

          const mergedSongs: Song[] = remoteSongs.map((rs) => {
            const localMatch = prevMap.get(rs.id);
            let customStyle = rs.customStyle ? cloneStyle(rs.customStyle) : null;
            if (
              customStyle &&
              !customStyle.background.imageUrl &&
              localMatch?.customStyle?.background.type === 'image' &&
              localMatch.customStyle.background.imageUrl
            ) {
              customStyle = {
                ...customStyle,
                background: {
                  ...customStyle.background,
                  type: 'image',
                  imageUrl: localMatch.customStyle.background.imageUrl,
                },
              };
            }
            return {
              id: rs.id,
              title: rs.title,
              lyrics: rs.lyrics,
              splitMode: rs.splitMode,
              styleMode: rs.styleMode,
              customStyle,
              slideOverrides: rs.slideOverrides ?? {},
            };
          });

          mergedSongs.sort((a, b) => {
            const oa = orderMap.get(a.id);
            const ob = orderMap.get(b.id);
            if (oa !== undefined && ob !== undefined) return oa - ob;
            const ra = remoteSongs.find((x) => x.id === a.id)?.orderIndex ?? 999;
            const rb = remoteSongs.find((x) => x.id === b.id)?.orderIndex ?? 999;
            return ra - rb;
          });

          const nextMap = new Map<string, string>();
          mergedSongs.forEach((s, i) => nextMap.set(s.id, computeSongFingerprint(s, i)));
          lastSyncedSongsMapRef.current = nextMap;

          const nextPres: Presentation = { ...prev, songs: mergedSongs };
          lastSyncedConfigFingerprintRef.current = computeConfigFingerprint(nextPres);
          return nextPres;
        });
      },
      onMembers: (membersList) => {
        setRemoteMembers(membersList);
      },
      onError: () => {
        showToast('Conexão remota interrompida. Verifique sua permissão ou internet.', 'error');
      },
    });

    return unsubscribe;
  }, [
    authReady,
    firebaseUser,
    activeSessionId,
    computeConfigFingerprint,
    computeSongFingerprint,
    showToast,
  ]);

  // Immediate outgoing live projection sync (Phone <-> PC -> Datashow)
  const activeSessionOwnerId = activeRemoteSession?.ownerId ?? null;
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeSessionId || !activeSessionOwnerId) return;
    const fp = computeLiveFingerprint(liveState);
    if (isApplyingRemoteLiveRef.current) {
      isApplyingRemoteLiveRef.current = false;
      lastPushedLiveFingerprintRef.current = fp;
      return;
    }
    if (fp === lastPushedLiveFingerprintRef.current) return;
    lastPushedLiveFingerprintRef.current = fp;

    void pushRemoteLiveState({
      sessionId: activeSessionId,
      ownerId: activeSessionOwnerId,
      userId: firebaseUser.uid,
      clientId: clientIdRef.current,
      liveState,
    }).catch(() => {
      // Errors logged structurally inside pushRemoteLiveState
    });
  }, [
    authReady,
    firebaseUser,
    activeSessionId,
    activeSessionOwnerId,
    liveState,
    computeLiveFingerprint,
  ]);

  // Debounced (1.2s) diff-only sync for Setlist songs & global config (Quota Efficient!)
  useEffect(() => {
    if (!authReady || !firebaseUser || !activeSessionId || !activeSessionOwnerId) return;

    const timer = setTimeout(() => {
      const pres = presentationRef.current;
      const nextConfigFp = computeConfigFingerprint(pres);
      if (nextConfigFp !== lastSyncedConfigFingerprintRef.current) {
        lastSyncedConfigFingerprintRef.current = nextConfigFp;
        void pushRemoteConfig({
          sessionId: activeSessionId,
          ownerId: activeSessionOwnerId,
          userId: firebaseUser.uid,
          clientId: clientIdRef.current,
          presentation: pres,
        }).catch(() => {});
      }

      const prevSongsMap = lastSyncedSongsMapRef.current;
      const nextSongsMap = new Map<string, string>();

      pres.songs.slice(0, 100).forEach((song, idx) => {
        const fp = computeSongFingerprint(song, idx);
        nextSongsMap.set(song.id, fp);
        if (prevSongsMap.get(song.id) !== fp) {
          void pushRemoteSong({
            sessionId: activeSessionId,
            ownerId: activeSessionOwnerId,
            userId: firebaseUser.uid,
            clientId: clientIdRef.current,
            song,
            orderIndex: idx,
          }).catch(() => {});
        }
      });

      for (const oldSongId of prevSongsMap.keys()) {
        if (!nextSongsMap.has(oldSongId)) {
          void deleteRemoteSong(activeSessionId, oldSongId).catch(() => {});
        }
      }

      lastSyncedSongsMapRef.current = nextSongsMap;
    }, 1200);

    return () => clearTimeout(timer);
  }, [
    authReady,
    firebaseUser,
    activeSessionId,
    activeSessionOwnerId,
    presentation,
    computeConfigFingerprint,
    computeSongFingerprint,
  ]);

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

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        if (!isFullscreenMode && !isPresenterMode) {
          e.preventDefault();
          setWorkspaceMode((m) => (m === 'bible' ? 'songs' : 'bible'));
          setMobilePane('center');
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        if (!isFullscreenMode && !isPresenterMode) {
          e.preventDefault();
          setIsBibleQuickSearchOpen((open) => !open);
        }
        return;
      }

      if (isSearchModalOpen || isRemoteModalOpen || isBibleQuickSearchOpen) {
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
    isRemoteModalOpen,
    isBibleQuickSearchOpen,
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
    setWorkspaceMode('songs');
    setMobilePane('center');
  };

  // Bible handlers
  const handleUpdateBibleSettings = useCallback((patch: Partial<BibleSettings>) => {
    setPresentation((prev) => ({
      ...prev,
      bibleSettings: {
        ...(prev.bibleSettings ?? createDefaultBibleSettings()),
        ...patch,
      },
    }));
  }, []);

  const handleProjectBible = useCallback((payload: BibleProjectionPayload) => {
    setLiveBible(payload);
    setIsCleared(false);
    setIsBlackout(false);
    setTransitionRevision((r) => r + 1);
  }, []);

  const handleSendBibleToSetlist = useCallback(
    ({
      book,
      chapter,
      verses,
    }: {
      book: BibleBookMeta;
      chapter: number;
      verses: BibleVerseDisplayItem[];
    }) => {
      if (verses.length === 0) return;
      const newSong = buildBibleSongForSetlist({
        book,
        chapter,
        verses,
        settings: bibleSettings,
        globalStyle: presentation.globalStyle,
      });
      setPresentation((prev) => ({
        ...prev,
        songs: [...prev.songs, newSong],
      }));
      setSelectedSongId(newSong.id);
      setFocusedSlideIndex(0);
      showToast(`"${newSong.title}" adicionada ao Setlist.`);
    },
    [bibleSettings, presentation.globalStyle, showToast],
  );

  const handleReturnToSetlistLive = useCallback(() => {
    setLiveBible(null);
    setTransitionRevision((r) => r + 1);
  }, []);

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
    setLiveBible(null);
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
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#090B0F] text-[#F1F5F9]">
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
        workspaceMode={workspaceMode}
        isBibleLive={liveBible !== null}
        onWorkspaceModeChange={(mode) => {
          setWorkspaceMode(mode);
          setMobilePane('center');
        }}
        remoteSessionId={activeRemoteSession?.sessionId ?? null}
        remoteMemberCount={remoteMembers.length}
        onOpenRemoteControl={() => {
          setRemoteError(null);
          setIsRemoteModalOpen(true);
        }}
      />

      {/* Main 3-Column Operator Layout (responsive tabs on < lg screens) */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[225px_minmax(0,1fr)_315px] xl:grid-cols-[260px_minmax(0,1fr)_360px] 2xl:grid-cols-[276px_minmax(0,1fr)_390px]">
        {/* Left Column: Setlist */}
        <div
          className={`min-h-0 overflow-hidden lg:block ${
            mobilePane === 'setlist' ? 'block' : 'hidden'
          }`}
        >
          <SetlistSidebar
            songs={presentation.songs}
            selectedSongId={selectedSong?.id ?? null}
            liveSongId={liveBible ? null : (liveSong?.id ?? null)}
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

        {/* Center Column: Song Workspace OR Integrated Bible Workspace */}
        <div
          className={`min-h-0 overflow-hidden lg:block ${
            mobilePane === 'center' ? 'block' : 'hidden'
          }`}
        >
          {workspaceMode === 'bible' ? (
            <BibleWorkspace
              settings={bibleSettings}
              liveBible={liveBible}
              onUpdateSettings={handleUpdateBibleSettings}
              onProjectBible={handleProjectBible}
              onSendToSetlist={handleSendBibleToSetlist}
              onReturnToSetlistLive={handleReturnToSetlistLive}
              onNotify={showToast}
              stepVerseRef={bibleStepVerseRef}
              onOpenQuickSearch={() => setIsBibleQuickSearchOpen(true)}
              externalJumpRequest={bibleJumpRequest}
            />
          ) : (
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
              liveSongId={liveBible ? null : (liveSong?.id ?? null)}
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
          )}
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

      {/* Mobile & Tablet bottom pane switcher (hidden on desktop lg+) */}
      <nav
        aria-label="Alternar painéis no celular"
        className="grid h-13 sm:h-12 shrink-0 grid-cols-4 border-t border-[#232936] bg-[#11141B] lg:hidden"
      >
        <button
          type="button"
          data-testid="mobile-nav-setlist"
          onClick={() => setMobilePane('setlist')}
          aria-pressed={mobilePane === 'setlist'}
          className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium transition-colors ${
            mobilePane === 'setlist' ? 'text-white bg-[#1B2232]' : 'text-[#8E9BB0]'
          }`}
        >
          <ListMusic className="h-4 w-4" />
          <span>Setlist</span>
        </button>
        <button
          type="button"
          data-testid="mobile-nav-slides"
          onClick={() => {
            setWorkspaceMode('songs');
            setMobilePane('center');
          }}
          aria-pressed={mobilePane === 'center' && workspaceMode === 'songs'}
          className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium transition-colors ${
            mobilePane === 'center' && workspaceMode === 'songs'
              ? 'text-white bg-[#1B2232]'
              : 'text-[#8E9BB0]'
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
          <span>Slides</span>
        </button>
        <button
          type="button"
          data-testid="mobile-nav-bible"
          onClick={() => {
            setWorkspaceMode('bible');
            setMobilePane('center');
          }}
          aria-pressed={mobilePane === 'center' && workspaceMode === 'bible'}
          className={`relative flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium transition-colors ${
            mobilePane === 'center' && workspaceMode === 'bible'
              ? 'text-white bg-[#1B2232]'
              : 'text-[#8E9BB0]'
          }`}
        >
          <div className="relative">
            <BookOpen className="h-4 w-4" />
            {liveBible !== null && (
              <span
                aria-label="Bíblia no ar"
                className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-[#11141B]"
              />
            )}
          </div>
          <span>Bíblia</span>
        </button>
        <button
          type="button"
          data-testid="mobile-nav-inspector"
          onClick={() => setMobilePane('inspector')}
          aria-pressed={mobilePane === 'inspector'}
          className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-[10px] sm:text-xs font-medium transition-colors ${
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
          className={`fixed bottom-16 left-3 right-3 sm:left-auto sm:right-4 z-[70] flex sm:max-w-sm items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-xl lg:bottom-5 ${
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
          className="fixed inset-0 z-50 h-[100dvh] w-screen overflow-hidden bg-black cursor-none"
        >
          <ProjectionStage
            testId="local-fullscreen-stage"
            slideText={liveState.slideText}
            style={liveState.style}
            wordOverrides={liveState.wordOverrides}
            bible={liveState.bible}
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

      {/* PC <-> Phone Remote Control Pairing & Live Sync Modal */}
      <RemoteControlModal
        isOpen={isRemoteModalOpen}
        onClose={() => setIsRemoteModalOpen(false)}
        user={firebaseUser}
        authReady={authReady}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        activeSession={activeRemoteSession}
        members={remoteMembers}
        myActiveSessions={myActiveSessions}
        loadingSessions={loadingMySessions}
        isBusy={remoteBusy}
        errorText={remoteError}
        initialJoinCode={pendingUrlSessionCode}
        secondScreenConnected={secondScreenConnected}
        onOpenSecondScreen={handleOpenSecondScreen}
        onCreateSession={handleCreateRemoteSession}
        onJoinSession={handleJoinRemoteSession}
        onRefreshMySessions={refreshMyActiveSessions}
        onToggleAllowCollaborators={handleToggleAllowCollaborators}
        onRemoveMember={handleRemoveRemoteMember}
        onCloseSession={handleCloseRemoteSession}
        onLeaveSession={handleLeaveRemoteSession}
      />
      {/* Quick Guided Bible Search Modal (Testament -> Book -> Chapter -> Verse + Autocomplete) */}
      <BibleQuickSearchModal
        isOpen={isBibleQuickSearchOpen}
        translation={bibleSettings.translation}
        onClose={() => setIsBibleQuickSearchOpen(false)}
        onSelectPassage={(selection: QuickBibleSelection) => {
          setWorkspaceMode('bible');
          setMobilePane('center');

          const alreadyProjected = Boolean(selection.autoProject && selection.verseItem);
          if (alreadyProjected && selection.verseItem) {
            handleProjectBible(
              buildBibleProjectionPayload({
                book: selection.book,
                chapter: selection.chapter,
                verses: [selection.verseItem],
                settings: bibleSettings,
              }),
            );
            const tOpt = getBibleTranslationOption(bibleSettings.translation);
            showToast(
              `No ar: ${formatBibleReference(selection.book.name, selection.chapter, selection.verse, selection.verse, tOpt.shortLabel)}`,
            );
          }

          setBibleJumpRequest({
            id: Date.now(),
            bookId: selection.book.id,
            chapter: selection.chapter,
            verse: selection.verse,
            autoProject: selection.autoProject && !alreadyProjected,
          });
        }}
      />
    </div>
  );
}
