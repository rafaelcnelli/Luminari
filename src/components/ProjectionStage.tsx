import { useEffect, useRef, useState } from 'react';
import type {
  BibleProjectionPayload,
  KineticConfig,
  KineticEasing,
  SlideStyle,
  TransitionEffect,
  WordOverride,
} from '../types/presentation';
import { BIBLE_THEMES } from '../utils/bibleData';
import { createDefaultKineticConfig } from '../utils/defaultData';
import { loadGoogleFonts } from '../utils/googleFonts';
import {
  buildKineticLines,
  computeStaggerDelayMs,
  computeTotalExitDurationMs,
  stripHighlightMarkers,
  type KineticLine,
  type KineticWordToken,
} from '../utils/kineticParser';
import { collectSlideFonts, hasNonEmptyWordOverride } from '../utils/styleResolver';
import { StageBackground } from './StageBackground';

interface ProjectionStageProps {
  slideText: string;
  style: SlideStyle;
  wordOverrides?: Record<number, WordOverride>;
  bible?: BibleProjectionPayload | null;
  showTransparentCheckerboard?: boolean;
  isBlackout?: boolean;
  isCleared?: boolean;
  revision?: number;
  disableTransitions?: boolean;
  disableBackgroundAnimation?: boolean;
  className?: string;
  testId?: string;
}

interface RenderLayer {
  id: number;
  text: string;
  effect: TransitionEffect;
  durationMs: number;
  style: SlideStyle;
  kinetic: KineticConfig;
  wordOverrides: Record<number, WordOverride>;
  bible?: BibleProjectionPayload | null;
}

const EMPTY_WORD_OVERRIDES: Record<number, WordOverride> = {};

function getEasingCurve(easing: KineticEasing): string {
  switch (easing) {
    case 'bouncy':
      return 'cubic-bezier(0.34, 1.48, 0.64, 1)';
    case 'cinematic':
      return 'cubic-bezier(0.22, 1, 0.36, 1)';
    case 'snappy':
      return 'cubic-bezier(0.2, 0.9, 0.3, 1)';
    case 'smooth':
    default:
      return 'cubic-bezier(0.16, 1, 0.3, 1)';
  }
}

function getEnterAnimationName(effect: TransitionEffect, lineIndex = 0): string | undefined {
  switch (effect) {
    case 'fade':
      return 'stage-fade-in';
    case 'cross-fade':
      return 'stage-cross-fade-in';
    case 'slide-up':
      return 'stage-slide-up-in';
    case 'slide-up-mask':
      return 'stage-slide-up-mask-in';
    case 'slide-left':
      return 'stage-slide-left-in';
    case 'zoom-in':
      return 'stage-zoom-in-enter';
    case 'zoom-out':
      return 'stage-zoom-out-enter';
    case 'blur':
      return 'stage-blur-in';
    case 'blur-tracking-in':
      return 'stage-blur-tracking-in';
    case 'float-up-fade':
      return 'stage-slide-up-in';
    case 'pop-bounce':
      return 'stage-pop-bounce-in';
    case 'mask-reveal':
      return 'stage-mask-reveal-in';
    case 'wipe-block':
      return 'stage-wipe-block-in';
    case 'scale-y-out':
      return 'stage-zoom-in-enter';
    case 'rotate-in':
      return 'stage-rotate-in-enter';
    case 'split-sides':
      return lineIndex % 2 === 0 ? 'stage-slide-right-in' : 'stage-slide-left-in';
    case 'slam-in':
      return 'stage-slam-in';
    case 'expand-fade':
      return 'stage-zoom-out-enter';
    case 'typewriter':
      return 'stage-typewriter-in';
    case 'scroll-up-cut':
      return 'stage-slide-up-in';
    case 'flicker-on':
    case 'crt-off':
      return 'stage-flicker-on-in';
    case 'none':
    default:
      return undefined;
  }
}

function getExitAnimationName(effect: TransitionEffect, lineIndex = 0): string | undefined {
  switch (effect) {
    case 'fade':
      return 'stage-fade-out';
    case 'cross-fade':
      return 'stage-cross-fade-out';
    case 'slide-up':
      return 'stage-slide-up-out';
    case 'slide-up-mask':
      return 'stage-slide-up-mask-out';
    case 'slide-left':
      return 'stage-slide-left-out';
    case 'zoom-in':
      return 'stage-zoom-in-exit';
    case 'zoom-out':
      return 'stage-zoom-out-exit';
    case 'blur':
    case 'blur-tracking-in':
      return 'stage-blur-out';
    case 'float-up-fade':
      return 'stage-float-up-fade-out';
    case 'pop-bounce':
      return 'stage-pop-bounce-out';
    case 'mask-reveal':
      return 'stage-mask-reveal-out';
    case 'wipe-block':
    case 'scale-y-out':
      return 'stage-scale-y-out';
    case 'rotate-in':
      return 'stage-rotate-in-exit';
    case 'split-sides':
      return lineIndex % 2 === 0 ? 'stage-slide-left-out' : 'stage-slide-right-out';
    case 'slam-in':
    case 'expand-fade':
      return 'stage-expand-fade-out';
    case 'typewriter':
      return 'stage-fade-out';
    case 'scroll-up-cut':
      return 'stage-scroll-up-cut-out';
    case 'flicker-on':
    case 'crt-off':
      return 'stage-crt-off-out';
    case 'none':
    default:
      return undefined;
  }
}

export function buildStageTextShadow(style: SlideStyle): string | undefined {
  if (style.kinetic?.visualStyle === 'neon-glow') {
    return '0 0 0.25cqw #FFFFFF, 0 0 0.75cqw #00F0FF, 0 0 1.65cqw #00F0FF, 0 0 2.65cqw #FF00AA';
  }
  if (!style.textShadow) return undefined;
  const k = style.textShadowIntensity;
  const blur1 = (0.35 * k).toFixed(2);
  const offsetY = (0.16 * k).toFixed(2);
  const blur2 = (0.85 * k).toFixed(2);
  return `0 ${offsetY}cqw ${blur1}cqw rgba(0, 0, 0, 0.78), 0 0 ${blur2}cqw rgba(0, 0, 0, 0.55)`;
}

export function buildPosterBarStyle(kinetic: KineticConfig): React.CSSProperties | undefined {
  if (kinetic.visualStyle !== 'poster-bars') return undefined;
  if (kinetic.barBgColor) {
    return {
      backgroundColor: kinetic.barBgColor,
      padding: '0.07em 0.34em',
      display: 'inline-block',
    };
  }
  return {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    border: '0.12cqw solid currentColor',
    padding: '0.07em 0.34em',
    display: 'inline-block',
  };
}

export function buildWordVisualStyle(
  word: KineticWordToken,
  isHeroLine: boolean,
  style: SlideStyle,
  kinetic: KineticConfig,
  override?: WordOverride,
  isEditorialLastWord = false,
): React.CSSProperties {
  let tokenStyle: React.CSSProperties = {};

  if (isEditorialLastWord && kinetic.visualStyle === 'editorial-italic') {
    tokenStyle = {
      fontFamily: `"${kinetic.accentFontFamily || 'Instrument Serif'}", Georgia, serif`,
      fontStyle: 'italic',
      fontWeight: 400,
      fontSize: `${kinetic.accentScale.toFixed(2)}em`,
      color: kinetic.accentColor || style.textColor,
      letterSpacing: '0.01em',
    };
  } else if (word.highlighted) {
    tokenStyle = {
      fontFamily: `"${kinetic.accentFontFamily}", "${style.fontFamily}", sans-serif`,
      color: kinetic.accentColor,
      fontSize: `${kinetic.accentScale.toFixed(2)}em`,
      lineHeight: isHeroLine ? 0.98 : 1.08,
      fontWeight: 700,
    };
  }

  if (!override) return tokenStyle;

  if (override.fontFamily) {
    tokenStyle.fontFamily = `"${override.fontFamily}", "${style.fontFamily}", sans-serif`;
  }
  if (override.fontScale !== undefined && Math.abs(override.fontScale - 1) > 0.001) {
    const baseScale =
      word.highlighted || (isEditorialLastWord && kinetic.visualStyle === 'editorial-italic')
        ? kinetic.accentScale
        : 1;
    tokenStyle.fontSize = `${(baseScale * override.fontScale).toFixed(3)}em`;
  }
  if (override.color) {
    tokenStyle.color = override.color;
  }
  if (override.bold !== undefined) {
    tokenStyle.fontWeight = override.bold ? 700 : 400;
  }
  if (override.italic !== undefined) {
    tokenStyle.fontStyle = override.italic ? 'italic' : 'normal';
  }
  if (override.uppercase !== undefined) {
    tokenStyle.textTransform = override.uppercase ? 'uppercase' : 'none';
  }
  if (override.highlightBg) {
    tokenStyle.backgroundColor = override.highlightBg;
    tokenStyle.padding = '0.04em 0.18em';
    tokenStyle.borderRadius = '0.12em';
  }
  if (override.rotationDeg !== undefined && override.rotationDeg !== 0) {
    tokenStyle.transform = `rotate(${override.rotationDeg}deg)`;
  }

  return tokenStyle;
}

export function buildWordPositionStyle(override?: WordOverride): React.CSSProperties | undefined {
  if (!override) return undefined;
  const x = override.offsetX ?? 0;
  const y = override.offsetY ?? 0;
  if (x === 0 && y === 0) return undefined;
  return {
    position: 'relative',
    left: `${x}cqw`,
    top: `${(y * 0.5625).toFixed(3)}cqw`,
    zIndex: 5,
  };
}

export function ProjectionStage({
  slideText,
  style,
  wordOverrides = EMPTY_WORD_OVERRIDES,
  bible = null,
  showTransparentCheckerboard = false,
  isBlackout = false,
  isCleared = false,
  revision = 0,
  disableTransitions = false,
  disableBackgroundAnimation = false,
  className = '',
  testId,
}: ProjectionStageProps) {
  const kinetic = style.kinetic ?? createDefaultKineticConfig();

  // Dynamically load every Google Font referenced by base style, kinetic accent, words, and Bible mode
  const slideFonts = collectSlideFonts(style, wordOverrides);
  const allFonts = bible
    ? Array.from(new Set([...slideFonts, bible.fontFamily, 'Montserrat']))
    : slideFonts;
  const fontsKey = allFonts.join('|');
  useEffect(() => {
    if (fontsKey) {
      loadGoogleFonts(fontsKey.split('|'));
    }
  }, [fontsKey]);

  const effectiveBible = isCleared ? null : bible;
  const effectiveText = isCleared
    ? ''
    : effectiveBible
      ? `${effectiveBible.reference}\n${effectiveBible.verses.map((v) => v.text).join(' ')}`
      : slideText;

  const seqRef = useRef(1);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isExitingRef = useRef(false);
  const pendingEnterRef = useRef<RenderLayer | null>(null);
  const prevStateRef = useRef<{
    text: string;
    revision: number;
    style: SlideStyle;
    kinetic: KineticConfig;
    wordOverrides: Record<number, WordOverride>;
    bible: BibleProjectionPayload | null;
  }>({
    text: effectiveText,
    revision,
    style,
    kinetic,
    wordOverrides,
    bible: effectiveBible,
  });

  const [activeLayer, setActiveLayer] = useState<RenderLayer | null>(() => ({
    id: 1,
    text: effectiveText,
    effect: 'none',
    durationMs: style.transitionDurationMs,
    style,
    kinetic,
    wordOverrides,
    bible: effectiveBible,
  }));
  const [exitingLayer, setExitingLayer] = useState<RenderLayer | null>(null);

  // Clean up any pending exit timer only when the stage unmounts
  useEffect(() => {
    return () => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const prev = prevStateRef.current;
    const textChanged = prev.text !== effectiveText;
    const revisionChanged = prev.revision !== revision;
    const bibleIdentityPrev = prev.bible
      ? `${prev.bible.reference}|${prev.bible.layout}`
      : '';
    const bibleIdentityNext = effectiveBible
      ? `${effectiveBible.reference}|${effectiveBible.layout}`
      : '';
    const bibleChanged = bibleIdentityPrev !== bibleIdentityNext;

    if (!textChanged && !revisionChanged && !bibleChanged) {
      // Keep refs fresh for style/word/Bible theme tweaks on the current slide
      prevStateRef.current = {
        text: effectiveText,
        revision,
        style,
        kinetic,
        wordOverrides,
        bible: effectiveBible,
      };
      return;
    }

    const prevText = prev.text;
    const prevStyle = prev.style;
    const prevKinetic = prev.kinetic;
    const prevWordOverrides = prev.wordOverrides;
    const prevBible = prev.bible;
    prevStateRef.current = {
      text: effectiveText,
      revision,
      style,
      kinetic,
      wordOverrides,
      bible: effectiveBible,
    };

    const waitForExit = style.waitForExitBeforeEnter !== false;

    seqRef.current += 1;
    const nextLayer: RenderLayer = {
      id: seqRef.current,
      text: effectiveText,
      effect: effectiveText && !disableTransitions ? (effectiveBible ? 'fade' : style.enterEffect) : 'none',
      durationMs: effectiveBible ? 360 : style.transitionDurationMs,
      style,
      kinetic,
      wordOverrides,
      bible: effectiveBible,
    };

    if (disableTransitions) {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      isExitingRef.current = false;
      pendingEnterRef.current = null;
      setExitingLayer(null);
      setActiveLayer(nextLayer);
      return;
    }

    const activeExitEffect: TransitionEffect = prevBible ? 'fade' : prevStyle.exitEffect;
    const prevHasWordOverrides = Object.values(prevWordOverrides).some((w) =>
      hasNonEmptyWordOverride(w),
    );
    const totalExitMs = prevBible
      ? prevText
        ? 280
        : 0
      : computeTotalExitDurationMs(
          prevText,
          prevStyle.transitionDurationMs,
          prevKinetic,
          activeExitEffect,
          prevHasWordOverrides,
        );

    // Sequential mode: wait until the previous slide has completely exited before entering the next
    if (waitForExit && totalExitMs > 0) {
      pendingEnterRef.current = nextLayer;

      // If an exit is already playing (rapid navigation), just update the queued next slide
      if (isExitingRef.current && exitTimerRef.current) {
        return;
      }

      isExitingRef.current = true;
      const exitId = seqRef.current - 1;
      setExitingLayer({
        id: exitId,
        text: prevText,
        effect: activeExitEffect,
        durationMs: prevBible ? 280 : prevStyle.transitionDurationMs,
        style: prevStyle,
        kinetic: prevKinetic,
        wordOverrides: prevWordOverrides,
        bible: prevBible,
      });
      setActiveLayer(null);

      exitTimerRef.current = setTimeout(() => {
        exitTimerRef.current = null;
        isExitingRef.current = false;
        const queued = pendingEnterRef.current;
        pendingEnterRef.current = null;
        setExitingLayer(null);
        if (queued) {
          setActiveLayer(queued);
        }
      }, totalExitMs + 30);
      return;
    }

    // Simultaneous mode (or no previous text / exitEffect === 'none')
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    isExitingRef.current = false;
    pendingEnterRef.current = null;

    if (totalExitMs > 0) {
      const exitId = seqRef.current - 1;
      setExitingLayer({
        id: exitId,
        text: prevText,
        effect: activeExitEffect,
        durationMs: prevBible ? 280 : prevStyle.transitionDurationMs,
        style: prevStyle,
        kinetic: prevKinetic,
        wordOverrides: prevWordOverrides,
        bible: prevBible,
      });
      exitTimerRef.current = setTimeout(() => {
        exitTimerRef.current = null;
        setExitingLayer((curr) => (curr && curr.id === exitId ? null : curr));
      }, totalExitMs + 60);
    } else {
      setExitingLayer(null);
    }

    setActiveLayer(nextLayer);
  }, [
    effectiveText,
    effectiveBible,
    revision,
    disableTransitions,
    style,
    kinetic,
    wordOverrides,
  ]);

  const buildTypographyStyle = (targetStyle: SlideStyle, targetKinetic: KineticConfig): React.CSSProperties => ({
    fontFamily: `"${targetStyle.fontFamily}", "Plus Jakarta Sans", sans-serif`,
    fontSize: `${targetStyle.fontSizeVw}cqw`,
    fontWeight: targetStyle.fontWeight,
    color: targetStyle.textColor,
    textTransform: targetStyle.uppercase ? 'uppercase' : 'none',
    lineHeight: targetKinetic.lineHeight ?? 1.24,
    letterSpacing: targetStyle.uppercase ? '0.03em' : '0.005em',
    textShadow: buildStageTextShadow(targetStyle),
    WebkitTextStroke: targetStyle.textStroke
      ? `${(targetStyle.textStrokeWidth * 0.08).toFixed(3)}cqw ${targetStyle.textStrokeColor}`
      : undefined,
    paintOrder: targetStyle.textStroke ? 'stroke fill' : undefined,
    wordBreak: 'break-word',
  });

  const getLineLayoutStyle = (
    line: KineticLine,
    totalLines: number,
    targetKinetic: KineticConfig,
  ): React.CSSProperties => {
    const mode = targetKinetic.layoutMode;
    if (mode === 'stepped') {
      const offsetPercent = line.lineIndex % 2 === 0 ? -9 : 9;
      return {
        transform: `translate3d(${offsetPercent}%, 0, 0)`,
        textAlign: line.lineIndex % 2 === 0 ? 'left' : 'right',
        width: '86%',
      };
    }
    if (mode === 'alternating') {
      return {
        textAlign: line.lineIndex % 2 === 0 ? 'left' : 'right',
        width: '100%',
      };
    }
    if (mode === 'progressive' && totalLines > 1) {
      const isPrimary = line.lineIndex === totalLines - 1;
      return {
        opacity: isPrimary ? 1 : 0.78,
        transform: isPrimary ? 'scale3d(1.06, 1.06, 1)' : 'scale3d(0.92, 0.92, 1)',
      };
    }
    if (mode === 'hero-top' && line.isHeroLine) {
      return {
        marginBottom: '0.06em',
      };
    }
    return {};
  };

  const getJustifyClass = (targetStyle: SlideStyle) =>
    targetStyle.textAlign === 'left'
      ? 'items-start text-left'
      : targetStyle.textAlign === 'right'
        ? 'items-end text-right'
        : 'items-center text-center';

  const renderKineticLayer = (layer: RenderLayer, phase: 'enter' | 'exit') => {
    if (!layer.text) return null;

    const layerStyle = phase === 'enter' ? style : layer.style;
    const layerKinetic = phase === 'enter' ? kinetic : layer.kinetic;
    const layerWordOverrides = phase === 'enter' ? wordOverrides : layer.wordOverrides;
    const layerJustifyClass = getJustifyClass(layerStyle);
    const lines = buildKineticLines(layer.text, layerKinetic.layoutMode);
    if (lines.length === 0) return null;

    const easingCss = getEasingCurve(layerKinetic.easing);
    const visualStyle = layerKinetic.visualStyle ?? 'none';

    // Block-level whole-slide exits (scroll-up-cut & crt-off) always animate the entire block cleanly
    const isWholeBlockExit =
      phase === 'exit' &&
      !disableTransitions &&
      (layer.effect === 'scroll-up-cut' || layer.effect === 'crt-off');

    const granularity = disableTransitions
      ? 'block'
      : isWholeBlockExit
        ? 'block'
        : layerKinetic.granularity;

    const hasWordOverrides = Object.values(layerWordOverrides).some((w) =>
      hasNonEmptyWordOverride(w),
    );
    const hasCustomEnterDelays =
      phase === 'enter' &&
      !disableTransitions &&
      layer.effect !== 'none' &&
      Object.values(layerWordOverrides).some((w) => (w?.enterDelayMs ?? 0) > 0);

    const usePerWordAnimation =
      granularity === 'word' || (granularity === 'block' && hasCustomEnterDelays);

    const blockAnimName =
      granularity === 'block' && !usePerWordAnimation
        ? phase === 'enter'
          ? getEnterAnimationName(layer.effect, 0)
          : getExitAnimationName(layer.effect, 0)
        : undefined;

    const posterBarStyle = buildPosterBarStyle(layerKinetic);
    const isSlideUpMask = phase === 'enter' && !disableTransitions && layer.effect === 'slide-up-mask';
    const echoStrokeColor = layerKinetic.echoStrokeColor || layerStyle.textColor;

    return (
      <div
        key={`${phase}-${layer.id}`}
        data-stage-phase={phase}
        className={`absolute inset-0 flex flex-col justify-center px-[7cqw] py-[5cqw] ${layerJustifyClass}`}
        style={
          blockAnimName
            ? {
                animationName: blockAnimName,
                animationDuration: `${layer.durationMs}ms`,
                animationTimingFunction: easingCss,
                animationFillMode: 'both',
              }
            : undefined
        }
      >
        <div
          className={`flex w-full max-w-full flex-col select-none ${layerJustifyClass}`}
          style={{
            ...buildTypographyStyle(layerStyle, layerKinetic),
            gap: `${layerKinetic.lineGapEm}em`,
          }}
        >
          {lines.map((line, lineArrIdx) => {
            const isLastLine = lineArrIdx === lines.length - 1;
            const lineAnimName =
              granularity === 'line'
                ? phase === 'enter'
                  ? getEnterAnimationName(layer.effect, line.lineIndex)
                  : getExitAnimationName(layer.effect, line.lineIndex)
                : undefined;

            const lineDelayMs =
              granularity === 'line'
                ? computeStaggerDelayMs(
                    line.lineIndex,
                    'line',
                    phase === 'exit' ? Math.min(layerKinetic.staggerMs, 60) : layerKinetic.staggerMs,
                  )
                : 0;

            const flexJustify =
              layerKinetic.layoutMode === 'stepped' || layerKinetic.layoutMode === 'alternating'
                ? line.lineIndex % 2 === 0
                  ? 'justify-start'
                  : 'justify-end'
                : layerStyle.textAlign === 'left'
                  ? 'justify-start'
                  : layerStyle.textAlign === 'right'
                    ? 'justify-end'
                    : 'justify-center';

            const plainEchoText = stripHighlightMarkers(line.rawText);
            const echoExitAnim =
              phase === 'exit' &&
              !disableTransitions &&
              layer.effect !== 'none' &&
              !blockAnimName &&
              !lineAnimName
                ? getExitAnimationName(layer.effect, line.lineIndex)
                : undefined;

            const lineContent = (
              <span
                className="relative inline-block max-w-full"
                style={{
                  ...posterBarStyle,
                  ...(lineAnimName
                    ? {
                        animationName: lineAnimName,
                        animationDuration: `${layer.durationMs}ms`,
                        animationDelay: `${lineDelayMs}ms`,
                        animationTimingFunction: easingCss,
                        animationFillMode: 'both',
                      }
                    : undefined),
                }}
              >
                {/* 8. Eco de Palco: Dual outline-only echo copies above & below the solid phrase */}
                {visualStyle === 'stage-echo' && plainEchoText && (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 select-none"
                      style={{
                        color: 'transparent',
                        WebkitTextStroke: `0.11cqw ${echoStrokeColor}`,
                        textShadow: 'none',
                        opacity: 0.34,
                        transform: 'translate3d(0, -34%, 0)',
                        ...(phase === 'enter' && !disableTransitions && layer.effect !== 'none'
                          ? {
                              animationName: 'stage-echo-top-in',
                              animationDuration: `${Math.round(layer.durationMs * 1.1)}ms`,
                              animationDelay: `${lineDelayMs}ms`,
                              animationTimingFunction: easingCss,
                              animationFillMode: 'both',
                            }
                          : echoExitAnim
                            ? {
                                animationName: echoExitAnim,
                                animationDuration: `${layer.durationMs}ms`,
                                animationDelay: `${lineDelayMs}ms`,
                                animationTimingFunction: easingCss,
                                animationFillMode: 'both',
                              }
                            : undefined),
                      }}
                    >
                      {plainEchoText}
                    </span>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 select-none"
                      style={{
                        color: 'transparent',
                        WebkitTextStroke: `0.11cqw ${echoStrokeColor}`,
                        textShadow: 'none',
                        opacity: 0.34,
                        transform: 'translate3d(0, 34%, 0)',
                        ...(phase === 'enter' && !disableTransitions && layer.effect !== 'none'
                          ? {
                              animationName: 'stage-echo-bottom-in',
                              animationDuration: `${Math.round(layer.durationMs * 1.1)}ms`,
                              animationDelay: `${lineDelayMs}ms`,
                              animationTimingFunction: easingCss,
                              animationFillMode: 'both',
                            }
                          : echoExitAnim
                            ? {
                                animationName: echoExitAnim,
                                animationDuration: `${layer.durationMs}ms`,
                                animationDelay: `${lineDelayMs}ms`,
                                animationTimingFunction: easingCss,
                                animationFillMode: 'both',
                              }
                            : undefined),
                      }}
                    >
                      {plainEchoText}
                    </span>
                  </>
                )}

                <span className="relative z-10 inline-block max-w-full">
                  {granularity === 'char' && !hasWordOverrides ? (
                    <span className="inline">
                      {line.chars.map((chToken, i) => {
                        if (chToken.char === ' ') {
                          return <span key={`c-${i}`}> </span>;
                        }
                        const charAnim =
                          phase === 'enter'
                            ? getEnterAnimationName(layer.effect, line.lineIndex)
                            : getExitAnimationName(layer.effect, line.lineIndex);
                        const charDelay = computeStaggerDelayMs(
                          chToken.index,
                          'char',
                          phase === 'exit' ? 18 : layerKinetic.staggerMs,
                        );

                        return (
                          <span
                            key={`c-${i}`}
                            className="inline-block"
                            style={{
                              ...(chToken.highlighted
                                  ? {
                                    fontFamily: `"${layerKinetic.accentFontFamily}", "${layerStyle.fontFamily}", sans-serif`,
                                    color: layerKinetic.accentColor,
                                    fontSize: `${layerKinetic.accentScale.toFixed(2)}em`,
                                    lineHeight: line.isHeroLine ? 0.98 : 1.08,
                                    fontWeight: 700,
                                  }
                                : undefined),
                              ...(charAnim
                                ? {
                                    animationName: charAnim,
                                    animationDuration: `${layer.durationMs}ms`,
                                    animationDelay: `${charDelay}ms`,
                                    animationTimingFunction: easingCss,
                                    animationFillMode: 'both',
                                  }
                                : undefined),
                            }}
                          >
                            {chToken.char}
                          </span>
                        );
                      })}
                      {/* 9. Crônica Typewriter: Blinking rectangular cursor at end of last visible line */}
                      {visualStyle === 'typewriter-cursor' && isLastLine && phase === 'enter' && (
                        <span
                          aria-hidden="true"
                          data-testid="typewriter-cursor"
                          className="ml-[0.14em] inline-block bg-current align-baseline animate-typewriter-cursor"
                          style={{
                            width: '0.52em',
                            height: '0.9em',
                            transform: 'translateY(0.1em)',
                          }}
                        />
                      )}
                    </span>
                  ) : (
                    // Word-level rendering supports kinetic word animations, editorial last-word italic, and per-word overrides
                    <span
                      className={`inline-flex flex-wrap items-baseline gap-x-[0.28em] ${flexJustify}`}
                    >
                      {line.words.map((word, wArrIdx) => {
                        const isEditorialLastWord =
                          visualStyle === 'editorial-italic' &&
                          line.words.length > 0 &&
                          wArrIdx === line.words.length - 1;
                        const override = layerWordOverrides[word.index];
                        const posStyle = buildWordPositionStyle(override);
                        const visualWordStyle = buildWordVisualStyle(
                          word,
                          line.isHeroLine,
                          layerStyle,
                          layerKinetic,
                          override,
                          isEditorialLastWord,
                        );

                        const shouldAnimateWord =
                          !disableTransitions &&
                          layer.effect !== 'none' &&
                          (usePerWordAnimation ||
                            granularity === 'char' ||
                            (phase === 'enter' && (override?.enterDelayMs ?? 0) > 0));

                        const wordAnim = shouldAnimateWord
                          ? phase === 'enter'
                            ? getEnterAnimationName(layer.effect, line.lineIndex)
                            : getExitAnimationName(layer.effect, line.lineIndex)
                          : undefined;

                        const computedDelay =
                          phase === 'enter' && override?.enterDelayMs !== undefined
                            ? override.enterDelayMs
                            : granularity === 'word' || granularity === 'char'
                              ? computeStaggerDelayMs(
                                  word.index,
                                  'word',
                                  phase === 'exit'
                                    ? Math.min(layerKinetic.staggerMs, 35)
                                    : layerKinetic.staggerMs,
                                )
                              : 0;

                        const animatedToken = (
                          <span
                            className="inline-block"
                            style={
                              wordAnim
                                ? {
                                    animationName: wordAnim,
                                    animationDuration: `${layer.durationMs}ms`,
                                    animationDelay: `${computedDelay}ms`,
                                    animationTimingFunction: easingCss,
                                    animationFillMode: 'both',
                                  }
                                : undefined
                            }
                          >
                            <span className="inline-block" style={visualWordStyle}>
                              {word.text}
                            </span>
                          </span>
                        );

                        return (
                          <span
                            key={`w-${word.index}`}
                            data-word-index={word.index}
                            className="inline-block"
                            style={posStyle}
                          >
                            {isSlideUpMask ? (
                              <span className="inline-block overflow-hidden align-bottom py-[0.06em]">
                                {animatedToken}
                              </span>
                            ) : (
                              animatedToken
                            )}
                          </span>
                        );
                      })}
                      {visualStyle === 'typewriter-cursor' && isLastLine && phase === 'enter' && (
                        <span
                          aria-hidden="true"
                          data-testid="typewriter-cursor"
                          className="ml-[0.08em] inline-block bg-current align-baseline animate-typewriter-cursor"
                          style={{
                            width: '0.52em',
                            height: '0.9em',
                            transform: 'translateY(0.1em)',
                          }}
                        />
                      )}
                    </span>
                  )}
                </span>
              </span>
            );

            return (
              <div
                key={`line-${line.lineIndex}`}
                className="max-w-full text-balance"
                style={getLineLayoutStyle(line, lines.length, layerKinetic)}
              >
                {lineContent}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderBibleLayer = (layer: RenderLayer, phase: 'enter' | 'exit') => {
    const payload = phase === 'enter' ? (effectiveBible ?? layer.bible) : layer.bible;
    if (!payload || payload.verses.length === 0) return null;

    const theme = BIBLE_THEMES[payload.theme] ?? BIBLE_THEMES['classic-midnight'];
    const totalChars = payload.verses.reduce((sum, v) => sum + v.text.length, 0);
    const animName =
      !disableTransitions && layer.effect !== 'none'
        ? phase === 'enter'
          ? payload.layout === 'lower-third'
            ? 'stage-slide-up-in'
            : 'stage-fade-in'
          : 'stage-fade-out'
        : undefined;

    const animStyle: React.CSSProperties | undefined = animName
      ? {
          animationName: animName,
          animationDuration: `${layer.durationMs}ms`,
          animationTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
          animationFillMode: 'both',
        }
      : undefined;

    if (payload.layout === 'lower-third') {
      const baseCqw =
        totalChars <= 125 ? 2.45 : totalChars <= 230 ? 2.12 : totalChars <= 340 ? 1.85 : 1.62;
      const verseFontCqw = (baseCqw * payload.fontScale).toFixed(2);

      return (
        <div
          key={`bible-${phase}-${layer.id}`}
          data-stage-phase={phase}
          data-bible-layout="lower-third"
          className="absolute inset-0 flex flex-col justify-end px-[4.2cqw] pb-[4.2cqw]"
          style={animStyle}
        >
          <div
            className="w-full overflow-hidden rounded-[1.1cqw] backdrop-blur-md"
            style={{
              backgroundColor: theme.lowerThirdBg,
              border: `0.12cqw solid ${theme.lowerThirdBorder}`,
              boxShadow: '0 1.4cqw 3.4cqw rgba(0, 0, 0, 0.55)',
            }}
          >
            <div className="flex items-stretch">
              <div
                aria-hidden="true"
                className="w-[0.55cqw] shrink-0"
                style={{ backgroundColor: theme.accentColor }}
              />
              <div className="flex-1 px-[2.4cqw] py-[1.7cqw]">
                <div className="mb-[0.65cqw] flex items-center gap-[1cqw]">
                  <span
                    className="font-bold uppercase tracking-[0.14em]"
                    style={{
                      fontFamily: '"Montserrat", "Plus Jakarta Sans", sans-serif',
                      fontSize: '1.38cqw',
                      color: theme.accentColor,
                    }}
                  >
                    {payload.reference}
                  </span>
                </div>
                <p
                  className="leading-[1.35] text-pretty"
                  style={{
                    fontFamily: `"${payload.fontFamily}", Georgia, serif`,
                    fontSize: `${verseFontCqw}cqw`,
                    color: theme.textColor,
                    textShadow: '0 0.12cqw 0.35cqw rgba(0, 0, 0, 0.45)',
                  }}
                >
                  {payload.verses.map((v, idx) => (
                    <span key={v.verse}>
                      {idx > 0 ? ' ' : ''}
                      {payload.showVerseNumbers && payload.verses.length > 1 && (
                        <sup
                          className="mr-[0.28em] font-semibold"
                          style={{ color: theme.accentColor, fontSize: '0.64em' }}
                        >
                          {v.verse}
                        </sup>
                      )}
                      {v.text}
                    </span>
                  ))}
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Fullscreen editorial Scripture layout
    const baseCqw =
      totalChars <= 105
        ? 4.65
        : totalChars <= 190
          ? 3.9
          : totalChars <= 300
            ? 3.3
            : totalChars <= 440
              ? 2.8
              : 2.38;
    const verseFontCqw = (baseCqw * payload.fontScale).toFixed(2);

    return (
      <div
        key={`bible-${phase}-${layer.id}`}
        data-stage-phase={phase}
        data-bible-layout="fullscreen"
        className="absolute inset-0 flex flex-col items-center justify-center px-[8cqw] py-[6cqw] text-center"
        style={animStyle}
      >
        <div
          aria-hidden="true"
          className="mb-[2.2cqw] h-[0.22cqw] w-[5.5cqw] rounded-full opacity-80"
          style={{ backgroundColor: theme.accentColor }}
        />

        <p
          className="max-w-[84cqw] leading-[1.38] text-balance"
          style={{
            fontFamily: `"${payload.fontFamily}", Georgia, serif`,
            fontSize: `${verseFontCqw}cqw`,
            color: payload.theme === 'inherit-global' ? style.textColor : theme.textColor,
            textShadow: '0 0.2cqw 0.7cqw rgba(0, 0, 0, 0.58)',
          }}
        >
          {payload.verses.map((v, idx) => (
            <span key={v.verse}>
              {idx > 0 ? ' ' : ''}
              {payload.showVerseNumbers && payload.verses.length > 1 && (
                <sup
                  className="mr-[0.26em] font-semibold"
                  style={{ color: theme.accentColor, fontSize: '0.58em' }}
                >
                  {v.verse}
                </sup>
              )}
              {v.text}
            </span>
          ))}
        </p>

        <div
          className="mt-[2.8cqw] inline-flex items-center rounded-full px-[2.1cqw] py-[0.58cqw]"
          style={{
            backgroundColor: theme.badgeBg,
            border: `0.11cqw solid ${theme.badgeBorder}`,
          }}
        >
          <span
            className="font-bold uppercase tracking-[0.16em]"
            style={{
              fontFamily: '"Montserrat", "Plus Jakarta Sans", sans-serif',
              fontSize: '1.65cqw',
              color: theme.accentColor,
            }}
          >
            {payload.reference}
          </span>
        </div>
      </div>
    );
  };

  const activeBibleVisual = bible ?? exitingLayer?.bible ?? null;
  const isBibleChromaGreen =
    activeBibleVisual?.layout === 'lower-third' &&
    activeBibleVisual?.obsBackground === 'chroma-green';
  const isBibleTransparent =
    activeBibleVisual?.layout === 'lower-third' &&
    activeBibleVisual?.obsBackground === 'transparent';
  const useCustomBibleBg =
    Boolean(activeBibleVisual) &&
    !isBibleChromaGreen &&
    !isBibleTransparent &&
    activeBibleVisual?.theme !== 'inherit-global';
  const bibleThemeBgCss = activeBibleVisual
    ? (BIBLE_THEMES[activeBibleVisual.theme] ?? BIBLE_THEMES['classic-midnight']).backgroundCss
    : undefined;

  return (
    <div
      data-testid={testId}
      data-blackout={isBlackout ? 'true' : 'false'}
      data-cleared={isCleared ? 'true' : 'false'}
      data-layout-mode={activeBibleVisual ? `bible-${activeBibleVisual.layout}` : kinetic.layoutMode}
      data-granularity={kinetic.granularity}
      data-visual-style={kinetic.visualStyle ?? 'none'}
      data-bible-obs-bg={
        activeBibleVisual?.layout === 'lower-third' ? activeBibleVisual.obsBackground : undefined
      }
      className={`stage-container relative overflow-hidden select-none ${
        isBibleTransparent ? 'bg-transparent' : 'bg-black'
      } ${className}`}
      style={
        isBibleTransparent && showTransparentCheckerboard
          ? {
              backgroundImage:
                'linear-gradient(45deg, #1b2230 25%, transparent 25%), linear-gradient(-45deg, #1b2230 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1b2230 75%), linear-gradient(-45deg, transparent 75%, #1b2230 75%)',
              backgroundSize: '16px 16px',
              backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px',
              backgroundColor: '#111620',
            }
          : undefined
      }
    >
      {isBibleChromaGreen ? (
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ backgroundColor: '#00B140' }}
        />
      ) : isBibleTransparent ? null : useCustomBibleBg && bibleThemeBgCss ? (
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: bibleThemeBgCss }}
        />
      ) : (
        <StageBackground background={style.background} animated={!disableBackgroundAnimation} />
      )}

      <div className="relative z-10 h-full w-full">
        {exitingLayer &&
          (exitingLayer.bible
            ? renderBibleLayer(exitingLayer, 'exit')
            : renderKineticLayer(exitingLayer, 'exit'))}
        {activeLayer &&
          (activeLayer.bible
            ? renderBibleLayer(activeLayer, 'enter')
            : renderKineticLayer(activeLayer, 'enter'))}
      </div>

      {/* Blackout curtain: hides both text and background smoothly */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 bg-black transition-opacity duration-300 ${
          isBlackout ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
