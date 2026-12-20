"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Tooltip } from "@heroui/react";
import { usePalette } from "@/components/theme/theme-context";
import { isReducedMotionPreferred, triggerHaptic } from "@/lib/haptics";
import { readBrowserPerformanceTier } from "@/lib/perf-profile";
import {
  THEME_REVEAL_DURATION_MS,
  THEME_REVEAL_EASING,
  THEME_RIPPLE_DURATION_MS,
  computeRevealOriginRadius,
  resolveThemeTransitionStrategy,
} from "@/lib/theme-transition";

interface ViewTransitionLike {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
};

interface FallbackRipple {
  id: number;
  x: number;
  y: number;
  diameter: number;
  color: string;
}

/**
 * Circular Dark/Light mode button featuring:
 * - GPU-composited SVG <mask> morph between Sun and Moon
 * - Tactile press spring (0.92 -> 1) and accent ring glow pulse
 * - Radial circular View Transition sweep originating from the exact button center
 * - Lightweight 280ms fallback + radial glow ripple on low-end or unsupported browsers
 */
export function ThemeModeButton() {
  const { mode, toggleMode, mounted } = usePalette();
  const maskId = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const activeTransitionRef = useRef<ViewTransitionLike | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const rippleTimerRef = useRef<number | null>(null);
  const [ringKey, setRingKey] = useState(0);
  const [isPulsing, setIsPulsing] = useState(false);
  const [fallbackRipple, setFallbackRipple] = useState<FallbackRipple | null>(null);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
      if (fallbackTimerRef.current !== null) window.clearTimeout(fallbackTimerRef.current);
      if (rippleTimerRef.current !== null) window.clearTimeout(rippleTimerRef.current);
      activeTransitionRef.current?.skipTransition?.();
      document.documentElement.classList.remove("theme-transitioning-fallback");
    };
  }, []);

  const triggerSpringAndGlow = useCallback((reducedMotion: boolean) => {
    if (reducedMotion) return;
    setRingKey((k) => k + 1);
    setIsPulsing(true);
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => {
      setIsPulsing(false);
      pulseTimerRef.current = null;
    }, 95);
  }, []);

  const handleToggle = useCallback(() => {
    triggerHaptic("micro");
    const reducedMotion = isReducedMotionPreferred();
    triggerSpringAndGlow(reducedMotion);

    const btn = btnRef.current;
    const rect = btn?.getBoundingClientRect();
    const originX = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const originY = rect ? rect.top + rect.height / 2 : 36;
    const { x, y, maxRadius } = computeRevealOriginRadius(
      originX,
      originY,
      window.innerWidth,
      window.innerHeight,
    );

    const doc = document as DocumentWithViewTransition;
    const supportsViewTransition = typeof doc.startViewTransition === "function";
    const tier = readBrowserPerformanceTier(false);
    const strategy = resolveThemeTransitionStrategy({
      supportsViewTransition,
      prefersReducedMotion: reducedMotion,
      tier,
    });

    if (strategy === "view-transition" && doc.startViewTransition) {
      // Cancel any in-flight transition cleanly so rapid toggles never stall or flash
      activeTransitionRef.current?.skipTransition?.();
      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          toggleMode();
        });
      });
      activeTransitionRef.current = transition;

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`,
                `circle(${maxRadius.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`,
              ],
            },
            {
              duration: THEME_REVEAL_DURATION_MS,
              easing: THEME_REVEAL_EASING,
              pseudoElement: "::view-transition-new(root)",
            },
          );
        })
        .catch(() => {
          /* Skipped or interrupted transition falls through cleanly to final theme state */
        });

      transition.finished
        .catch(() => {
          /* Ignore abort rejections on rapid clicks */
        })
        .finally(() => {
          if (activeTransitionRef.current === transition) {
            activeTransitionRef.current = null;
          }
        });
      return;
    }

    if (strategy === "ripple") {
      const root = document.documentElement;
      const nextColor = mode === "dark" ? "rgba(255, 250, 240, 0.72)" : "rgba(12, 18, 30, 0.65)";
      root.classList.add("theme-transitioning-fallback");
      setFallbackRipple({
        id: Date.now(),
        x,
        y,
        diameter: maxRadius * 2,
        color: nextColor,
      });

      toggleMode();

      if (fallbackTimerRef.current !== null) window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = window.setTimeout(() => {
        root.classList.remove("theme-transitioning-fallback");
        fallbackTimerRef.current = null;
      }, THEME_RIPPLE_DURATION_MS + 40);

      if (rippleTimerRef.current !== null) window.clearTimeout(rippleTimerRef.current);
      rippleTimerRef.current = window.setTimeout(() => {
        setFallbackRipple(null);
        rippleTimerRef.current = null;
      }, 400);
      return;
    }

    toggleMode();
  }, [mode, toggleMode, triggerSpringAndGlow]);

  const label = mounted
    ? mode === "dark"
      ? "Switch to light mode"
      : "Switch to dark mode"
    : "Toggle color mode";

  const iconMode: "sun" | "moon" = mounted && mode === "light" ? "moon" : "sun";

  return (
    <>
      {fallbackRipple && (
        <span
          key={fallbackRipple.id}
          aria-hidden="true"
          className="theme-fallback-ripple"
          style={{
            left: `${fallbackRipple.x}px`,
            top: `${fallbackRipple.y}px`,
            width: `${fallbackRipple.diameter}px`,
            height: `${fallbackRipple.diameter}px`,
            background: `radial-gradient(circle, ${fallbackRipple.color} 0%, hsl(var(--ui-accent) / 0.16) 45%, transparent 72%)`,
          }}
        />
      )}

      <Tooltip content={label} placement="bottom" delay={250} closeDelay={0}>
        <button
          ref={btnRef}
          type="button"
          onClick={handleToggle}
          data-testid="mode-toggle-btn"
          data-icon-mode={iconMode}
          data-pulsing={isPulsing ? "true" : "false"}
          aria-label={label}
          className="theme-toggle-spring glass-nav group relative flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink/85 hover:text-ink sm:h-12 sm:w-12"
        >
          {ringKey > 0 && (
            <span key={ringKey} aria-hidden="true" className="theme-ring-glow" />
          )}

          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            width="18"
            height="18"
            data-icon={iconMode}
            className="theme-toggle-svg h-[18px] w-[18px]"
            fill="none"
          >
            <defs>
              <mask id={maskId}>
                <rect x="0" y="0" width="24" height="24" fill="white" />
                <circle
                  cx="14.8"
                  cy="9.6"
                  r="4.6"
                  fill="black"
                  className="theme-toggle-mask-cutout"
                />
              </mask>
            </defs>

            <circle
              cx="12"
              cy="12"
              r="5"
              fill="currentColor"
              mask={`url(#${maskId})`}
              className="theme-toggle-core"
            />

            <g
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="theme-toggle-rays"
            >
              <line x1="12" y1="2.2" x2="12" y2="4.2" />
              <line x1="12" y1="19.8" x2="12" y2="21.8" />
              <line x1="2.2" y1="12" x2="4.2" y2="12" />
              <line x1="19.8" y1="12" x2="21.8" y2="12" />
              <line x1="5.07" y1="5.07" x2="6.49" y2="6.49" />
              <line x1="17.51" y1="17.51" x2="18.93" y2="18.93" />
              <line x1="5.07" y1="18.93" x2="6.49" y2="17.51" />
              <line x1="17.51" y1="6.49" x2="18.93" y2="5.07" />
            </g>
          </svg>
        </button>
      </Tooltip>
    </>
  );
}
