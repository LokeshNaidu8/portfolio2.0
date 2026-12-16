/**
 * Zero-allocation batching, pre-formatted palette tables, and reusable wave distance buffers
 * for #geo-bg-canvas so full-screen wave animations hold sub-11ms (90Hz) frame times even on
 * low-end mobile GPUs.
 *
 * Kept 100% DOM-free and verified via node:test.
 */

import { rgba, type RgbTuple } from "./geo-overlay";
import {
  MAX_CONCURRENT_WAVES,
  WAVE_CREST_WIDTH,
  WAVE_EDGE_SOFTNESS,
  type OverlayWaveState,
} from "./geo-wave";

export const ALPHA_BUCKET_COUNT = 10;
export const HALO_BUCKET_COUNT = 6;
export const TICK_BUCKET_COUNT = 6;
export const RESTING_EDGE_BUCKETS = 4;

export interface LinkedBucketPool {
  bucketCount: number;
  heads: Int32Array;
  next: Int32Array;
}

export function createLinkedBucketPool(
  bucketCount: number,
  initialCapacity = 256,
): LinkedBucketPool {
  const heads = new Int32Array(bucketCount);
  heads.fill(-1);
  return {
    bucketCount,
    heads,
    next: new Int32Array(Math.max(1, initialCapacity)),
  };
}

export function ensureLinkedBucketCapacity(
  pool: LinkedBucketPool,
  requiredCapacity: number,
): void {
  if (pool.next.length >= requiredCapacity) return;
  pool.next = new Int32Array(Math.max(requiredCapacity, pool.next.length * 2));
}

export function resetLinkedBucketPool(pool: LinkedBucketPool): void {
  pool.heads.fill(-1);
}

export function pushToBucket(
  pool: LinkedBucketPool,
  bucketIdx: number,
  itemIdx: number,
): void {
  pool.next[itemIdx] = pool.heads[bucketIdx];
  pool.heads[bucketIdx] = itemIdx;
}

export function quantizeBucket(
  value: number,
  maxValue: number,
  bucketCount: number,
): number {
  if (value <= 0 || maxValue <= 0 || bucketCount <= 1) return 0;
  const ratio = value >= maxValue ? 1 : value / maxValue;
  const idx = Math.round(ratio * (bucketCount - 1));
  return idx < 0 ? 0 : idx >= bucketCount ? bucketCount - 1 : idx;
}

export interface PaletteColorTable {
  isDark: boolean;
  baseGridStroke: string;
  baseIsoStroke: string;
  baseNodeFill: string;
  baseCrosshairStroke: string;
  /** length = 3 * ALPHA_BUCKET_COUNT */
  fill: string[];
  /** length = 3 * HALO_BUCKET_COUNT */
  halo: string[];
  /** length = HALO_BUCKET_COUNT */
  haloLineWidths: number[];
  /** length = 3 * ALPHA_BUCKET_COUNT */
  border: string[];
  /** length = 3 * TICK_BUCKET_COUNT */
  tick: string[];
  /** length = 3 * ALPHA_BUCKET_COUNT (0.08..0.98 for edges, rings, node cores) */
  intense: string[];
  /** length = 3 * HALO_BUCKET_COUNT (node bloom halos 0.04..0.34) */
  nodeGlow: string[];
  /** length = RESTING_EDGE_BUCKETS for Constellation resting triangulation lines */
  restingEdge: string[];
}

export function buildPaletteColorTable(
  accents: readonly [RgbTuple, RgbTuple, RgbTuple],
  ink: RgbTuple,
  line: RgbTuple,
  isDark: boolean,
): PaletteColorTable {
  const fill: string[] = new Array(3 * ALPHA_BUCKET_COUNT);
  const border: string[] = new Array(3 * ALPHA_BUCKET_COUNT);
  const intense: string[] = new Array(3 * ALPHA_BUCKET_COUNT);
  const halo: string[] = new Array(3 * HALO_BUCKET_COUNT);
  const nodeGlow: string[] = new Array(3 * HALO_BUCKET_COUNT);
  const tick: string[] = new Array(3 * TICK_BUCKET_COUNT);
  const haloLineWidths: number[] = new Array(HALO_BUCKET_COUNT);
  const restingEdge: string[] = new Array(RESTING_EDGE_BUCKETS);

  for (let b = 0; b < ALPHA_BUCKET_COUNT; b++) {
    const t = (b + 1) / ALPHA_BUCKET_COUNT;
    const fillAlpha = 0.02 + t * 0.24; // 0.044 -> 0.26
    const borderAlpha = 0.1 + t * 0.74; // 0.174 -> 0.84
    const intenseAlpha = 0.08 + t * 0.9; // 0.17 -> 0.98
    for (let c = 0; c < 3; c++) {
      const idx = c * ALPHA_BUCKET_COUNT + b;
      fill[idx] = rgba(accents[c], fillAlpha);
      border[idx] = rgba(accents[c], borderAlpha);
      intense[idx] = rgba(accents[c], intenseAlpha);
    }
  }

  for (let b = 0; b < HALO_BUCKET_COUNT; b++) {
    const t = (b + 1) / HALO_BUCKET_COUNT;
    const haloAlpha = 0.04 + t * 0.28; // 0.087 -> 0.32
    const glowAlpha = 0.05 + t * 0.28; // 0.097 -> 0.33
    haloLineWidths[b] = 3.6 + t * 1.5;
    for (let c = 0; c < 3; c++) {
      const idx = c * HALO_BUCKET_COUNT + b;
      halo[idx] = rgba(accents[c], haloAlpha);
      nodeGlow[idx] = rgba(accents[c], glowAlpha);
    }
  }

  for (let b = 0; b < TICK_BUCKET_COUNT; b++) {
    const t = (b + 1) / TICK_BUCKET_COUNT;
    const tickAlpha = 0.12 + t * 0.8; // 0.25 -> 0.92
    for (let c = 0; c < 3; c++) {
      tick[c * TICK_BUCKET_COUNT + b] = rgba(accents[c], tickAlpha);
    }
  }

  const baseColor = isDark ? ink : line;
  const maxRestAlpha = isDark ? 0.065 : 0.28;
  for (let b = 0; b < RESTING_EDGE_BUCKETS; b++) {
    const t = (b + 1) / RESTING_EDGE_BUCKETS;
    restingEdge[b] = rgba(baseColor, t * maxRestAlpha);
  }

  return {
    isDark,
    baseGridStroke: rgba(baseColor, isDark ? 0.055 : 0.42),
    baseIsoStroke: rgba(baseColor, isDark ? 0.055 : 0.36),
    baseNodeFill: rgba(baseColor, isDark ? 0.14 : 0.42),
    baseCrosshairStroke: rgba(baseColor, isDark ? 0.045 : 0.28),
    fill,
    halo,
    haloLineWidths,
    border,
    tick,
    intense,
    nodeGlow,
    restingEdge,
  };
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
 * Exact equivalent of `computeDiagonalProjection` using inline `Math.sqrt`
 * to avoid `Math.hypot` varargs allocation in tight loops.
 */
export function computeDiagonalDistanceFast(
  x: number,
  y: number,
  x0: number,
  y0: number,
  ux: number,
  uy: number,
): number {
  const rx = x - x0;
  const ry = y - y0;
  const p = rx * ux + ry * uy;
  const r = Math.sqrt(rx * rx + ry * ry);
  return 0.85 * p + 0.15 * r;
}

export function evaluateWaveFromDistance(
  d: number,
  waveProgress: number,
  waveIntensity: number,
): { fill: number; crest: number } {
  const intensity = clamp01(waveIntensity);
  if (intensity <= 0.001) return { fill: 0, crest: 0 };

  const behindFront = 1 - smoothstep(waveProgress - WAVE_EDGE_SOFTNESS, waveProgress, d);
  const fill = behindFront * intensity;

  const edgeDelta = Math.abs(d - (waveProgress - WAVE_EDGE_SOFTNESS * 0.35));
  const crest =
    edgeDelta < WAVE_CREST_WIDTH
      ? Math.pow(1 - edgeDelta / WAVE_CREST_WIDTH, 2) * intensity
      : 0;

  return { fill, crest };
}

export interface WaveDistanceSlot {
  waveId: number;
  geometryKey: number;
  driftY: number;
  distances: Float32Array;
}

export interface WaveDistanceCache {
  slots: WaveDistanceSlot[];
  /** Reusable single-frame result written in-place to avoid object allocation */
  sampleResult: {
    fill: number;
    crest: number;
    oneShotAlpha: number;
    latestFillingReached: boolean;
  };
}

export function createWaveDistanceCache(initialCapacity = 256): WaveDistanceCache {
  const slots: WaveDistanceSlot[] = [];
  for (let i = 0; i < MAX_CONCURRENT_WAVES; i++) {
    slots.push({
      waveId: -1,
      geometryKey: -1,
      driftY: Number.NaN,
      distances: new Float32Array(Math.max(1, initialCapacity)),
    });
  }
  return {
    slots,
    sampleResult: {
      fill: 0,
      crest: 0,
      oneShotAlpha: 0,
      latestFillingReached: false,
    },
  };
}

/**
 * Ensures each active static-layout wave has its precomputed diagonal distances ready
 * inside a reusable `Float32Array`. Recomputes ONLY when a new wave spawns, the
 * layout geometry rebuilds, or vertical scroll `driftY` shifts >= 0.5px.
 */
export function prepareStaticWaveDistances(
  cache: WaveDistanceCache,
  waves: readonly OverlayWaveState[],
  count: number,
  geometryKey: number,
  driftY: number,
  getX: (index: number) => number,
  getY: (index: number) => number,
): void {
  const limit = Math.min(waves.length, cache.slots.length);
  for (let wIdx = 0; wIdx < limit; wIdx++) {
    const wave = waves[wIdx];
    const slot = cache.slots[wIdx];
    if (slot.distances.length < count) {
      slot.distances = new Float32Array(Math.max(count, slot.distances.length * 2));
      slot.waveId = -1;
    }

    const driftDelta = Number.isNaN(slot.driftY) ? Infinity : Math.abs(slot.driftY - driftY);
    if (slot.waveId === wave.id && slot.geometryKey === geometryKey && driftDelta < 0.5) {
      continue;
    }

    const { x0, y0, ux, uy } = wave;
    const dists = slot.distances;
    for (let i = 0; i < count; i++) {
      dists[i] = computeDiagonalDistanceFast(getX(i), getY(i), x0, y0, ux, uy);
    }
    slot.waveId = wave.id;
    slot.geometryKey = geometryKey;
    slot.driftY = driftY;
  }
}

/**
 * Samples all active waves for element `index` using precomputed distances (zero allocations,
 * zero `Math.sqrt` calls) and also reports whether `latestFillingWaveId` crossed threshold >= 0.08.
 */
export function sampleWavesFromCache(
  cache: WaveDistanceCache,
  waves: readonly OverlayWaveState[],
  index: number,
  latestFillingWaveId: number,
): {
  fill: number;
  crest: number;
  oneShotAlpha: number;
  latestFillingReached: boolean;
} {
  const out = cache.sampleResult;
  out.fill = 0;
  out.crest = 0;
  out.oneShotAlpha = 0;
  out.latestFillingReached = false;

  const limit = Math.min(waves.length, cache.slots.length);
  for (let wIdx = 0; wIdx < limit; wIdx++) {
    const w = waves[wIdx];
    const intensity = clamp01(w.intensity);
    if (w.oneShotGrid && intensity > out.oneShotAlpha) {
      out.oneShotAlpha = intensity;
    }
    if (intensity <= 0.001) continue;

    const d = cache.slots[wIdx].distances[index];
    const behindFront = 1 - smoothstep(w.progress - WAVE_EDGE_SOFTNESS, w.progress, d);
    const waveFill = behindFront * intensity;

    if (w.id === latestFillingWaveId && waveFill >= 0.08) {
      out.latestFillingReached = true;
    }

    const edgeDelta = Math.abs(d - (w.progress - WAVE_EDGE_SOFTNESS * 0.35));
    const waveCrest =
      edgeDelta < WAVE_CREST_WIDTH
        ? Math.pow(1 - edgeDelta / WAVE_CREST_WIDTH, 2) * intensity
        : 0;

    out.fill = 1 - (1 - out.fill) * (1 - waveFill);
    if (waveCrest > out.crest) out.crest = waveCrest;
  }

  out.fill = clamp01(out.fill);
  out.crest = clamp01(out.crest);
  return out;
}
