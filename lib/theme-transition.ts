import type { PerformanceTier } from "./perf-profile";

/** Dispatched synchronously inside View Transition callbacks so #geo-bg-canvas updates before the new-root snapshot. */
export const THEME_SYNC_EVENT = "geo-bg:theme-sync";

export const THEME_REVEAL_DURATION_MS = 520;
export const THEME_REVEAL_EASING = "cubic-bezier(0.22, 1, 0.36, 1)";
export const THEME_RIPPLE_DURATION_MS = 280;

export type ThemeTransitionStrategy = "view-transition" | "ripple" | "instant";

export interface ThemeRevealGeometry {
  x: number;
  y: number;
  maxRadius: number;
}

/**
 * Computes the exact center coordinates and maximum radial distance to the farthest viewport corner
 * so a circular reveal cleanly sweeps across the entire screen from the toggle button.
 */
export function computeRevealOriginRadius(
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
): ThemeRevealGeometry {
  const safeW = Math.max(0, Number.isFinite(viewportWidth) ? viewportWidth : 0);
  const safeH = Math.max(0, Number.isFinite(viewportHeight) ? viewportHeight : 0);
  const safeX = Number.isFinite(x) ? x : safeW / 2;
  const safeY = Number.isFinite(y) ? y : safeH / 2;
  const maxRadius = Math.hypot(
    Math.max(Math.abs(safeX), Math.abs(safeW - safeX)),
    Math.max(Math.abs(safeY), Math.abs(safeH - safeY)),
  );
  return { x: safeX, y: safeY, maxRadius };
}

/**
 * Selects the theme transition strategy:
 * - "instant" when reduced motion is requested
 * - "view-transition" on medium/high devices when document.startViewTransition is supported
 * - "ripple" lightweight fallback on low-end tiers or unsupported browsers
 */
export function resolveThemeTransitionStrategy(opts: {
  supportsViewTransition: boolean;
  prefersReducedMotion: boolean;
  tier: PerformanceTier;
}): ThemeTransitionStrategy {
  if (opts.prefersReducedMotion) return "instant";
  if (opts.supportsViewTransition && opts.tier !== "low") return "view-transition";
  return "ripple";
}
