/**
 * Pure diagonal wavefront math and concurrent wave queue utilities for the
 * signature "Lokesh Naidu" top-left-to-bottom-right background overlay sweep.
 *
 * Kept 100% DOM-free so projection math, envelope curves, and queue capping
 * are verified deterministically via node:test.
 */

export const MAX_CONCURRENT_WAVES = 3;
export const WAVE_START_OFFSET = -120;
export const WAVE_END_PADDING = 220;
export const WAVE_SWEEP_DURATION = 1.45;
export const WAVE_HOLD_DURATION = 0.25;
export const WAVE_FADE_DURATION = 0.85;
export const WAVE_EDGE_SOFTNESS = 145;
export const WAVE_CREST_WIDTH = 135;

export type OverlayWaveSource = "manual" | "auto-press";

export interface OverlayWaveOrigin {
  x: number;
  y: number;
  source?: OverlayWaveSource;
}

export interface OverlayWaveState {
  id: number;
  x0: number;
  y0: number;
  /** Unit direction vector from origin (x0, y0) to bottom-right viewport corner (W, H) */
  ux: number;
  uy: number;
  /** Total diagonal span D = hypot(W - x0, H - y0) */
  span: number;
  /** GSAP-driven sweep front position along diagonal (-120 -> D + 220) */
  progress: number;
  /** GSAP-driven global intensity (1 during sweep & hold -> 0 during smooth decay) */
  intensity: number;
  /** True when triggered while overlay was "none", enabling a one-shot grid pass */
  oneShotGrid: boolean;
  /** Origin trigger source so idle auto-press waves check browser userActivation */
  source: OverlayWaveSource;
}

export interface WaveSample {
  /** 0..1 sustained fill energy behind the sweeping wavefront */
  fill: number;
  /** 0..1 luminous flare right on the advancing leading edge */
  crest: number;
  /** 0..1 max intensity among any active one-shot waves (used to fade "none" fallback) */
  oneShotAlpha: number;
}

function clamp01(value: number): number {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Creates an initialized diagonal wave state pointing from the clicked origin (x0, y0)
 * toward the viewport's bottom-right corner (viewportWidth, viewportHeight).
 */
export function createOverlayWave(
  id: number,
  origin: OverlayWaveOrigin,
  viewportWidth: number,
  viewportHeight: number,
  oneShotGrid = false,
): OverlayWaveState {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const x0 = Math.min(safeW, Math.max(0, origin.x));
  const y0 = Math.min(safeH, Math.max(0, origin.y));

  let dx = safeW - x0;
  let dy = safeH - y0;
  let span = Math.hypot(dx, dy);

  if (span < 1) {
    dx = 1;
    dy = 1;
    span = Math.SQRT2;
  }

  return {
    id,
    x0,
    y0,
    ux: dx / span,
    uy: dy / span,
    span,
    progress: WAVE_START_OFFSET,
    intensity: 1,
    oneShotGrid,
    source: origin.source ?? "manual",
  };
}

/**
 * Computes the blended diagonal tide distance for a point (x, y):
 *   p = (x - x0) * ux + (y - y0) * uy
 *   r = hypot(x - x0, y - y0)
 *   d = 0.85 * p + 0.15 * r
 */
export function computeDiagonalProjection(
  x: number,
  y: number,
  wave: Pick<OverlayWaveState, "x0" | "y0" | "ux" | "uy">,
): number {
  const rx = x - wave.x0;
  const ry = y - wave.y0;
  const p = rx * wave.ux + ry * wave.uy;
  const r = Math.hypot(rx, ry);
  return 0.85 * p + 0.15 * r;
}

/**
 * Evaluates a single wave's fill & leading-edge crest energy at position (x, y).
 */
export function evaluateWaveInfluence(
  x: number,
  y: number,
  wave: OverlayWaveState,
): { fill: number; crest: number } {
  const intensity = clamp01(wave.intensity);
  if (intensity <= 0.001) return { fill: 0, crest: 0 };

  const d = computeDiagonalProjection(x, y, wave);

  // Smoothly fills from 0 -> 1 as the wavefront crosses `d`, staying illuminated behind it
  const behindFront = 1 - smoothstep(wave.progress - WAVE_EDGE_SOFTNESS, wave.progress, d);
  const fill = behindFront * intensity;

  // Soft luminous crest band riding right on the advancing leading edge
  const edgeDelta = Math.abs(d - (wave.progress - WAVE_EDGE_SOFTNESS * 0.35));
  const crest =
    edgeDelta < WAVE_CREST_WIDTH
      ? Math.pow(1 - edgeDelta / WAVE_CREST_WIDTH, 2) * intensity
      : 0;

  return { fill, crest };
}

/**
 * Aggregates up to MAX_CONCURRENT_WAVES smoothly so rapid clicks stack naturally.
 */
export function sampleActiveWaves(
  x: number,
  y: number,
  waves: readonly OverlayWaveState[],
): WaveSample {
  if (waves.length === 0) {
    return { fill: 0, crest: 0, oneShotAlpha: 0 };
  }

  let fill = 0;
  let crest = 0;
  let oneShotAlpha = 0;

  for (let i = 0; i < waves.length; i++) {
    const w = waves[i];
    if (w.oneShotGrid && w.intensity > oneShotAlpha) {
      oneShotAlpha = clamp01(w.intensity);
    }
    const sample = evaluateWaveInfluence(x, y, w);
    // Screen blend stacks overlapping waves gently without harsh clipping
    fill = 1 - (1 - fill) * (1 - sample.fill);
    if (sample.crest > crest) crest = sample.crest;
  }

  return {
    fill: clamp01(fill),
    crest: clamp01(crest),
    oneShotAlpha,
  };
}

/**
 * Pure queue insertion capping concurrent waves at `maxConcurrent` (default 3).
 * Returns the evicted oldest wave (if any) so its GSAP timeline can be killed cleanly.
 */
export function enqueueWave<T>(
  queue: readonly T[],
  incoming: T,
  maxConcurrent: number = MAX_CONCURRENT_WAVES,
): { nextQueue: T[]; evicted: T[] } {
  const limit = Math.max(1, maxConcurrent);
  const combined = [...queue, incoming];
  if (combined.length <= limit) {
    return { nextQueue: combined, evicted: [] };
  }
  const overflow = combined.length - limit;
  return {
    nextQueue: combined.slice(overflow),
    evicted: combined.slice(0, overflow),
  };
}
