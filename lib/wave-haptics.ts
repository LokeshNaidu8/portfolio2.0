/**
 * Real-Time Tile-Count-Synced Wave Haptic Scheduler & Cross-Device Milestone Bus.
 *
 * Drives the "Lokesh Naidu." background color wave's tactile feedback directly from
 * live viewport tile coverage (`coloredTileCount / totalVisibleTiles`):
 *  - 0%–25%  tiles colored: very gentle 4ms–6ms pulses (~115ms min interval)
 *  - 25%–65% tiles colored: rising 7ms–11ms pulses (~95ms min interval)
 *  - 65%–99% tiles colored: smooth fuller 12ms–16ms pulses (~80ms min interval)
 *  - 100%    all visible tiles colored: single 18ms completion pulse -> immediate stop
 *
 * Kept pure and DOM-free so stage interpolation, milestone gating, completion stop,
 * and browser userActivation checks are deterministically unit tested via node:test.
 */

import type { OverlayWaveSource } from "./geo-wave";
import { cancelHaptics, isReducedMotionPreferred, readStoredHapticsEnabled } from "./haptics";
import { playTactileTick } from "./tactile-audio";

export const WAVE_OPENING_PULSE_MS = 4;
export const WAVE_COMPLETION_PULSE_MS = 18;

export interface WavePulseSpec {
  durationMs: number;
  minIntervalMs: number;
}

export interface WaveHapticTracker {
  source: OverlayWaveSource;
  hapticsFinished: boolean;
  lastPulseAtMs: number;
  lastPulseColoredCount: number;
  lastPulseRatio: number;
  totalVisibleTiles: number;
  coloredTileCount: number;
  fillRatio: number;
  pulseCount: number;
}

export interface WaveHapticStepResult {
  shouldPulse: boolean;
  isComplete: boolean;
  durationMs: number;
  fillRatio: number;
}

export interface WaveMilestoneEvent {
  fillRatio: number;
  isComplete: boolean;
  cancelled?: boolean;
  durationMs: number;
}

type MilestoneListener = (event: WaveMilestoneEvent) => void;
const milestoneListeners = new Set<MilestoneListener>();

export function subscribeWaveMilestones(listener: MilestoneListener): () => void {
  milestoneListeners.add(listener);
  return () => {
    milestoneListeners.delete(listener);
  };
}

export function dispatchWaveMilestone(event: WaveMilestoneEvent): void {
  milestoneListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      /* isolate visual listener failures */
    }
  });
}

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

/**
 * Maps current tile-coloring fillRatio (0..1) into calibrated pulse strength & rhythm.
 */
export function computeWavePulseSpec(fillRatio: number): WavePulseSpec {
  const ratio = clamp01(fillRatio);
  if (ratio < 0.25) {
    const local = ratio / 0.25;
    return {
      durationMs: Math.round(4 + local * 2), // 4ms -> 6ms
      minIntervalMs: 115,
    };
  }
  if (ratio < 0.65) {
    const local = (ratio - 0.25) / 0.4;
    return {
      durationMs: Math.round(7 + local * 4), // 7ms -> 11ms
      minIntervalMs: 95,
    };
  }
  const local = (ratio - 0.65) / 0.35;
  return {
    durationMs: Math.round(12 + local * 4), // 12ms -> 16ms
    minIntervalMs: 80,
  };
}

export function createWaveHapticTracker(
  source: OverlayWaveSource = "manual",
  nowMs = 0,
  openingFiredSynchronously = false,
): WaveHapticTracker {
  return {
    source,
    hapticsFinished: false,
    lastPulseAtMs: openingFiredSynchronously ? nowMs : 0,
    lastPulseColoredCount: 0,
    lastPulseRatio: 0,
    totalVisibleTiles: 0,
    coloredTileCount: 0,
    fillRatio: 0,
    pulseCount: openingFiredSynchronously ? 1 : 0,
  };
}

/**
 * Pure per-frame milestone evaluator driven directly by live canvas tile counts.
 * Stops all haptic output immediately once `coloredTileCount >= totalVisibleTiles`.
 */
export function evaluateWaveHapticStep(
  tracker: WaveHapticTracker,
  totalVisibleTiles: number,
  coloredTileCount: number,
  nowMs: number,
): WaveHapticStepResult {
  if (tracker.hapticsFinished || totalVisibleTiles <= 0) {
    return {
      shouldPulse: false,
      isComplete: false,
      durationMs: 0,
      fillRatio: tracker.fillRatio,
    };
  }

  const safeTotal = Math.max(1, Math.floor(totalVisibleTiles));
  const safeColored = Math.max(0, Math.min(safeTotal, Math.floor(coloredTileCount)));
  const fillRatio = Math.min(1, safeColored / safeTotal);

  tracker.totalVisibleTiles = safeTotal;
  tracker.coloredTileCount = safeColored;
  tracker.fillRatio = fillRatio;

  // Completion: all visible tiles are colored -> emit single 18ms completion pulse & lock off
  if (safeColored >= safeTotal) {
    tracker.hapticsFinished = true;
    tracker.lastPulseColoredCount = safeTotal;
    tracker.lastPulseRatio = 1;
    tracker.lastPulseAtMs = nowMs;
    tracker.pulseCount += 1;
    return {
      shouldPulse: true,
      isComplete: true,
      durationMs: WAVE_COMPLETION_PULSE_MS,
      fillRatio: 1,
    };
  }

  if (safeColored <= tracker.lastPulseColoredCount) {
    return {
      shouldPulse: false,
      isComplete: false,
      durationMs: 0,
      fillRatio,
    };
  }

  // Opening tick for auto-press waves once the very first tile is colored
  if (tracker.pulseCount === 0) {
    tracker.lastPulseColoredCount = safeColored;
    tracker.lastPulseRatio = fillRatio;
    tracker.lastPulseAtMs = nowMs;
    tracker.pulseCount = 1;
    return {
      shouldPulse: true,
      isComplete: false,
      durationMs: WAVE_OPENING_PULSE_MS,
      fillRatio,
    };
  }

  const spec = computeWavePulseSpec(fillRatio);
  const elapsedMs = nowMs - tracker.lastPulseAtMs;
  if (elapsedMs < spec.minIntervalMs) {
    return {
      shouldPulse: false,
      isComplete: false,
      durationMs: 0,
      fillRatio,
    };
  }

  tracker.lastPulseColoredCount = safeColored;
  tracker.lastPulseRatio = fillRatio;
  tracker.lastPulseAtMs = nowMs;
  tracker.pulseCount += 1;
  return {
    shouldPulse: true,
    isComplete: false,
    durationMs: spec.durationMs,
    fillRatio,
  };
}

/**
 * Browser User-Activation Guardrail:
 * Checks `navigator.userActivation?.hasBeenActive` when available so an idle auto-press
 * running before any visitor interaction never logs a Chrome [Intervention] warning,
 * while automatically vibrating normally on idle auto-presses once interacted.
 */
export function canUseVibrationForWave(
  source: OverlayWaveSource,
  nav: (Navigator & { userActivation?: { hasBeenActive?: boolean } }) | undefined =
    typeof navigator !== "undefined"
      ? (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
      : undefined,
): boolean {
  if (!nav || typeof nav.vibrate !== "function") return false;
  if (source === "auto-press" && nav.userActivation && nav.userActivation.hasBeenActive === false) {
    return false;
  }
  return true;
}

export interface FireWavePulseOptions {
  durationMs: number;
  fillRatio: number;
  isComplete: boolean;
  source: OverlayWaveSource;
  enabled?: boolean;
  reducedMotion?: boolean;
}

/**
 * Executes synchronized mobile vibration + desktop Web Audio micro-ticks +
 * visual pill/cursor milestone pulse in a single lightweight helper.
 */
export function fireWaveMilestoneFeedback({
  durationMs,
  fillRatio,
  isComplete,
  source,
  enabled = readStoredHapticsEnabled(),
  reducedMotion = isReducedMotionPreferred(),
}: FireWavePulseOptions): boolean {
  if (!enabled || reducedMotion || durationMs <= 0) return false;

  let firedAny = false;
  try {
    if (canUseVibrationForWave(source)) {
      const ok = navigator.vibrate(Math.max(1, Math.round(durationMs)));
      if (ok !== false) firedAny = true;
    }
  } catch {
    /* ignore unsupported/blocked vibration */
  }

  if (playTactileTick(fillRatio, isComplete, { enabled, reducedMotion })) {
    firedAny = true;
  }

  dispatchWaveMilestone({ fillRatio, isComplete, durationMs });
  return firedAny;
}

/**
 * Immediately halts ongoing hardware vibration and clears desktop visual ripples.
 */
export function stopWaveHapticFeedback(trackers?: readonly WaveHapticTracker[]): void {
  if (trackers) {
    for (let i = 0; i < trackers.length; i++) {
      trackers[i].hapticsFinished = true;
    }
  }
  cancelHaptics();
  dispatchWaveMilestone({ fillRatio: 0, isComplete: false, cancelled: true, durationMs: 0 });
}
