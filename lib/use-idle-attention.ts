"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  ATTENTION_ACCENT_PALETTE,
  IDLE_START_MS,
  INNER_PILL_BOUNDS,
  computeCalmPauseMs,
  computeOffscreenEdgePlan,
  computeOverflowZoomTarget,
  computeRoamDestination,
  isSignificantPointerMove,
  isSignificantScrollDelta,
  pickNextDirectorMove,
  pickNextInnerTextPlay,
  pickRandomCharIndices,
  type IdleMoveId,
  type InnerTextPlayId,
  type Offset2D,
  type PillRectLike,
} from "@/lib/idle-attention";
import {
  PAGE_TRANSITION_END_EVENT,
  PAGE_TRANSITION_START_EVENT,
} from "@/lib/transition-state";

export interface RippleBurstState {
  id: number;
  color: string;
  /** "navbar" renders inside the navbar pill; "roam" renders inside the roaming clone */
  target: "navbar" | "roam";
}

export interface RoamCloneState {
  id: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface UseIdleAttentionOptions {
  /** Active only when navbar menu is closed and eligible */
  enabled: boolean;
  /** True while a route transition or popstate navigation is active */
  transitioning?: boolean;
  /** Ref to the "Lokesh Naidu." navbar pill element */
  targetRef: React.RefObject<HTMLElement | null>;
  /** Fires the background geometric overlay diagonal wave from the given viewport coordinates */
  onTriggerWave: (origin: { x: number; y: number; source?: "manual" | "auto-press" }) => void;
}

export interface UseIdleAttentionReturn {
  activeMove: IdleMoveId;
  activeInnerPlay: InnerTextPlayId;
  isRoaming: boolean;
  rippleBurst: RippleBurstState | null;
  roamClone: RoamCloneState | null;
  roamCloneRef: React.RefObject<HTMLButtonElement | null>;
  /** Called when the user clicks "Lokesh Naidu." (or the roaming clone) — glides home & resets the 3s static timer */
  onBrandActivated: () => void;
  /** Immediately stops active idle tweens and swiftly glides the pill + letters back to home */
  interrupt: () => void;
}

const DIRECT_ACTIVITY_EVENTS: readonly (keyof WindowEventMap)[] = [
  "pointerdown",
  "touchstart",
  "touchmove",
  "wheel",
  "keydown",
];

function hasBlockingModalOpen(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.querySelector('[role="dialog"], [aria-modal="true"]'));
}

function getInnerGlyphNodes(root: HTMLElement | null): {
  chars: HTMLElement[];
  iDot: HTMLElement | null;
  period: HTMLElement | null;
} {
  if (!root) return { chars: [], iDot: null, period: null };
  const chars = Array.from(root.querySelectorAll<HTMLElement>('[data-brand-char="true"]'));
  const iDot = root.querySelector<HTMLElement>('[data-brand-idot="true"]');
  const period = root.querySelector<HTMLElement>('[data-brand-period="true"]');
  return { chars, iDot, period };
}

function resetInnerGlyphsImmediate(root: HTMLElement | null): void {
  const { chars, iDot } = getInnerGlyphNodes(root);
  if (chars.length > 0) {
    gsap.killTweensOf(chars);
    gsap.set(chars, {
      x: 0,
      y: 0,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      clearProps: "transform,color",
    });
  }
  if (iDot) {
    gsap.killTweensOf(iDot);
    gsap.set(iDot, {
      x: 0,
      y: 0,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      clearProps: "transform,color",
    });
  }
}

function settleInnerGlyphsSmooth(root: HTMLElement | null): void {
  const { chars, iDot } = getInnerGlyphNodes(root);
  const targets = iDot ? [...chars, iDot] : chars;
  if (targets.length === 0) return;
  gsap.killTweensOf(targets);
  gsap.to(targets, {
    x: 0,
    y: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    duration: 0.24,
    ease: "power3.out",
    clearProps: "transform,color",
  });
}

function clearPillInlineStyles(el: HTMLElement | null): void {
  if (!el) return;
  gsap.killTweensOf(el);
  gsap.set(el, {
    x: 0,
    y: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    clearProps: "transform,color,borderColor,boxShadow,textShadow,opacity",
  });
  resetInnerGlyphsImmediate(el);
}

/**
 * Reusable cross-device 3-second static detector and playful non-repeating random
 * choreography director for the Home page "Lokesh Naidu." navbar pill.
 *
 * Features:
 *  - Reliably re-arms and replays WHENEVER the user becomes static for 3 seconds
 *    (after scrolling, moving, typing, or clicking), filtering out synthetic zero-delta
 *    pointer moves and sub-pixel Lenis smooth-scroll coasting tails.
 *  - Mixes non-repeating playful pill moves (curious tilt, free-roam curved glide,
 *    off-screen disappear & peek, viewport-overflow zoom, mini-dance + accent text/border
 *    color shifts, and self-press background wave demo).
 *  - Coordinates tasteful, strictly pill-contained inner text & "i"-dot choreography
 *    so the dot of "i" and random letters play along inside the pill without ever escaping.
 *  - Swift, smooth glide-back to top-left navbar home on ANY real user action with zero layout shift.
 */
export function useIdleAttention({
  enabled,
  transitioning = false,
  targetRef,
  onTriggerWave,
}: UseIdleAttentionOptions): UseIdleAttentionReturn {
  const effectiveEnabled = enabled && !transitioning;
  const [activeMove, setActiveMove] = useState<IdleMoveId>("none");
  const [activeInnerPlay, setActiveInnerPlay] = useState<InnerTextPlayId>("none");
  const [rippleBurst, setRippleBurst] = useState<RippleBurstState | null>(null);
  const [roamClone, setRoamClone] = useState<RoamCloneState | null>(null);

  const roamCloneRef = useRef<HTMLButtonElement | null>(null);
  const onTriggerWaveRef = useRef(onTriggerWave);
  const enabledRef = useRef(effectiveEnabled);
  const isTransitioningRef = useRef(transitioning);
  const reducedMotionRef = useRef(false);

  // Choreography & timing refs (zero per-frame React re-renders)
  const timerIdRef = useRef<number | null>(null);
  const rippleTimerRef = useRef<number | null>(null);
  const cloneMountRafRef = useRef<number | null>(null);
  const activeTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const innerTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const returnTweenRef = useRef<gsap.core.Timeline | null>(null);

  const lastActivityAtRef = useRef<number>(0);
  const lastPointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastScrollYRef = useRef<number>(0);

  const hasCompletedOpeningRef = useRef(false);
  const lastMoveRef = useRef<IdleMoveId>("none");
  const lastInnerPlayRef = useRef<InnerTextPlayId>("none");
  const recentHistoryRef = useRef<IdleMoveId[]>([]);
  const accentCursorRef = useRef(0);
  const seqRef = useRef(0);

  // Live roam tracking & cached pill origin (zero mid-animation getBoundingClientRect reflows)
  const cachedTargetOriginRef = useRef<PillRectLike | null>(null);
  const roamOriginRef = useRef<PillRectLike | null>(null);
  const roamOffsetRef = useRef<Offset2D>({ dx: 0, dy: 0 });
  const isRoamingRef = useRef(false);
  const isReturningRef = useRef(false);
  const pendingRoamActionRef = useRef<(() => void) | null>(null);

  const measureAndCacheOrigin = useCallback((): PillRectLike | null => {
    const target = targetRef.current;
    if (!target) return cachedTargetOriginRef.current;
    const rect = target.getBoundingClientRect();
    const origin: PillRectLike = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
    cachedTargetOriginRef.current = origin;
    return origin;
  }, [targetRef]);

  useEffect(() => {
    onTriggerWaveRef.current = onTriggerWave;
  }, [onTriggerWave]);

  useEffect(() => {
    enabledRef.current = effectiveEnabled;
    isTransitioningRef.current = transitioning;
  }, [effectiveEnabled, transitioning]);

  const nextAccentColor = useCallback(() => {
    const color =
      ATTENTION_ACCENT_PALETTE[accentCursorRef.current % ATTENTION_ACCENT_PALETTE.length];
    accentCursorRef.current += 1;
    return color;
  }, []);

  const clearPendingTimers = useCallback(() => {
    if (timerIdRef.current !== null) {
      window.clearTimeout(timerIdRef.current);
      timerIdRef.current = null;
    }
    if (rippleTimerRef.current !== null) {
      window.clearTimeout(rippleTimerRef.current);
      rippleTimerRef.current = null;
    }
    if (cloneMountRafRef.current !== null) {
      window.cancelAnimationFrame(cloneMountRafRef.current);
      cloneMountRafRef.current = null;
    }
    pendingRoamActionRef.current = null;
  }, []);

  const killInnerTimeline = useCallback(
    (smoothSettle: boolean) => {
      innerTimelineRef.current?.kill();
      innerTimelineRef.current = null;
      setActiveInnerPlay("none");
      if (smoothSettle) {
        settleInnerGlyphsSmooth(targetRef.current);
        settleInnerGlyphsSmooth(roamCloneRef.current);
      } else {
        resetInnerGlyphsImmediate(targetRef.current);
        resetInnerGlyphsImmediate(roamCloneRef.current);
      }
    },
    [targetRef],
  );

  /**
   * Plays a subtle, human-pleasing inner-text & "i"-dot micro-animation strictly inside
   * the given pill element (`targetRef` or `roamCloneRef`). Every displacement stays inside
   * `INNER_PILL_BOUNDS` and inside the pill's rounded `overflow-hidden` text stage.
   */
  const playInnerTextChoreography = useCallback(
    (hostEl: HTMLElement | null, preferredPlay?: InnerTextPlayId) => {
      if (!hostEl || !enabledRef.current || isTransitioningRef.current || reducedMotionRef.current) return;
      const { chars, iDot, period } = getInnerGlyphNodes(hostEl);
      if (chars.length === 0) return;

      innerTimelineRef.current?.kill();
      innerTimelineRef.current = null;
      resetInnerGlyphsImmediate(hostEl);

      const playId =
        preferredPlay && preferredPlay !== "none"
          ? preferredPlay
          : pickNextInnerTextPlay({
              lastPlay: lastInnerPlayRef.current,
              reducedMotion: reducedMotionRef.current,
            });
      if (playId === "none") return;

      lastInnerPlayRef.current = playId;
      setActiveInnerPlay(playId);

      const tl = gsap.timeline({
        onComplete: () => {
          innerTimelineRef.current = null;
          resetInnerGlyphsImmediate(hostEl);
          setActiveInnerPlay("none");
        },
      });

      const b = INNER_PILL_BOUNDS;

      if (playId === "corner-idot-callout" && iDot) {
        // Attention-grabbing corner bounce: "I haven't gone anywhere!"
        const iParent = iDot.parentElement;
        tl.to(iDot, { y: b.iDotMinY, scale: 1.24, duration: 0.18, ease: "power2.out" })
          .to(iDot, { y: 0.5, scaleX: 1.22, scaleY: 0.78, duration: 0.14, ease: "power2.in" })
          .to(iDot, { y: b.iDotMinY - 0.5, x: -3.5, scaleX: 0.94, scaleY: 1.2, duration: 0.2, ease: "power2.out" })
          .to(iDot, { y: 0.5, x: 0, scaleX: 1.2, scaleY: 0.8, duration: 0.15, ease: "power2.in" })
          .to(iDot, { y: b.iDotMinY, x: 3.5, scale: 1.22, duration: 0.19, ease: "power2.out" })
          .to(iDot, { y: 0.5, x: 0, scaleX: 1.18, scaleY: 0.82, duration: 0.14, ease: "power2.in" })
          .to(iDot, { y: -3.5, scale: 1.1, duration: 0.14, ease: "sine.out" })
          .to(iDot, { y: 0, scaleX: 1, scaleY: 1, duration: 0.18, ease: "back.out(2)" });
        if (iParent) {
          tl.to(iParent, { rotation: -5, duration: 0.18, ease: "sine.inOut" }, 0.14)
            .to(iParent, { rotation: 5, duration: 0.22, ease: "sine.inOut" })
            .to(iParent, { rotation: 0, duration: 0.24, ease: "sine.out" });
        }
        if (period) {
          tl.to(period, { y: -3.5, scale: 1.15, duration: 0.16, ease: "sine.out" }, 0.34)
            .to(period, { y: 0, scale: 1, duration: 0.2, ease: "bounce.out" });
        }
      } else if (playId === "idot-bounce-hop" && iDot) {
        // The dot of "i" hops playfully over "a" & "N", pauses briefly, then lands back on "i"
        const iParent = iDot.parentElement;
        tl.to(iDot, { y: b.iDotMinY, scale: 1.16, duration: 0.2, ease: "power2.out" })
          .to(iDot, { x: -10, y: -1, scale: 0.92, duration: 0.18, ease: "sine.in" })
          .to(iDot, { x: -16, y: b.iDotMinY + 0.5, scale: 1.12, duration: 0.22, ease: "power2.out" })
          .to(iDot, { x: b.iDotMinX + 2, y: -1.5, scale: 0.94, duration: 0.18, ease: "sine.in" })
          .to(iDot, { x: -12, y: b.iDotMinY, scale: 1.1, duration: 0.24, ease: "sine.inOut" })
          .to(iDot, { x: 0, y: 0, scaleY: 0.82, scaleX: 1.15, duration: 0.2, ease: "power2.in" })
          .to(iDot, { scaleX: 1, scaleY: 1, duration: 0.2, ease: "back.out(2)" });
        if (iParent) {
          tl.to(iParent, { scaleY: 0.94, duration: 0.12, ease: "sine.in" }, "-=0.22").to(
            iParent,
            { scaleY: 1, duration: 0.18, ease: "back.out(1.8)" },
            "-=0.1",
          );
        }
      } else if (playId === "idot-roll-peek" && iDot) {
        // The dot of "i" drops beside the stem, gently nudges "d", and springs back home
        const dChar = chars.find((el) => el.dataset.char === "d");
        tl.to(iDot, { x: 5, y: -2, duration: 0.16, ease: "sine.out" })
          .to(iDot, { x: 8, y: b.iDotMaxY - 0.5, scale: 1.18, duration: 0.26, ease: "bounce.out" })
          .to(iDot, { x: 10, duration: 0.14, ease: "sine.inOut" });
        if (dChar) {
          tl.to(dChar, { x: 2.5, rotation: 6, duration: 0.16, ease: "sine.out" }, "-=0.14").to(
            dChar,
            { x: 0, rotation: 0, duration: 0.34, ease: "back.out(1.6)" },
          );
        }
        tl.to(
          iDot,
          { x: 3, y: b.iDotMinY + 1, scale: 1.06, duration: 0.26, ease: "power2.out" },
          "-=0.28",
        ).to(iDot, { x: 0, y: 0, scale: 1, duration: 0.22, ease: "back.out(1.7)" });
      } else if (playId === "letter-ripple-wave") {
        // Soft, subtle wave ripples across all characters while the "i" dot floats slightly higher
        tl.to(chars, {
          y: -4,
          rotation: (i: number) => (i % 2 === 0 ? -3.5 : 3.5),
          duration: 0.22,
          stagger: 0.038,
          ease: "sine.out",
        }).to(
          chars,
          {
            y: 0,
            rotation: 0,
            duration: 0.28,
            stagger: 0.038,
            ease: "sine.inOut",
          },
          0.22,
        );
        if (iDot) {
          tl.to(iDot, { y: b.iDotMinY, scale: 1.18, duration: 0.24, ease: "power2.out" }, 0.3).to(
            iDot,
            { y: 0, scale: 1, duration: 0.32, ease: "bounce.out" },
            0.54,
          );
        }
      } else if (playId === "period-and-idot-duet" && iDot && period) {
        // The dot of "i" and the accent "." trade gentle playful hops inside the pill
        tl.to(iDot, { y: b.iDotMinY, scale: 1.18, duration: 0.2, ease: "power2.out" })
          .to(period, { scaleY: 0.84, scaleX: 1.16, y: 1, duration: 0.16, ease: "sine.in" }, "<")
          .to(iDot, { y: 0, scale: 1, duration: 0.2, ease: "sine.in" })
          .to(period, { y: -5, scaleX: 0.94, scaleY: 1.12, duration: 0.22, ease: "back.out(1.8)" }, "<")
          .to(iDot, { x: 9, y: -3, duration: 0.22, ease: "sine.inOut" })
          .to(period, { y: 0, scaleX: 1, scaleY: 1, duration: 0.22, ease: "sine.out" }, "<")
          .to(iDot, { x: 0, y: 0, duration: 0.26, ease: "back.out(1.6)" });
      } else {
        // "random-letter-wink": 2-3 random letters do gentle micro-tilts/hops + subtle "i" dot bob
        const picks = pickRandomCharIndices(chars.length, 3);
        picks.forEach((charIdx, order) => {
          const el = chars[charIdx];
          if (!el) return;
          const startAt = order * 0.14;
          const dir = order % 2 === 0 ? -1 : 1;
          tl.to(
            el,
            {
              y: -4.5,
              x: dir * 1.5,
              rotation: dir * 7.5,
              scaleY: 1.07,
              scaleX: 0.95,
              duration: 0.22,
              ease: "sine.out",
            },
            startAt,
          ).to(
            el,
            {
              y: 0,
              x: 0,
              rotation: 0,
              scaleX: 1,
              scaleY: 1,
              duration: 0.3,
              ease: "back.out(1.6)",
            },
            startAt + 0.22,
          );
        });
        if (iDot) {
          tl.to(iDot, { y: b.iDotMinY + 0.5, scale: 1.15, duration: 0.18, ease: "sine.out" }, 0.12)
            .to(iDot, { y: 0, scale: 1, duration: 0.16, ease: "sine.in" })
            .to(iDot, { y: -3.5, x: -3, duration: 0.16, ease: "sine.out" })
            .to(iDot, { y: 0, x: 0, duration: 0.2, ease: "sine.inOut" });
        }
      }

      innerTimelineRef.current = tl;
    },
    [],
  );

  const triggerRipple = useCallback((color: string, target: "navbar" | "roam") => {
    seqRef.current += 1;
    setRippleBurst({ id: seqRef.current, color, target });
    if (rippleTimerRef.current !== null) window.clearTimeout(rippleTimerRef.current);
    rippleTimerRef.current = window.setTimeout(() => {
      setRippleBurst(null);
    }, 720);
  }, []);

  const hardResetImmediate = useCallback(() => {
    clearPendingTimers();
    killInnerTimeline(false);
    activeTimelineRef.current?.kill();
    activeTimelineRef.current = null;
    returnTweenRef.current?.kill();
    returnTweenRef.current = null;
    if (roamCloneRef.current) gsap.killTweensOf(roamCloneRef.current);
    clearPillInlineStyles(targetRef.current);
    isRoamingRef.current = false;
    isReturningRef.current = false;
    roamOriginRef.current = null;
    roamOffsetRef.current = { dx: 0, dy: 0 };
    setRoamClone(null);
    setRippleBurst(null);
    setActiveMove("none");
  }, [clearPendingTimers, killInnerTimeline, targetRef]);

  const scheduleNextCycleRef = useRef<(delayMs: number) => void>(() => {});

  const unmountRoamBackToNavbar = useCallback(() => {
    if (roamCloneRef.current) {
      gsap.killTweensOf(roamCloneRef.current);
      resetInnerGlyphsImmediate(roamCloneRef.current);
    }
    isRoamingRef.current = false;
    isReturningRef.current = false;
    roamOriginRef.current = null;
    roamOffsetRef.current = { dx: 0, dy: 0 };
    clearPillInlineStyles(targetRef.current);
    setRoamClone(null);
  }, [targetRef]);

  const ensureRoamCloneMounted = useCallback(
    (onReady: (cloneEl: HTMLButtonElement, origin: PillRectLike) => void) => {
      if (!enabledRef.current || isTransitioningRef.current) return;
      if (isRoamingRef.current && roamCloneRef.current && roamOriginRef.current) {
        onReady(roamCloneRef.current, roamOriginRef.current);
        return;
      }
      const origin = cachedTargetOriginRef.current ?? measureAndCacheOrigin();
      if (!origin) return;
      roamOriginRef.current = origin;
      roamOffsetRef.current = { dx: 0, dy: 0 };
      isRoamingRef.current = true;
      pendingRoamActionRef.current = () => {
        if (
          roamCloneRef.current &&
          roamOriginRef.current &&
          isRoamingRef.current &&
          enabledRef.current &&
          !isTransitioningRef.current
        ) {
          onReady(roamCloneRef.current, roamOriginRef.current);
        }
      };
      seqRef.current += 1;
      setRoamClone({
        id: seqRef.current,
        left: origin.left,
        top: origin.top,
        width: origin.width,
        height: origin.height,
      });
    },
    [measureAndCacheOrigin],
  );

  // Invoke pending roam callback on the very next frame after portal clone mounts
  useEffect(() => {
    if (!roamClone || !pendingRoamActionRef.current) return;
    const action = pendingRoamActionRef.current;
    pendingRoamActionRef.current = null;
    cloneMountRafRef.current = window.requestAnimationFrame(() => {
      cloneMountRafRef.current = null;
      if (!enabledRef.current || isTransitioningRef.current || !isRoamingRef.current) return;
      action();
    });
    return () => {
      if (cloneMountRafRef.current !== null) {
        window.cancelAnimationFrame(cloneMountRafRef.current);
        cloneMountRafRef.current = null;
      }
    };
  }, [roamClone]);

  /** Helper: smooth quadratic Bezier glide for the roaming clone */
  const appendCurvedGlide = (
    tl: gsap.core.Timeline,
    cloneEl: HTMLElement,
    from: Offset2D,
    mid: Offset2D,
    to: Offset2D,
    duration: number,
  ) => {
    const proxy = { u: 0 };
    const tiltDir = to.dx >= from.dx ? 1 : -1;
    tl.to(proxy, {
      u: 1,
      duration,
      ease: "power2.inOut",
      onUpdate: () => {
        const u = proxy.u;
        const inv = 1 - u;
        const x = inv * inv * from.dx + 2 * inv * u * mid.dx + u * u * to.dx;
        const y = inv * inv * from.dy + 2 * inv * u * mid.dy + u * u * to.dy;
        const bankRot = Math.sin(u * Math.PI) * 5.5 * tiltDir;
        roamOffsetRef.current = { dx: x, dy: y };
        gsap.set(cloneEl, { x, y, rotation: bankRot });
      },
      onComplete: () => {
        roamOffsetRef.current = { dx: to.dx, dy: to.dy };
        gsap.set(cloneEl, { x: to.dx, y: to.dy, rotation: 0 });
      },
    });
  };

  /** Executes a single choreography beat chosen by the non-repeating director */
  const runMove = useCallback(
    (move: IdleMoveId) => {
      const target = targetRef.current;
      if (!target || !enabledRef.current || isTransitioningRef.current) return;

      lastMoveRef.current = move;
      if (move !== "opening-nudge" && move !== "reduced-shimmer") {
        recentHistoryRef.current = [...recentHistoryRef.current.slice(-4), move];
      }
      setActiveMove(move);

      const completeBeat = (keepRoaming = false) => {
        activeTimelineRef.current = null;
        if (!keepRoaming && isRoamingRef.current) {
          unmountRoamBackToNavbar();
        } else if (!isRoamingRef.current) {
          clearPillInlineStyles(target);
        }
        setActiveMove("none");
        if (
          enabledRef.current &&
          !isTransitioningRef.current &&
          document.visibilityState === "visible"
        ) {
          scheduleNextCycleRef.current(computeCalmPauseMs());
        }
      };

      // REDUCED MOTION: calm slow text/border pulse
      if (move === "reduced-shimmer") {
        hasCompletedOpeningRef.current = true;
        const accent = nextAccentColor();
        const tl = gsap.timeline({ onComplete: () => completeBeat(false) });
        tl.to(target, {
          color: accent,
          borderColor: accent,
          boxShadow: `0 0 18px ${accent}38, 0 0 0 1px ${accent}55`,
          duration: 0.95,
          ease: "sine.inOut",
        }).to(target, {
          duration: 0.95,
          ease: "sine.inOut",
          boxShadow: "0 0 0px transparent",
          onComplete: () => {
            target.style.color = "";
            target.style.borderColor = "";
            target.style.boxShadow = "";
          },
        });
        activeTimelineRef.current = tl;
        return;
      }

      // OPENING BEAT AT 3s: gentle soft bounce + playful "i"-dot wake-up hop inside the pill
      if (move === "opening-nudge") {
        hasCompletedOpeningRef.current = true;
        playInnerTextChoreography(target, "idot-bounce-hop");
        const tl = gsap.timeline({ onComplete: () => completeBeat(false) });
        tl.to(target, {
          y: -6,
          scale: 1.05,
          duration: 0.48,
          ease: "back.out(1.6)",
        })
          .to(target, {
            y: 0,
            scale: 1,
            duration: 0.42,
            ease: "sine.inOut",
          })
          .to(target, { duration: 0.45 });
        activeTimelineRef.current = tl;
        return;
      }

      // 1. CURIOUS HEAD-TILT + playful inner text/i-dot play
      if (move === "curious-tilt") {
        const activeEl = isRoamingRef.current && roamCloneRef.current ? roamCloneRef.current : target;
        const baseY = isRoamingRef.current ? roamOffsetRef.current.dy : 0;
        playInnerTextChoreography(activeEl);

        const tl = gsap.timeline({ onComplete: () => completeBeat(isRoamingRef.current) });
        tl.to(activeEl, { y: baseY - 5, rotation: -5, duration: 0.28, ease: "sine.inOut" })
          .to(activeEl, { y: baseY - 3, rotation: 5, duration: 0.3, ease: "sine.inOut" })
          .to(activeEl, { y: baseY - 4, rotation: -3, duration: 0.25, ease: "sine.inOut" })
          .to(activeEl, { y: baseY, rotation: 0, duration: 0.28, ease: "sine.inOut" });
        activeTimelineRef.current = tl;
        return;
      }

      // 5. PLAYFUL MINI-DANCE & TEXT/BORDER COLOR SHIFT (pure transform + border/text color, zero blur repaint)
      if (move === "mini-dance") {
        const activeEl = isRoamingRef.current && roamCloneRef.current ? roamCloneRef.current : target;
        const baseX = isRoamingRef.current ? roamOffsetRef.current.dx : 0;
        const baseY = isRoamingRef.current ? roamOffsetRef.current.dy : 0;
        playInnerTextChoreography(activeEl);

        const tl = gsap.timeline({ onComplete: () => completeBeat(isRoamingRef.current) });
        tl.to(activeEl, { scaleX: 1.06, scaleY: 0.93, y: baseY + 1, duration: 0.14, ease: "sine.in" })
          .to(activeEl, {
            x: baseX - 5,
            y: baseY - 6,
            rotation: -6,
            scaleX: 0.95,
            scaleY: 1.06,
            color: ATTENTION_ACCENT_PALETTE[0],
            borderColor: ATTENTION_ACCENT_PALETTE[0],
            duration: 0.24,
            ease: "sine.out",
          })
          .to(activeEl, {
            x: baseX,
            y: baseY,
            rotation: 0,
            scaleX: 1.05,
            scaleY: 0.95,
            color: ATTENTION_ACCENT_PALETTE[1],
            borderColor: ATTENTION_ACCENT_PALETTE[1],
            duration: 0.2,
            ease: "sine.inOut",
          })
          .to(activeEl, {
            x: baseX + 5,
            y: baseY - 6,
            rotation: 6,
            scaleX: 0.95,
            scaleY: 1.06,
            color: ATTENTION_ACCENT_PALETTE[2],
            borderColor: ATTENTION_ACCENT_PALETTE[2],
            duration: 0.24,
            ease: "sine.out",
          })
          .to(activeEl, {
            x: baseX - 3,
            y: baseY - 3,
            rotation: -4,
            scaleX: 1.02,
            scaleY: 0.98,
            color: ATTENTION_ACCENT_PALETTE[3],
            borderColor: ATTENTION_ACCENT_PALETTE[3],
            duration: 0.22,
            ease: "sine.inOut",
          })
          .to(activeEl, {
            x: baseX,
            y: baseY,
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
            color: ATTENTION_ACCENT_PALETTE[4],
            borderColor: ATTENTION_ACCENT_PALETTE[4],
            duration: 0.24,
            ease: "back.out(1.35)",
          })
          .to(activeEl, {
            duration: 0.34,
            ease: "sine.out",
            onComplete: () => {
              activeEl.style.color = "";
              activeEl.style.borderColor = "";
            },
          });

        activeTimelineRef.current = tl;
        return;
      }

      // 6. SELF-PRESS DEMO + EXPANDING RIPPLE + COLORFUL BACKGROUND OVERLAY WAVE (cached origin — zero mid-animation reflow)
      if (move === "self-press-demo") {
        const usingRoam = isRoamingRef.current && Boolean(roamCloneRef.current);
        const activeEl = usingRoam ? roamCloneRef.current! : target;
        const accent = nextAccentColor();
        const origin =
          (usingRoam ? roamOriginRef.current : null) ??
          cachedTargetOriginRef.current ??
          measureAndCacheOrigin() ?? { left: 24, top: 18, width: 140, height: 48 };
        const offset = usingRoam ? roamOffsetRef.current : { dx: 0, dy: 0 };
        const waveOriginX = origin.left + offset.dx + origin.width * 0.5;
        const waveOriginY = origin.top + offset.dy + origin.height * 0.5;

        const tl = gsap.timeline({ onComplete: () => completeBeat(usingRoam) });
        tl.to(activeEl, {
          scale: 0.9,
          color: accent,
          borderColor: accent,
          duration: 0.18,
          ease: "power2.in",
          onComplete: () => {
            triggerRipple(accent, usingRoam ? "roam" : "navbar");
            playInnerTextChoreography(activeEl, "period-and-idot-duet");
            onTriggerWaveRef.current({
              x: waveOriginX,
              y: waveOriginY,
              source: "auto-press",
            });
          },
        })
          .to(activeEl, { scale: 1.05, duration: 0.2, ease: "back.out(1.6)" })
          .to(activeEl, { scale: 1, duration: 0.24, ease: "sine.out" })
          .to(activeEl, {
            duration: 0.55,
            ease: "sine.out",
            onComplete: () => {
              activeEl.style.color = "";
              activeEl.style.borderColor = "";
            },
          });
        activeTimelineRef.current = tl;
        return;
      }

      // 2. FREE-ROAM CURVED GLIDE ACROSS THE PAGE + inner text play on arrival
      if (move === "free-roam") {
        ensureRoamCloneMounted((cloneEl, origin) => {
          const from = { ...roamOffsetRef.current };
          const traj = computeRoamDestination({
            originRect: origin,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
            currentOffset: from,
          });
          const colorA = nextAccentColor();
          const colorB = nextAccentColor();
          const shouldReturnHome = Math.random() < 0.42;

          const tl = gsap.timeline({
            onComplete: () => completeBeat(!shouldReturnHome),
          });

          // Smooth curved arc glide to the random safe zone
          appendCurvedGlide(
            tl,
            cloneEl,
            from,
            { dx: traj.arcMidDx, dy: traj.arcMidDy },
            { dx: traj.targetDx, dy: traj.targetDy },
            traj.durationSec,
          );

          // Pause & cute curiosity wiggle + playful inner text/i-dot + text/border color shift
          tl.call(() => {
            playInnerTextChoreography(cloneEl);
          })
            .to(cloneEl, {
              rotation: -6,
              y: traj.targetDy - 5,
              color: colorA,
              borderColor: colorA,
              boxShadow: `0 16px 38px -10px ${colorA}4a, 0 0 0 1.5px ${colorA}70`,
              duration: 0.26,
              ease: "sine.inOut",
            })
            .to(cloneEl, {
              rotation: 6,
              y: traj.targetDy - 2,
              color: colorB,
              borderColor: colorB,
              boxShadow: `0 16px 38px -10px ${colorB}4a, 0 0 0 1.5px ${colorB}70`,
              duration: 0.28,
              ease: "sine.inOut",
            })
            .to(cloneEl, {
              rotation: 0,
              y: traj.targetDy,
              duration: 0.3,
              ease: "sine.out",
            })
            .to(cloneEl, {
              duration: 0.45,
              ease: "sine.out",
              boxShadow: "0 14px 36px -14px rgba(0,0,0,0.14)",
              onComplete: () => {
                cloneEl.style.color = "";
                cloneEl.style.borderColor = "";
                cloneEl.style.boxShadow = "";
              },
            });

          if (shouldReturnHome) {
            const homeMid: Offset2D = {
              dx: traj.targetDx * 0.45,
              dy: Math.max(0, traj.targetDy * 0.55 - 32),
            };
            appendCurvedGlide(
              tl,
              cloneEl,
              { dx: traj.targetDx, dy: traj.targetDy },
              homeMid,
              { dx: 0, dy: 0 },
              1.05,
            );
          }

          activeTimelineRef.current = tl;
        });
        return;
      }

      // 3. OFF-SCREEN DISAPPEAR & REAPPEAR FROM A DIFFERENT EDGE
      if (move === "offscreen-peek") {
        ensureRoamCloneMounted((cloneEl, origin) => {
          const plan = computeOffscreenEdgePlan({
            originRect: origin,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          });
          const accent = nextAccentColor();
          const returnHomeAfterPeek = Math.random() < 0.55;

          const tl = gsap.timeline({
            onComplete: () => completeBeat(!returnHomeAfterPeek),
          });

          // Drift smoothly past exitEdge until completely off-screen
          tl.to(cloneEl, {
            x: plan.exitDx,
            y: plan.exitDy,
            rotation: plan.exitDx >= roamOffsetRef.current.dx ? 8 : -8,
            duration: 1.05,
            ease: "power2.in",
            onUpdate: () => {
              roamOffsetRef.current = {
                dx: Number(gsap.getProperty(cloneEl, "x")),
                dy: Number(gsap.getProperty(cloneEl, "y")),
              };
            },
          })
            // Pause off-camera for 0.65s
            .to(cloneEl, { duration: 0.65 })
            // Silently jump to different entryEdge outside viewport
            .set(cloneEl, {
              x: plan.entryDx,
              y: plan.entryDy,
              rotation: plan.entryEdge === "left" ? 10 : plan.entryEdge === "right" ? -10 : 0,
              color: accent,
              borderColor: accent,
              boxShadow: `0 16px 38px -10px ${accent}48, 0 0 0 1.5px ${accent}72`,
            })
            // Peek playfully back inside viewport
            .to(cloneEl, {
              x: plan.peekDx,
              y: plan.peekDy,
              rotation: 0,
              duration: 0.82,
              ease: "back.out(1.35)",
              onUpdate: () => {
                roamOffsetRef.current = {
                  dx: Number(gsap.getProperty(cloneEl, "x")),
                  dy: Number(gsap.getProperty(cloneEl, "y")),
                };
              },
              onComplete: () => {
                roamOffsetRef.current = { dx: plan.peekDx, dy: plan.peekDy };
                playInnerTextChoreography(cloneEl);
              },
            })
            // Brief cheeky hold while inner letters/i-dot play
            .to(cloneEl, { duration: 0.9 })
            .to(cloneEl, {
              duration: 0.3,
              onComplete: () => {
                cloneEl.style.color = "";
                cloneEl.style.borderColor = "";
                cloneEl.style.boxShadow = "";
              },
            });

          if (returnHomeAfterPeek) {
            appendCurvedGlide(
              tl,
              cloneEl,
              { dx: plan.peekDx, dy: plan.peekDy },
              { dx: plan.peekDx * 0.5, dy: Math.max(0, plan.peekDy * 0.45) },
              { dx: 0, dy: 0 },
              1.05,
            );
          }

          activeTimelineRef.current = tl;
        });
        return;
      }

      // 4. CORNER OVERFLOW ZOOM -> BOUNCING "i" DOT CALLOUT -> SLIDE OFF-SCREEN -> REAPPEAR AT NAVBAR HOME
      if (move === "overflow-zoom") {
        ensureRoamCloneMounted((cloneEl, origin) => {
          const zoom = computeOverflowZoomTarget({
            originRect: origin,
            viewportWidth: window.innerWidth,
            viewportHeight: window.innerHeight,
          });
          const accent = nextAccentColor();

          const tl = gsap.timeline({
            onComplete: () => completeBeat(false),
          });

          // Zoom smoothly into the corner at FULL opacity (no fade-out!), overflowing front letters off-edge
          tl.to(cloneEl, {
            x: zoom.cornerDx,
            y: zoom.cornerDy,
            scale: zoom.overflowScale,
            rotation: zoom.tiltDeg,
            opacity: 1,
            color: accent,
            borderColor: accent,
            boxShadow: `0 24px 64px -10px ${accent}52, 0 0 0 1.5px ${accent}78`,
            duration: 0.95,
            ease: "power2.inOut",
            onUpdate: () => {
              roamOffsetRef.current = {
                dx: Number(gsap.getProperty(cloneEl, "x")),
                dy: Number(gsap.getProperty(cloneEl, "y")),
              };
            },
            onComplete: () => {
              playInnerTextChoreography(cloneEl, "corner-idot-callout");
            },
          })
            // Hold solidly at full opacity in the corner while the giant "i" dot bounces to grab attention
            .to(cloneEl, {
              rotation: zoom.tiltDeg * 0.6,
              duration: 0.65,
              ease: "sine.inOut",
            })
            .to(cloneEl, {
              rotation: zoom.tiltDeg,
              duration: 0.85,
              ease: "sine.inOut",
            })
            // Disappear cleanly by slipping past the corner edge off-screen (never awkwardly fading mid-zoom)
            .to(cloneEl, {
              x: zoom.exitDx,
              y: zoom.exitDy,
              rotation: zoom.tiltDeg * 1.4,
              duration: 0.55,
              ease: "power2.in",
              onUpdate: () => {
                roamOffsetRef.current = {
                  dx: Number(gsap.getProperty(cloneEl, "x")),
                  dy: Number(gsap.getProperty(cloneEl, "y")),
                };
              },
            })
            // Brief off-screen disappearance beat
            .to(cloneEl, { duration: 0.45 })
            // Reappear smoothly back at top-left navbar home
            .set(cloneEl, {
              x: 0,
              y: 0,
              scale: 0.85,
              rotation: 0,
              opacity: 0,
              clearProps: "color,borderColor,boxShadow",
            })
            .to(cloneEl, {
              scale: 1,
              opacity: 1,
              duration: 0.6,
              ease: "back.out(1.4)",
              onStart: () => {
                roamOffsetRef.current = { dx: 0, dy: 0 };
                playInnerTextChoreography(cloneEl, "idot-roll-peek");
              },
            })
            .to(cloneEl, { duration: 0.45 });

          activeTimelineRef.current = tl;
        });
      }
    },
    [
      ensureRoamCloneMounted,
      measureAndCacheOrigin,
      nextAccentColor,
      playInnerTextChoreography,
      targetRef,
      triggerRipple,
      unmountRoamBackToNavbar,
    ],
  );

  const scheduleNextCycle = useCallback(
    (delayMs: number) => {
      if (timerIdRef.current !== null) {
        window.clearTimeout(timerIdRef.current);
        timerIdRef.current = null;
      }
      if (!enabledRef.current || isTransitioningRef.current) {
        return;
      }
      timerIdRef.current = window.setTimeout(() => {
        timerIdRef.current = null;
        if (
          !enabledRef.current ||
          isTransitioningRef.current ||
          document.visibilityState !== "visible"
        ) {
          return;
        }
        if (isReturningRef.current || activeTimelineRef.current) {
          return;
        }
        if (hasBlockingModalOpen()) {
          scheduleNextCycleRef.current(1200);
          return;
        }

        const nextMove = pickNextDirectorMove({
          hasCompletedOpening: hasCompletedOpeningRef.current,
          lastMove: lastMoveRef.current,
          recentHistory: recentHistoryRef.current,
          reducedMotion: reducedMotionRef.current,
        });
        runMove(nextMove);
      }, delayMs);
    },
    [runMove],
  );

  useEffect(() => {
    scheduleNextCycleRef.current = scheduleNextCycle;
  }, [scheduleNextCycle]);

  /**
   * Immediately kills active pill & inner-text timelines, glides everything smoothly
   * back to top-left navbar home (0.28s–0.30s, power3.out), and cleanly re-arms the 3s
   * static detector so animations ALWAYS resume whenever the user goes static again.
   * Completely disabled while a page transition is active.
   */
  const interrupt = useCallback(() => {
    if (!enabledRef.current || isTransitioningRef.current) {
      return;
    }
    lastActivityAtRef.current = performance.now();
    clearPendingTimers();

    const armStaticReplay = () => {
      hasCompletedOpeningRef.current = false;
      lastMoveRef.current = "none";
      recentHistoryRef.current = [];
      if (
        enabledRef.current &&
        !isTransitioningRef.current &&
        typeof document !== "undefined" &&
        document.visibilityState === "visible"
      ) {
        scheduleNextCycleRef.current(IDLE_START_MS);
      }
    };

    // If a swift glide-back is already underway, just push out the 3s static timer cleanly
    if (isReturningRef.current) {
      armStaticReplay();
      return;
    }

    const hadActiveTimeline = Boolean(activeTimelineRef.current || innerTimelineRef.current);
    activeTimelineRef.current?.kill();
    activeTimelineRef.current = null;
    killInnerTimeline(true);

    // Guard: if roam clone was scheduled to mount (1-frame race) before ref attached, reset cleanly
    if (isRoamingRef.current && (!roamCloneRef.current || !roamOriginRef.current)) {
      unmountRoamBackToNavbar();
      setActiveMove("none");
      armStaticReplay();
      return;
    }

    if (isRoamingRef.current && roamCloneRef.current && roamOriginRef.current) {
      isReturningRef.current = true;
      setActiveMove("none");
      const cloneEl = roamCloneRef.current;
      gsap.killTweensOf(cloneEl);

      // Use cached navbar origin to compute glide-back delta without forcing layout reflow mid-tween
      const liveHome = cachedTargetOriginRef.current ?? targetRef.current?.getBoundingClientRect() ?? null;
      const origin = roamOriginRef.current;
      const homeDx = liveHome ? liveHome.left - origin.left : 0;
      const homeDy = liveHome ? liveHome.top - origin.top : 0;
      const currentOpacity = Number(gsap.getProperty(cloneEl, "opacity"));

      if (currentOpacity < 0.15) {
        gsap.set(cloneEl, { x: homeDx, y: homeDy, scale: 0.9, rotation: 0, opacity: 0 });
      }

      const ret = gsap.timeline({
        onComplete: () => {
          returnTweenRef.current = null;
          unmountRoamBackToNavbar();
          // Safety guarantee: ensure static replay timer is always armed after return completes
          if (
            timerIdRef.current === null &&
            enabledRef.current &&
            document.visibilityState === "visible"
          ) {
            const elapsed = performance.now() - lastActivityAtRef.current;
            scheduleNextCycleRef.current(Math.max(400, IDLE_START_MS - elapsed));
          }
        },
      });
      ret.to(cloneEl, {
        x: homeDx,
        y: homeDy,
        scale: 1,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        opacity: 1,
        duration: 0.3,
        ease: "power3.out",
        onStart: () => {
          cloneEl.style.color = "";
          cloneEl.style.borderColor = "";
          cloneEl.style.boxShadow = "";
        },
      });
      returnTweenRef.current = ret;
      armStaticReplay();
      return;
    }

    if (hadActiveTimeline && targetRef.current) {
      isReturningRef.current = true;
      setActiveMove("none");
      const target = targetRef.current;
      gsap.killTweensOf(target);
      target.style.color = "";
      target.style.borderColor = "";
      target.style.boxShadow = "";
      target.style.textShadow = "";
      const ret = gsap.timeline({
        onComplete: () => {
          returnTweenRef.current = null;
          isReturningRef.current = false;
          clearPillInlineStyles(target);
          if (
            timerIdRef.current === null &&
            enabledRef.current &&
            document.visibilityState === "visible"
          ) {
            const elapsed = performance.now() - lastActivityAtRef.current;
            scheduleNextCycleRef.current(Math.max(400, IDLE_START_MS - elapsed));
          }
        },
      });
      ret.to(target, {
        x: 0,
        y: 0,
        scale: 1,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        opacity: 1,
        duration: 0.28,
        ease: "power3.out",
      });
      returnTweenRef.current = ret;
      armStaticReplay();
      return;
    }

    setActiveMove("none");
    armStaticReplay();
  }, [clearPendingTimers, killInnerTimeline, targetRef, unmountRoamBackToNavbar]);

  /** Clicking "Lokesh Naidu." (in navbar or mid-roam) returns smoothly home and resets the 3s static timer */
  const onBrandActivated = useCallback(() => {
    interrupt();
  }, [interrupt]);

  // Track prefers-reduced-motion dynamically
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      reducedMotionRef.current = mq.matches;
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Synchronous page-transition guard: halt & hide silently the instant a route transition begins
  useEffect(() => {
    if (typeof window === "undefined") return;

    const onTransitionStart = () => {
      isTransitioningRef.current = true;
      enabledRef.current = false;
      hardResetImmediate();
    };

    const onTransitionEnd = () => {
      isTransitioningRef.current = false;
      hasCompletedOpeningRef.current = false;
      lastMoveRef.current = "none";
      recentHistoryRef.current = [];
      lastActivityAtRef.current = performance.now();
      // If `effectiveEnabled` was already true (caller didn't pass `transitioning`), re-arm fresh here;
      // otherwise the `[effectiveEnabled]` effect below starts the fresh 3s timer cleanly on commit.
      if (enabledRef.current && document.visibilityState === "visible") {
        scheduleNextCycleRef.current(IDLE_START_MS);
      }
    };

    window.addEventListener(PAGE_TRANSITION_START_EVENT, onTransitionStart);
    window.addEventListener(PAGE_TRANSITION_END_EVENT, onTransitionEnd);
    return () => {
      window.removeEventListener(PAGE_TRANSITION_START_EVENT, onTransitionStart);
      window.removeEventListener(PAGE_TRANSITION_END_EVENT, onTransitionEnd);
    };
  }, [hardResetImmediate]);

  // Main lifecycle: noise-filtered cross-device activity listeners + static watchdog + tab visibility
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!effectiveEnabled) {
      hardResetImmediate();
      return;
    }

    hasCompletedOpeningRef.current = false;
    lastMoveRef.current = "none";
    recentHistoryRef.current = [];
    lastActivityAtRef.current = performance.now();
    lastScrollYRef.current = window.scrollY;
    lastPointerPosRef.current = null;

    if (document.visibilityState === "visible") {
      scheduleNextCycle(IDLE_START_MS);
    }

    const onDirectActivity = () => {
      interrupt();
    };

    const onPointerMotion = (e: MouseEvent | PointerEvent) => {
      const next = { x: e.clientX, y: e.clientY };
      if (!isSignificantPointerMove(lastPointerPosRef.current, next)) {
        if (!lastPointerPosRef.current) lastPointerPosRef.current = next;
        return;
      }
      lastPointerPosRef.current = next;
      interrupt();
    };

    const onWindowScroll = (e: Event) => {
      // Ignore internal sub-container scrolls (e.g. chatbot message auto-scroll)
      if (e.target && e.target !== document && e.target !== window && e.target !== document.documentElement) {
        return;
      }
      const nextY = window.scrollY;
      if (!isSignificantScrollDelta(lastScrollYRef.current, nextY)) {
        return;
      }
      lastScrollYRef.current = nextY;
      interrupt();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") {
        hardResetImmediate();
      } else if (enabledRef.current && !isTransitioningRef.current) {
        lastActivityAtRef.current = performance.now();
        lastScrollYRef.current = window.scrollY;
        hasCompletedOpeningRef.current = false;
        lastMoveRef.current = "none";
        recentHistoryRef.current = [];
        scheduleNextCycle(IDLE_START_MS);
      }
    };

    // Watchdog guarantees that if the user is static >= 3s and no timer/animation is running, it ALWAYS restarts
    const watchdogId = window.setInterval(() => {
      if (
        !enabledRef.current ||
        isTransitioningRef.current ||
        document.visibilityState !== "visible" ||
        timerIdRef.current !== null ||
        activeTimelineRef.current !== null ||
        isReturningRef.current ||
        hasBlockingModalOpen()
      ) {
        return;
      }
      if (performance.now() - lastActivityAtRef.current >= IDLE_START_MS) {
        scheduleNextCycleRef.current(50);
      }
    }, 1000);

    measureAndCacheOrigin();
    let originResizeTimer = 0;
    const onOriginResize = () => {
      window.clearTimeout(originResizeTimer);
      originResizeTimer = window.setTimeout(() => {
        if (!isRoamingRef.current) {
          measureAndCacheOrigin();
        }
      }, 120);
    };
    window.addEventListener("resize", onOriginResize, { passive: true });
    document.fonts?.ready?.then(() => {
      if (!isRoamingRef.current) measureAndCacheOrigin();
    });

    for (const evt of DIRECT_ACTIVITY_EVENTS) {
      window.addEventListener(evt, onDirectActivity, { passive: true });
    }
    window.addEventListener("pointermove", onPointerMotion, { passive: true });
    window.addEventListener("mousemove", onPointerMotion, { passive: true });
    window.addEventListener("scroll", onWindowScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(watchdogId);
      window.clearTimeout(originResizeTimer);
      window.removeEventListener("resize", onOriginResize);
      for (const evt of DIRECT_ACTIVITY_EVENTS) {
        window.removeEventListener(evt, onDirectActivity);
      }
      window.removeEventListener("pointermove", onPointerMotion);
      window.removeEventListener("mousemove", onPointerMotion);
      window.removeEventListener("scroll", onWindowScroll);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      hardResetImmediate();
    };
  }, [effectiveEnabled, hardResetImmediate, interrupt, measureAndCacheOrigin, scheduleNextCycle]);

  return {
    activeMove,
    activeInnerPlay,
    isRoaming: Boolean(roamClone),
    rippleBurst,
    roamClone,
    roamCloneRef,
    onBrandActivated,
    interrupt,
  };
}
