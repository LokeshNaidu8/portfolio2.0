import test from "node:test";
import assert from "node:assert/strict";
import {
  computeDiagonalProjection,
  createOverlayWave,
  enqueueWave,
  evaluateWaveInfluence,
  MAX_CONCURRENT_WAVES,
  sampleActiveWaves,
  WAVE_END_PADDING,
  WAVE_START_OFFSET,
} from "./geo-wave";

test("createOverlayWave computes normalized top-left to bottom-right diagonal vector and span", () => {
  const wave = createOverlayWave(1, { x: 100, y: 50 }, 1440, 900, false);
  const expectedSpan = Math.hypot(1440 - 100, 900 - 50);

  assert.ok(Math.abs(wave.span - expectedSpan) < 0.001);
  assert.ok(Math.abs(Math.hypot(wave.ux, wave.uy) - 1) < 0.0001);
  assert.ok(wave.ux > 0 && wave.uy > 0);
  assert.equal(wave.progress, WAVE_START_OFFSET);
  assert.equal(wave.intensity, 1);
  assert.equal(wave.oneShotGrid, false);
});

test("computeDiagonalProjection increases monotonically from top-left origin to bottom-right corner", () => {
  const wave = createOverlayWave(1, { x: 96, y: 42 }, 1440, 900);
  const dOrigin = computeDiagonalProjection(96, 42, wave);
  const dMid = computeDiagonalProjection(720, 450, wave);
  const dCorner = computeDiagonalProjection(1440, 900, wave);

  assert.equal(dOrigin, 0);
  assert.ok(dMid > dOrigin);
  assert.ok(dCorner > dMid);
  assert.ok(Math.abs(dCorner - wave.span) < 0.001);
});

test("evaluateWaveInfluence fills cells behind leading edge and decays smoothly with intensity", () => {
  const wave = createOverlayWave(1, { x: 80, y: 40 }, 1440, 900);

  // Before sweep enters: cell at center is unlit
  const before = evaluateWaveInfluence(720, 450, wave);
  assert.equal(before.fill, 0);

  // Mid-sweep past center: top-left is lit, bottom-right still dark
  wave.progress = wave.span * 0.55;
  const topLeft = evaluateWaveInfluence(180, 120, wave);
  const bottomRight = evaluateWaveInfluence(1400, 880, wave);
  assert.ok(topLeft.fill > 0.95);
  assert.equal(bottomRight.fill, 0);

  // End of sweep: entire viewport filled
  wave.progress = wave.span + WAVE_END_PADDING;
  const fullCorner = evaluateWaveInfluence(1440, 900, wave);
  assert.equal(fullCorner.fill, 1);

  // During decay phase: fill scales proportionally down to 0
  wave.intensity = 0.35;
  assert.ok(Math.abs(evaluateWaveInfluence(1440, 900, wave).fill - 0.35) < 0.001);
  wave.intensity = 0;
  assert.equal(evaluateWaveInfluence(1440, 900, wave).fill, 0);
});

test("enqueueWave caps concurrent waves at MAX_CONCURRENT_WAVES (3) and evicts oldest cleanly", () => {
  assert.equal(MAX_CONCURRENT_WAVES, 3);
  const q1 = enqueueWave([], "w1");
  const q2 = enqueueWave(q1.nextQueue, "w2");
  const q3 = enqueueWave(q2.nextQueue, "w3");
  assert.deepEqual(q3.nextQueue, ["w1", "w2", "w3"]);
  assert.deepEqual(q3.evicted, []);

  const q4 = enqueueWave(q3.nextQueue, "w4");
  assert.deepEqual(q4.nextQueue, ["w2", "w3", "w4"]);
  assert.deepEqual(q4.evicted, ["w1"]);
});

test("sampleActiveWaves blends overlapping waves smoothly and reports oneShotAlpha", () => {
  const w1 = createOverlayWave(1, { x: 80, y: 40 }, 1440, 900, true);
  const w2 = createOverlayWave(2, { x: 80, y: 40 }, 1440, 900, false);
  w1.progress = w1.span + WAVE_END_PADDING;
  w1.intensity = 0.6;
  w2.progress = w2.span + WAVE_END_PADDING;
  w2.intensity = 0.5;

  const sample = sampleActiveWaves(700, 400, [w1, w2]);
  // Screen blend of 0.6 and 0.5 = 1 - (0.4 * 0.5) = 0.8
  assert.ok(Math.abs(sample.fill - 0.8) < 0.001);
  assert.equal(sample.oneShotAlpha, 0.6);
});
