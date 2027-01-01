import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import type { LiveProjectionState } from '../types/presentation';
import { createInitialPresentation } from '../utils/defaultData';
import { loadGoogleFonts } from '../utils/googleFonts';
import { parseLyricsToSlides } from '../utils/slideParser';
import {
  LIVE_STATE_STORAGE_KEY,
  createProjectionChannel,
  loadLiveStateFromStorage,
  loadPresentationFromStorage,
} from '../utils/projectionSync';
import { parsePresentationJson } from '../utils/serialization';
import { collectSlideFonts, resolveEffectiveSlide } from '../utils/styleResolver';
import { ProjectionStage } from './ProjectionStage';

interface IdentifyBanner {
  label: string;
  resolution: string;
}

function getFallbackLiveState(): LiveProjectionState {
  const savedLive = loadLiveStateFromStorage();
  if (savedLive) {
    return {
      ...savedLive,
      styleMode: savedLive.styleMode ?? 'global',
      wordOverrides: savedLive.wordOverrides ?? {},
      usedFonts: savedLive.usedFonts ?? collectSlideFonts(savedLive.style, savedLive.wordOverrides ?? {}),
    };
  }

  const savedPresRaw = loadPresentationFromStorage();
  if (savedPresRaw) {
    const parsed = parsePresentationJson(savedPresRaw);
    if (parsed.ok && parsed.data.songs.length > 0) {
      const firstSong = parsed.data.songs[0];
      const slides = parseLyricsToSlides(firstSong.lyrics, firstSong.splitMode);
      const resolved = resolveEffectiveSlide(firstSong, parsed.data.globalStyle, 0);
      return {
        songId: firstSong.id,
        songTitle: firstSong.title,
        styleMode: firstSong.styleMode,
        slideIndex: 0,
        totalSlides: slides.length,
        slideText: slides[0] ?? '',
        style: resolved.style,
        wordOverrides: resolved.wordOverrides,
        usedFonts: collectSlideFonts(resolved.style, resolved.wordOverrides),
        isBlackout: false,
        isCleared: false,
        revision: 0,
      };
    }
  }

  const initial = createInitialPresentation();
  const firstSong = initial.songs[0];
  const slides = parseLyricsToSlides(firstSong.lyrics, firstSong.splitMode);
  const resolved = resolveEffectiveSlide(firstSong, initial.globalStyle, 0);
  return {
    songId: firstSong.id,
    songTitle: firstSong.title,
    styleMode: firstSong.styleMode,
    slideIndex: 0,
    totalSlides: slides.length,
    slideText: slides[0] ?? '',
    style: resolved.style,
    wordOverrides: resolved.wordOverrides,
    usedFonts: collectSlideFonts(resolved.style, resolved.wordOverrides),
    isBlackout: false,
    isCleared: false,
    revision: 0,
  };
}

export function ProjectionWindow() {
  const [liveState, setLiveState] = useState<LiveProjectionState>(() => getFallbackLiveState());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false,
  );
  const [showFullscreenHint, setShowFullscreenHint] = useState<boolean>(true);
  const [identifyBanner, setIdentifyBanner] = useState<IdentifyBanner | null>(null);

  const channelRef = useRef<ReturnType<typeof createProjectionChannel> | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const identifyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Dynamically load every Google Font required by the currently projected slide and its word overrides
  const usedFontsKey = (liveState.usedFonts ?? []).join('|');
  useEffect(() => {
    if (usedFontsKey) {
      loadGoogleFonts(usedFontsKey.split('|'));
    }
  }, [usedFontsKey]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {
        // Ignore browser fullscreen restriction if blocked
      });
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Auto-hide the floating fullscreen prompt so the projection output remains spotless
  const scheduleHintHide = useCallback(() => {
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => {
      setShowFullscreenHint(false);
    }, 4500);
  }, []);

  useEffect(() => {
    scheduleHintHide();
    const handleFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (fs) {
        setShowFullscreenHint(false);
      }
      channelRef.current?.post({
        type: 'PONG_RECEIVER',
        isFullscreen: fs,
      });
    };
    const handleMouseMove = () => {
      if (!document.fullscreenElement) {
        setShowFullscreenHint(true);
        scheduleHintHide();
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
      document.removeEventListener('fullscreenchange', handleFsChange);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [scheduleHintHide]);

  useEffect(() => {
    document.title = 'LuminaStage — Tela de Projeção';

    const channel = createProjectionChannel((message) => {
      if (message.type === 'SYNC_STATE') {
        setLiveState({
          ...message.payload,
          wordOverrides: message.payload.wordOverrides ?? {},
          usedFonts:
            message.payload.usedFonts ??
            collectSlideFonts(message.payload.style, message.payload.wordOverrides ?? {}),
        });
      } else if (message.type === 'PING_RECEIVER') {
        channel.post({
          type: 'PONG_RECEIVER',
          isFullscreen: Boolean(document.fullscreenElement),
        });
      } else if (message.type === 'IDENTIFY_SCREEN') {
        setIdentifyBanner({ label: message.label, resolution: message.resolution });
        if (identifyTimerRef.current) clearTimeout(identifyTimerRef.current);
        identifyTimerRef.current = setTimeout(() => {
          setIdentifyBanner(null);
        }, 2800);
      } else if (message.type === 'CLOSE_PROJECTION') {
        window.close();
      }
    });
    channelRef.current = channel;

    // Request current live state immediately from the operator window
    channel.post({
      type: 'PONG_RECEIVER',
      isFullscreen: Boolean(document.fullscreenElement),
    });
    channel.post({ type: 'REQUEST_STATE' });

    // Notify operator when this projection window closes
    const handleBeforeUnload = () => {
      channel.post({ type: 'RECEIVER_CLOSED' });
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    // Storage event fallback if BroadcastChannel is unavailable
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LIVE_STATE_STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as LiveProjectionState;
          setLiveState({
            ...parsed,
            wordOverrides: parsed.wordOverrides ?? {},
            usedFonts:
              parsed.usedFonts ?? collectSlideFonts(parsed.style, parsed.wordOverrides ?? {}),
          });
        } catch {
          // ignore malformed sync
        }
      }
    };
    window.addEventListener('storage', handleStorage);

    // Forward live keyboard shortcuts from the projection window back to the operator
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (
        e.key === 'ArrowRight' ||
        e.key === 'ArrowDown' ||
        e.key === ' ' ||
        e.key === 'PageDown' ||
        e.key === 'Enter'
      ) {
        e.preventDefault();
        channel.post({ type: 'REMOTE_COMMAND', command: 'NEXT' });
      } else if (
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowUp' ||
        e.key === 'PageUp' ||
        e.key === 'Backspace'
      ) {
        e.preventDefault();
        channel.post({ type: 'REMOTE_COMMAND', command: 'PREV' });
      } else if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        channel.post({ type: 'REMOTE_COMMAND', command: 'TOGGLE_BLACKOUT' });
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        channel.post({ type: 'REMOTE_COMMAND', command: 'TOGGLE_CLEAR' });
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      if (identifyTimerRef.current) clearTimeout(identifyTimerRef.current);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('keydown', handleKeyDown);
      channel.close();
    };
  }, [toggleFullscreen]);

  const isTransparentObs =
    liveState.bible?.layout === 'lower-third' && liveState.bible?.obsBackground === 'transparent';

  useEffect(() => {
    if (isTransparentObs) {
      document.documentElement.style.background = 'transparent';
      document.body.style.background = 'transparent';
    } else {
      document.documentElement.style.background = '#000000';
      document.body.style.background = '#000000';
    }
  }, [isTransparentObs]);

  return (
    <main
      onDoubleClick={toggleFullscreen}
      aria-label="Tela de projeção limpa"
      className={`fixed inset-0 h-screen w-screen overflow-hidden ${
        isTransparentObs ? 'bg-transparent' : 'bg-black'
      } ${isFullscreen || !showFullscreenHint ? 'cursor-none' : 'cursor-default'}`}
    >
      <ProjectionStage
        testId="projection-window-stage"
        slideText={liveState.slideText}
        style={liveState.style}
        wordOverrides={liveState.wordOverrides}
        bible={liveState.bible}
        isBlackout={liveState.isBlackout}
        isCleared={liveState.isCleared}
        revision={liveState.revision}
        className="h-full w-full"
      />

      {/* Temporary Screen Identification Overlay (Windows / PowerPoint "Identificar Telas") */}
      {identifyBanner && (
        <div
          data-testid="projection-identify-banner"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/70"
        >
          <div className="rounded-2xl border-2 border-blue-400 bg-[#0B1220]/95 px-10 py-7 text-center shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-[0.22em] text-blue-400">
              Tela de Projeção (Telão)
            </div>
            <div className="mt-2 text-3xl font-bold text-white">{identifyBanner.label}</div>
            <div className="mt-1 font-mono-tabular text-sm text-[#94A3B8]">
              {identifyBanner.resolution}
            </div>
          </div>
        </div>
      )}

      {/* Auto-hiding Fullscreen Prompt (hidden permanently while in fullscreen) */}
      {!isFullscreen && showFullscreenHint && (
        <button
          type="button"
          onClick={toggleFullscreen}
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-lg border border-white/20 bg-black/75 px-3.5 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md transition-colors hover:bg-blue-600"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          <span>Tela Cheia (F ou duplo clique)</span>
        </button>
      )}
    </main>
  );
}
