/**
 * Adaptive performance tier detection and frame-pacing utilities.
 * Keeps scrolling silky-fluent across all devices (especially low-end laptops & phones)
 * without altering any visual content or 3D model geometry/textures.
 */

export type PerformanceTier = "low" | "medium" | "high";

export type PerformanceSignals = {
  isSoftwareGl: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  isCoarsePointer?: boolean;
  viewportWidth?: number;
  prefersReducedMotion?: boolean;
};

export type ThreeRenderProfile = {
  pixelRatio: number;
  antialias: boolean;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  /** Minimum ms between ambient WebGL renders while the page is actively scrolling. */
  scrollFrameIntervalMs: number;
  /** Minimum ms between ambient idle WebGL renders (0 = full refresh rate). */
  idleFrameIntervalMs: number;
};

export function detectPerformanceTier(signals: PerformanceSignals): PerformanceTier {
  if (signals.isSoftwareGl) return "low";

  const cores = signals.hardwareConcurrency;
  const mem = signals.deviceMemory;

  if ((mem !== undefined && mem <= 4) || (cores !== undefined && cores <= 4)) {
    return "low";
  }

  const isMobileLike =
    Boolean(signals.isCoarsePointer) ||
    (signals.viewportWidth !== undefined && signals.viewportWidth < 768);

  if (isMobileLike) {
    if (cores !== undefined && cores <= 6) return "low";
    return "medium";
  }

  if ((cores !== undefined && cores <= 6) || (mem !== undefined && mem <= 6)) {
    return "medium";
  }

  return "high";
}

export function getThreeRenderProfile(
  tier: PerformanceTier,
  devicePixelRatio = 1,
): ThreeRenderProfile {
  const safeDpr = Math.max(1, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1);

  if (tier === "low") {
    return {
      pixelRatio: 1,
      antialias: false,
      shadowsEnabled: false,
      shadowMapSize: 256,
      scrollFrameIntervalMs: 120,
      idleFrameIntervalMs: 48,
    };
  }

  if (tier === "medium") {
    return {
      pixelRatio: Math.min(safeDpr, 1.35),
      antialias: true,
      shadowsEnabled: true,
      shadowMapSize: 512,
      scrollFrameIntervalMs: 95,
      idleFrameIntervalMs: 32,
    };
  }

  return {
    pixelRatio: Math.min(safeDpr, 1.75),
    antialias: true,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    scrollFrameIntervalMs: 80,
    idleFrameIntervalMs: 0,
  };
}

export function shouldEnableSmoothWheel(opts: {
  prefersReducedMotion: boolean;
  isCoarsePointer: boolean;
  tier: PerformanceTier;
}): boolean {
  if (opts.prefersReducedMotion || opts.isCoarsePointer) return false;
  return opts.tier !== "low";
}

export function shouldSkipFrame(opts: {
  isScrolling: boolean;
  isInteractive: boolean;
  nowMs: number;
  lastRenderMs: number;
  scrollFrameIntervalMs: number;
  idleFrameIntervalMs: number;
}): boolean {
  if (opts.isInteractive) return false;
  const elapsed = opts.nowMs - opts.lastRenderMs;
  if (opts.isScrolling) {
    return elapsed < opts.scrollFrameIntervalMs;
  }
  if (opts.idleFrameIntervalMs > 0) {
    return elapsed < opts.idleFrameIntervalMs;
  }
  return false;
}

/**
 * Adaptive 2D background canvas pixelRatio cap:
 * - Returns 1 on low-end hardware (<= 4 CPU cores or <= 4 GB RAM, software WebGL, or reduced motion)
 * - Caps medium mobile viewports at 1.25 and high-end displays at 1.5 to reduce fill-rate.
 */
export function computeCanvasPixelRatio(
  signals: PerformanceSignals & { devicePixelRatio?: number },
): number {
  const safeDpr = Math.max(
    1,
    Number.isFinite(signals.devicePixelRatio) ? (signals.devicePixelRatio ?? 1) : 1,
  );
  if (signals.prefersReducedMotion) return 1;

  const tier = detectPerformanceTier(signals);
  if (tier === "low") return 1;
  if (tier === "medium" && (signals.isCoarsePointer || (signals.viewportWidth ?? 1440) < 768)) {
    return Math.min(safeDpr, 1.25);
  }
  return Math.min(safeDpr, 1.5);
}

/**
 * Frame-rate-independent exponential smoothing factor (`1 - exp(-speed * dt)`),
 * clamped cleanly to avoid large jumps after tab switches.
 */
export function computeDampFactor(speed: number, dtSec: number): number {
  const clampedDt = Math.min(0.05, Math.max(0.0005, Number.isFinite(dtSec) ? dtSec : 0.016));
  const safeSpeed = Math.max(0, Number.isFinite(speed) ? speed : 0);
  return 1 - Math.exp(-safeSpeed * clampedDt);
}

export function applyDamp(
  current: number,
  target: number,
  speed: number,
  dtSec: number,
): number {
  return current + (target - current) * computeDampFactor(speed, dtSec);
}

export function readBrowserPerformanceTier(isSoftwareGl: boolean): PerformanceTier {
  if (typeof window === "undefined") return "medium";
  const nav = window.navigator as Navigator & { deviceMemory?: number };
  return detectPerformanceTier({
    isSoftwareGl,
    hardwareConcurrency: typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : undefined,
    deviceMemory: typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined,
    isCoarsePointer: window.matchMedia?.("(pointer: coarse)").matches ?? false,
    viewportWidth: window.innerWidth,
    prefersReducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
  });
}

export function readAdaptiveCanvasPixelRatio(isSoftwareGl = false): number {
  if (typeof window === "undefined") return 1;
  const nav = window.navigator as Navigator & { deviceMemory?: number };
  return computeCanvasPixelRatio({
    isSoftwareGl,
    hardwareConcurrency: typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : undefined,
    deviceMemory: typeof nav.deviceMemory === "number" ? nav.deviceMemory : undefined,
    isCoarsePointer: window.matchMedia?.("(pointer: coarse)").matches ?? false,
    viewportWidth: window.innerWidth,
    prefersReducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    devicePixelRatio: window.devicePixelRatio || 1,
  });
}
