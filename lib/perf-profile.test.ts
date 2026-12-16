import test from "node:test";
import assert from "node:assert/strict";
import {
  applyDamp,
  computeCanvasPixelRatio,
  computeDampFactor,
  detectPerformanceTier,
  getThreeRenderProfile,
  shouldEnableSmoothWheel,
  shouldSkipFrame,
} from "./perf-profile";

test("detectPerformanceTier classifies software WebGL and constrained hardware as low", () => {
  assert.equal(detectPerformanceTier({ isSoftwareGl: true, hardwareConcurrency: 16, deviceMemory: 16 }), "low");
  assert.equal(detectPerformanceTier({ isSoftwareGl: false, hardwareConcurrency: 4, deviceMemory: 8 }), "low");
  assert.equal(detectPerformanceTier({ isSoftwareGl: false, hardwareConcurrency: 8, deviceMemory: 4 }), "low");
  assert.equal(
    detectPerformanceTier({ isSoftwareGl: false, hardwareConcurrency: 6, deviceMemory: 8, isCoarsePointer: true }),
    "low",
  );
});

test("detectPerformanceTier classifies mid-range desktop and flagship mobile as medium", () => {
  assert.equal(
    detectPerformanceTier({ isSoftwareGl: false, hardwareConcurrency: 8, deviceMemory: 8, isCoarsePointer: true }),
    "medium",
  );
  assert.equal(
    detectPerformanceTier({ isSoftwareGl: false, hardwareConcurrency: 6, deviceMemory: 8, viewportWidth: 1440 }),
    "medium",
  );
});

test("detectPerformanceTier classifies capable desktop hardware as high", () => {
  assert.equal(
    detectPerformanceTier({
      isSoftwareGl: false,
      hardwareConcurrency: 12,
      deviceMemory: 16,
      isCoarsePointer: false,
      viewportWidth: 1440,
    }),
    "high",
  );
});

test("getThreeRenderProfile caps DPR and shadows appropriately per tier", () => {
  const low = getThreeRenderProfile("low", 3);
  assert.equal(low.pixelRatio, 1);
  assert.equal(low.antialias, false);
  assert.equal(low.shadowsEnabled, false);

  const med = getThreeRenderProfile("medium", 2);
  assert.equal(med.pixelRatio, 1.35);
  assert.equal(med.shadowMapSize, 512);
  assert.equal(med.shadowsEnabled, true);

  const high = getThreeRenderProfile("high", 2);
  assert.equal(high.pixelRatio, 1.75);
  assert.equal(high.shadowMapSize, 1024);
  assert.equal(high.idleFrameIntervalMs, 0);
});

test("shouldEnableSmoothWheel disables JS wheel hijacking on touch, reduced-motion, and low-end devices", () => {
  assert.equal(shouldEnableSmoothWheel({ prefersReducedMotion: true, isCoarsePointer: false, tier: "high" }), false);
  assert.equal(shouldEnableSmoothWheel({ prefersReducedMotion: false, isCoarsePointer: true, tier: "high" }), false);
  assert.equal(shouldEnableSmoothWheel({ prefersReducedMotion: false, isCoarsePointer: false, tier: "low" }), false);
  assert.equal(shouldEnableSmoothWheel({ prefersReducedMotion: false, isCoarsePointer: false, tier: "medium" }), true);
  assert.equal(shouldEnableSmoothWheel({ prefersReducedMotion: false, isCoarsePointer: false, tier: "high" }), true);
});

test("shouldSkipFrame paces ambient draws while scrolling but never blocks interactive motion", () => {
  // Interactive motion (e.g. zooming, pouring, dragging) always renders immediately
  assert.equal(
    shouldSkipFrame({
      isScrolling: true,
      isInteractive: true,
      nowMs: 1010,
      lastRenderMs: 1000,
      scrollFrameIntervalMs: 80,
      idleFrameIntervalMs: 32,
    }),
    false,
  );

  // Active scroll skips intermediate ambient WebGL draws within budget
  assert.equal(
    shouldSkipFrame({
      isScrolling: true,
      isInteractive: false,
      nowMs: 1040,
      lastRenderMs: 1000,
      scrollFrameIntervalMs: 80,
      idleFrameIntervalMs: 0,
    }),
    true,
  );

  // Once scroll interval passes, frame renders cleanly
  assert.equal(
    shouldSkipFrame({
      isScrolling: true,
      isInteractive: false,
      nowMs: 1085,
      lastRenderMs: 1000,
      scrollFrameIntervalMs: 80,
      idleFrameIntervalMs: 0,
    }),
    false,
  );
});

test("computeCanvasPixelRatio caps low-end devices at 1 and high-end displays at 1.5", () => {
  assert.equal(
    computeCanvasPixelRatio({
      isSoftwareGl: false,
      hardwareConcurrency: 4,
      deviceMemory: 8,
      devicePixelRatio: 2,
    }),
    1,
  );
  assert.equal(
    computeCanvasPixelRatio({
      isSoftwareGl: false,
      hardwareConcurrency: 8,
      deviceMemory: 4,
      devicePixelRatio: 3,
    }),
    1,
  );
  assert.equal(
    computeCanvasPixelRatio({
      isSoftwareGl: false,
      hardwareConcurrency: 8,
      deviceMemory: 8,
      isCoarsePointer: true,
      viewportWidth: 390,
      devicePixelRatio: 3,
    }),
    1.25,
  );
  assert.equal(
    computeCanvasPixelRatio({
      isSoftwareGl: false,
      hardwareConcurrency: 12,
      deviceMemory: 16,
      devicePixelRatio: 2.5,
    }),
    1.5,
  );
});

test("computeDampFactor and applyDamp remain frame-rate independent between 60Hz and 90Hz", () => {
  // 3 steps of 60Hz (50ms) vs 4.5 steps -> compare equal elapsed 1/3s (20 frames @ 60Hz vs 30 frames @ 90Hz)
  let val60 = 0;
  for (let i = 0; i < 20; i++) val60 = applyDamp(val60, 1, 8, 1 / 60);

  let val90 = 0;
  for (let i = 0; i < 30; i++) val90 = applyDamp(val90, 1, 8, 1 / 90);

  assert.ok(Math.abs(val60 - val90) < 0.002);
  assert.ok(computeDampFactor(10, 0.016) > 0 && computeDampFactor(10, 0.016) < 1);
});
