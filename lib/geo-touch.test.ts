import test from "node:test";
import assert from "node:assert/strict";
import {
  computeTouchSpotlightRadius,
  createTouchSpotlightState,
  handleTouchEnd,
  handleTouchMove,
  handleTouchStart,
  MAX_TOUCH_TRAIL_POINTS,
  resetTouchSpotlight,
  sampleTouchSpotlightEnergy,
  stepTouchSpotlight,
  TOUCH_FADE_DURATION_SEC,
  TOUCH_TAP_BOOST,
} from "./geo-touch";

test("computeTouchSpotlightRadius yields 160-185px on mobile viewports for finger occlusion clearance", () => {
  for (const width of [320, 375, 390, 414, 430, 640]) {
    const r = computeTouchSpotlightRadius(width);
    assert.ok(r >= 160 && r <= 185, `Expected ${r}px at width ${width} to fall within 160-185px`);
  }
  const tabletR = computeTouchSpotlightRadius(1024);
  assert.ok(tabletR >= 185 && tabletR <= 220);
});

test("handleTouchStart snaps immediately to coordinates without lerp lag and applies initial boost", () => {
  const state = createTouchSpotlightState();
  handleTouchStart(state, 50, 80);
  handleTouchEnd(state);
  stepTouchSpotlight(state, 0.4);

  // Tapping across screen snaps both x/y and targetX/targetY immediately
  handleTouchStart(state, 310, 620);
  assert.equal(state.active, true);
  assert.equal(state.touching, true);
  assert.equal(state.x, 310);
  assert.equal(state.y, 620);
  assert.equal(state.targetX, 310);
  assert.equal(state.targetY, 620);
  assert.equal(state.opacity, 1);
  assert.equal(state.boost, TOUCH_TAP_BOOST);

  const centerEnergy = sampleTouchSpotlightEnergy(state, 310, 620, 172);
  assert.equal(centerEnergy, TOUCH_TAP_BOOST);
});

test("handleTouchMove maintains a max-8 point swipe trail with spacing threshold", () => {
  const state = createTouchSpotlightState();
  handleTouchStart(state, 40, 100);

  // Micro jitter under spacing threshold should not bloat trail queue
  handleTouchMove(state, 43, 102);
  assert.equal(state.trail.length, 1);

  // Swiping across screen should cap trail cleanly at MAX_TOUCH_TRAIL_POINTS (8)
  for (let step = 1; step <= 14; step++) {
    handleTouchMove(state, 40 + step * 24, 100 + step * 22);
  }
  assert.equal(state.trail.length, MAX_TOUCH_TRAIL_POINTS);

  // Point behind the finger near a recent trail node still illuminates
  const midTrail = state.trail[Math.floor(state.trail.length / 2)];
  const wakeEnergy = sampleTouchSpotlightEnergy(state, midTrail.x, midTrail.y, 172);
  assert.ok(wakeEnergy > 0.2, `Expected trail wake > 0.2, got ${wakeEnergy}`);
});

test("handleTouchEnd fades smoothly via ease-out over 0.65s-0.8s at last touched position and settles to zero", () => {
  const state = createTouchSpotlightState();
  assert.ok(TOUCH_FADE_DURATION_SEC >= 0.65 && TOUCH_FADE_DURATION_SEC <= 0.8);

  handleTouchStart(state, 200, 400);
  handleTouchMove(state, 240, 440);
  stepTouchSpotlight(state, 0.05);
  handleTouchEnd(state);

  const xAtLift = state.x;
  const yAtLift = state.y;

  // Mid-fade (~0.24s in 16ms frames) still glows smoothly at last touched position without snapping off
  for (let i = 0; i < 15; i++) stepTouchSpotlight(state, 0.016);
  assert.equal(state.active, true);
  assert.equal(state.x, xAtLift);
  assert.equal(state.y, yAtLift);
  assert.ok(state.opacity > 0.25 && state.opacity < 0.75);
  assert.ok(sampleTouchSpotlightEnergy(state, xAtLift, yAtLift, 172) > 0.2);

  // After full fade duration (~0.8s total), glow and trail settle cleanly to 0
  for (let i = 0; i < 36; i++) stepTouchSpotlight(state, 0.016);
  assert.equal(state.active, false);
  assert.equal(state.opacity, 0);
  assert.equal(state.trail.length, 0);
  assert.equal(sampleTouchSpotlightEnergy(state, xAtLift, yAtLift, 172), 0);
});

test("resetTouchSpotlight clears glow immediately when switching overlay to none", () => {
  const state = createTouchSpotlightState();
  handleTouchStart(state, 180, 300);
  handleTouchMove(state, 220, 350);
  resetTouchSpotlight(state);
  assert.equal(state.active, false);
  assert.equal(state.opacity, 0);
  assert.equal(state.trail.length, 0);
  assert.equal(sampleTouchSpotlightEnergy(state, 180, 300, 172), 0);
});
