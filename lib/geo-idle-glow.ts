/**
 * Pure, DOM-free ambient idle glow scheduler for #geo-bg-canvas.
 *
 * When the user is stationary (no pointer movement and no scroll for IDLE_DELAY_MS),
 * random tiles, isometric diamonds, constellation nodes, or radial rings softly
 * fade in, breathe at peak, and fade out with C1-continuous cosine easing.
 *
 * When the user moves the mouse or scrolls:
 * - New random sparks stop spawning immediately.
 * - Existing sparks NEVER snap off; any spark mid-rise smoothly pivots into a
 *   graceful fade-out from its exact current intensity, and fading sparks glide
 *   smoothly to zero over ~0.9–1.3s.
 */

export const IDLE_DELAY_MS = 1250;

export interface IdleGlowSpark {
  id: number;
  index: number;
  age: number;
  fadeIn: number;
  hold: number;
  fadeOut: number;
  peak: number;
  /** Optional polar angle (radians) used by the Radial preset for sector glow */
  angle: number;
  /** Set when winding down from an active interrupt so fade-out starts smoothly from current level */
  windingDown: boolean;
  windDownStartIntensity: number;
  windDownAge: number;
  windDownDuration: number;
}

export interface IdleGlowConfig {
  maxConcurrent: number;
  spawnIntervalMin: number;
  spawnIntervalMax: number;
  fadeInRange: [number, number];
  holdRange: [number, number];
  fadeOutRange: [number, number];
  peakRange: [number, number];
  windDownDuration: number;
}

export interface IdleGlowSystem {
  sparks: IdleGlowSpark[];
  nextSpawnIn: number;
  nextId: number;
}

export const OVERLAY_IDLE_CONFIGS = {
  grid: {
    maxConcurrent: 10,
    spawnIntervalMin: 0.24,
    spawnIntervalMax: 0.48,
    fadeInRange: [0.95, 1.45] as [number, number],
    holdRange: [0.55, 1.05] as [number, number],
    fadeOutRange: [1.3, 1.85] as [number, number],
    peakRange: [0.68, 0.96] as [number, number],
    windDownDuration: 1.25,
  },
  isometric: {
    maxConcurrent: 10,
    spawnIntervalMin: 0.24,
    spawnIntervalMax: 0.48,
    fadeInRange: [0.95, 1.45] as [number, number],
    holdRange: [0.55, 1.05] as [number, number],
    fadeOutRange: [1.3, 1.85] as [number, number],
    peakRange: [0.68, 0.96] as [number, number],
    windDownDuration: 1.25,
  },
  constellation: {
    maxConcurrent: 8,
    spawnIntervalMin: 0.28,
    spawnIntervalMax: 0.56,
    fadeInRange: [0.9, 1.35] as [number, number],
    holdRange: [0.55, 1.05] as [number, number],
    fadeOutRange: [1.3, 1.85] as [number, number],
    peakRange: [0.72, 0.98] as [number, number],
    windDownDuration: 1.25,
  },
  radial: {
    maxConcurrent: 3,
    spawnIntervalMin: 0.52,
    spawnIntervalMax: 0.95,
    fadeInRange: [1.05, 1.55] as [number, number],
    holdRange: [0.65, 1.15] as [number, number],
    fadeOutRange: [1.4, 1.95] as [number, number],
    peakRange: [0.72, 0.98] as [number, number],
    windDownDuration: 1.35,
  },
} satisfies Record<string, IdleGlowConfig>;

function cosineEaseIn(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

function cosineEaseOut(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 + 0.5 * Math.cos(Math.PI * c);
}

function randRange(min: number, max: number, rng: () => number): number {
  return min + (max - min) * rng();
}

export function createIdleGlowSystem(): IdleGlowSystem {
  return {
    sparks: [],
    nextSpawnIn: 0.15,
    nextId: 1,
  };
}

/**
 * Computes the current normalized glow intensity [0, peak] for a single spark
 * using C1-smooth cosine envelopes so transitions never snap or flicker.
 */
export function evaluateSparkIntensity(spark: IdleGlowSpark): number {
  if (spark.windingDown) {
    if (spark.windDownDuration <= 0 || spark.windDownAge >= spark.windDownDuration) {
      return 0;
    }
    const progress = spark.windDownAge / spark.windDownDuration;
    return spark.windDownStartIntensity * cosineEaseOut(progress);
  }

  const { age, fadeIn, hold, fadeOut, peak } = spark;
  if (age <= 0) return 0;

  if (age < fadeIn) {
    return peak * cosineEaseIn(age / fadeIn);
  }
  const afterHold = fadeIn + hold;
  if (age < afterHold) {
    return peak;
  }
  const total = afterHold + fadeOut;
  if (age < total) {
    return peak * cosineEaseOut((age - afterHold) / fadeOut);
  }
  return 0;
}

export function isSparkFinished(spark: IdleGlowSpark): boolean {
  if (spark.windingDown) {
    return spark.windDownAge >= spark.windDownDuration;
  }
  return spark.age >= spark.fadeIn + spark.hold + spark.fadeOut;
}

/**
 * Transitions every active spark smoothly into wind-down mode starting from its
 * exact current intensity, guaranteeing zero visual jump when mouse/scroll begins.
 */
export function beginSmoothWindDown(
  system: IdleGlowSystem,
  windDownDuration = 1.05,
): void {
  for (let i = 0; i < system.sparks.length; i++) {
    const s = system.sparks[i];
    if (s.windingDown) continue;
    const current = evaluateSparkIntensity(s);
    if (current <= 0.002) {
      s.windingDown = true;
      s.windDownStartIntensity = 0;
      s.windDownAge = windDownDuration;
      s.windDownDuration = windDownDuration;
      continue;
    }
    // Scale wind-down duration gently so faint sparks don't linger artificially while
    // bright sparks glide smoothly down over ~0.95–1.15s.
    const ratio = Math.max(0.45, Math.min(1, current / Math.max(0.01, s.peak)));
    s.windingDown = true;
    s.windDownStartIntensity = current;
    s.windDownAge = 0;
    s.windDownDuration = windDownDuration * (0.65 + 0.35 * ratio);
  }
}

/**
 * Advances the idle glow system by `dt` seconds.
 * - When `isIdle` is true, spawns staggered random sparks from `candidateIndices`
 *   (avoiding already glowing indices) up to `config.maxConcurrent`.
 * - When `isIdle` is false, initiates smooth wind-down on active sparks and does not
 *   spawn new ones until the page becomes static again.
 */
export function stepIdleGlowSystem(
  system: IdleGlowSystem,
  dt: number,
  isIdle: boolean,
  candidateIndices: ArrayLike<number>,
  config: IdleGlowConfig,
  rng: () => number = Math.random,
): void {
  const safeDt = Math.max(0, Math.min(0.1, dt));

  if (!isIdle && system.sparks.length > 0) {
    beginSmoothWindDown(system, config.windDownDuration);
  }

  // Advance all sparks and prune completed ones
  let writeIdx = 0;
  for (let i = 0; i < system.sparks.length; i++) {
    const s = system.sparks[i];
    if (s.windingDown) {
      s.windDownAge += safeDt;
    } else {
      s.age += safeDt;
    }
    if (!isSparkFinished(s)) {
      system.sparks[writeIdx++] = s;
    }
  }
  system.sparks.length = writeIdx;

  if (!isIdle) {
    // Reset spawn countdown so resuming idle feels calm and immediate
    system.nextSpawnIn = Math.min(system.nextSpawnIn, 0.22);
    return;
  }

  if (candidateIndices.length === 0 || system.sparks.length >= config.maxConcurrent) {
    return;
  }

  system.nextSpawnIn -= safeDt;
  if (system.nextSpawnIn > 0) return;

  // Build occupied set so two sparks don't stack on the exact same tile/node/ring
  const occupied = new Set<number>();
  for (let i = 0; i < system.sparks.length; i++) {
    occupied.add(system.sparks[i].index);
  }

  const available: number[] = [];
  for (let i = 0; i < candidateIndices.length; i++) {
    const idx = candidateIndices[i];
    if (!occupied.has(idx)) available.push(idx);
  }

  if (available.length > 0) {
    const chosen = available[Math.floor(rng() * available.length) % available.length];
    system.sparks.push({
      id: system.nextId++,
      index: chosen,
      age: 0,
      fadeIn: randRange(config.fadeInRange[0], config.fadeInRange[1], rng),
      hold: randRange(config.holdRange[0], config.holdRange[1], rng),
      fadeOut: randRange(config.fadeOutRange[0], config.fadeOutRange[1], rng),
      peak: randRange(config.peakRange[0], config.peakRange[1], rng),
      angle: rng() * Math.PI * 2,
      windingDown: false,
      windDownStartIntensity: 0,
      windDownAge: 0,
      windDownDuration: config.windDownDuration,
    });
  }

  system.nextSpawnIn = randRange(config.spawnIntervalMin, config.spawnIntervalMax, rng);
}

/**
 * Convenience helper to sample the maximum idle glow intensity for a given target index.
 */
export function buildIdleIntensityMap(system: IdleGlowSystem): Map<number, IdleGlowSpark & { intensity: number }> {
  const map = new Map<number, IdleGlowSpark & { intensity: number }>();
  for (let i = 0; i < system.sparks.length; i++) {
    const s = system.sparks[i];
    const intensity = evaluateSparkIntensity(s);
    if (intensity <= 0.002) continue;
    const prev = map.get(s.index);
    if (!prev || intensity > prev.intensity) {
      map.set(s.index, { ...s, intensity });
    }
  }
  return map;
}

/**
 * Zero-allocation variant for hot canvas animation loops: writes peak idle glow
 * intensities directly into a caller-owned `Float32Array` indexed by tile/node/ring ID
 * and returns `{ maxGlow, activeSparkRefCount }`.
 */
export function fillIdleIntensityArray(
  system: IdleGlowSystem,
  outIntensities: Float32Array,
  outAngles?: Float32Array,
): number {
  outIntensities.fill(0);
  let maxGlow = 0;
  for (let i = 0; i < system.sparks.length; i++) {
    const s = system.sparks[i];
    if (s.index < 0 || s.index >= outIntensities.length) continue;
    const intensity = evaluateSparkIntensity(s);
    if (intensity <= 0.002) continue;
    if (intensity > outIntensities[s.index]) {
      outIntensities[s.index] = intensity;
      if (outAngles) outAngles[s.index] = s.angle;
      if (intensity > maxGlow) maxGlow = intensity;
    }
  }
  return maxGlow;
}
