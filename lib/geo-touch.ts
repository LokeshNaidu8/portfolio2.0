import { computeProximityFalloff } from "./geo-overlay";

export const MAX_TOUCH_TRAIL_POINTS = 8;
export const TOUCH_TRAIL_MIN_SPACING_PX = 14;
export const TOUCH_TRAIL_LIFE_SEC = 0.54;
export const TOUCH_FADE_DURATION_SEC = 0.72;
export const TOUCH_TAP_BOOST = 1.15;
export const TOUCH_BOOST_DECAY_RATE = 5.5;

export interface TouchTrailPoint {
  x: number;
  y: number;
  age: number;
  life: number;
}

export interface TouchSpotlightState {
  active: boolean;
  touching: boolean;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  opacity: number;
  boost: number;
  fadeAge: number;
  fadeDuration: number;
  trail: TouchTrailPoint[];
}

/**
 * Finger-occlusion-aware spotlight radius:
 * - Mobile viewports (<= 640px): ~160px-185px so illuminated tiles extend cleanly past the fingertip
 * - Larger touchscreens (> 640px): scales gently up to 220px
 */
export function computeTouchSpotlightRadius(viewportWidth: number): number {
  const safeWidth = Math.max(240, viewportWidth || 390);
  if (safeWidth <= 640) {
    return Math.round(Math.min(185, Math.max(160, 152 + safeWidth * 0.05)));
  }
  return Math.round(Math.min(220, Math.max(185, 152 + safeWidth * 0.05)));
}

export function createTouchSpotlightState(
  fadeDuration = TOUCH_FADE_DURATION_SEC,
): TouchSpotlightState {
  return {
    active: false,
    touching: false,
    x: -9999,
    y: -9999,
    targetX: -9999,
    targetY: -9999,
    opacity: 0,
    boost: 1,
    fadeAge: 0,
    fadeDuration,
    trail: [],
  };
}

export function resetTouchSpotlight(state: TouchSpotlightState): void {
  state.active = false;
  state.touching = false;
  state.opacity = 0;
  state.boost = 1;
  state.fadeAge = 0;
  state.trail.length = 0;
}

/**
 * Immediately snaps both current and target spotlight coordinates to the touched point
 * (bypassing prior lerp lag) and triggers the initial ~1.15x tap illumination boost.
 */
export function handleTouchStart(
  state: TouchSpotlightState,
  x: number,
  y: number,
): void {
  state.active = true;
  state.touching = true;
  state.x = x;
  state.y = y;
  state.targetX = x;
  state.targetY = y;
  state.opacity = 1;
  state.boost = TOUCH_TAP_BOOST;
  state.fadeAge = 0;
  state.trail.length = 0;
  state.trail.push({ x, y, age: 0, life: TOUCH_TRAIL_LIFE_SEC });
}

/**
 * Updates the active touch coordinates and records up to 8 spaced trail points
 * to leave a soft luminous geometric wake while swiping or scrolling.
 */
export function handleTouchMove(
  state: TouchSpotlightState,
  x: number,
  y: number,
): void {
  if (!state.active) {
    handleTouchStart(state, x, y);
    return;
  }

  state.touching = true;
  state.targetX = x;
  state.targetY = y;
  state.opacity = 1;
  state.fadeAge = 0;

  const last = state.trail[state.trail.length - 1];
  const dist = last ? Math.hypot(x - last.x, y - last.y) : Infinity;
  if (dist >= TOUCH_TRAIL_MIN_SPACING_PX) {
    state.trail.push({ x, y, age: 0, life: TOUCH_TRAIL_LIFE_SEC });
    while (state.trail.length > MAX_TOUCH_TRAIL_POINTS) {
      state.trail.shift();
    }
  }
}

/**
 * Starts the smooth 0.65s-0.8s ease-out fade at the last touched position on finger lift.
 */
export function handleTouchEnd(state: TouchSpotlightState): void {
  if (!state.active || !state.touching) return;
  state.touching = false;
  state.fadeAge = 0;
}

/**
 * Advances touch tracking, boost decay, trail lifetimes, and post-lift ease-out fade.
 */
export function stepTouchSpotlight(
  state: TouchSpotlightState,
  dtSec: number,
): void {
  if (!state.active) return;

  const dt = Math.min(0.1, Math.max(0.001, dtSec));

  if (state.touching) {
    // Crisp, low-latency finger following during drag/scroll
    const followAlpha = 1 - Math.exp(-32 * dt);
    state.x += (state.targetX - state.x) * followAlpha;
    state.y += (state.targetY - state.y) * followAlpha;
  }

  if (state.boost > 1) {
    const boostDecay = Math.exp(-TOUCH_BOOST_DECAY_RATE * dt);
    state.boost = 1 + (state.boost - 1) * boostDecay;
    if (state.boost < 1.003) state.boost = 1;
  }

  // Age & compact trail points in-place (zero allocations)
  let writeIdx = 0;
  for (let i = 0; i < state.trail.length; i++) {
    const pt = state.trail[i];
    pt.age += dt;
    if (pt.age < pt.life) {
      state.trail[writeIdx++] = pt;
    }
  }
  state.trail.length = writeIdx;

  if (!state.touching) {
    state.fadeAge += dt;
    const progress = Math.min(1, state.fadeAge / Math.max(0.01, state.fadeDuration));
    // Smooth quadratic ease-out fade from 1 -> 0
    const inv = 1 - progress;
    state.opacity = inv * inv;

    if (progress >= 1 && state.trail.length === 0) {
      resetTouchSpotlight(state);
    }
  }
}

/**
 * Computes normalized geometric tile/node illumination at (px, py) from both the
 * active touch spotlight and its fading swipe trail points.
 */
export function sampleTouchSpotlightEnergy(
  state: TouchSpotlightState,
  px: number,
  py: number,
  radius: number,
): number {
  if (!state.active || (state.opacity <= 0.002 && state.trail.length === 0)) {
    return 0;
  }

  let best = 0;
  if (state.opacity > 0.002) {
    const head =
      computeProximityFalloff(px - state.x, py - state.y, radius) *
      state.opacity *
      state.boost;
    if (head > best) best = head;
  }

  const fadeFactor = state.touching ? 1 : Math.max(0.25, state.opacity);
  for (let i = 0; i < state.trail.length; i++) {
    const pt = state.trail[i];
    const remaining = Math.max(0, 1 - pt.age / pt.life);
    const trailStrength = remaining * remaining * 0.72 * fadeFactor;
    if (trailStrength <= 0.005) continue;

    const trailRadius = radius * (0.62 + 0.22 * remaining);
    const wake =
      computeProximityFalloff(px - pt.x, py - pt.y, trailRadius) * trailStrength;
    if (wake > best) best = wake;
  }

  return Math.min(TOUCH_TAP_BOOST, best);
}
