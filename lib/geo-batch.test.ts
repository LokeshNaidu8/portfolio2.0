import test from "node:test";
import assert from "node:assert/strict";
import {
  ALPHA_BUCKET_COUNT,
  buildPaletteColorTable,
  computeDiagonalDistanceFast,
  createLinkedBucketPool,
  createWaveDistanceCache,
  ensureLinkedBucketCapacity,
  evaluateWaveFromDistance,
  HALO_BUCKET_COUNT,
  prepareStaticWaveDistances,
  pushToBucket,
  quantizeBucket,
  resetLinkedBucketPool,
  sampleWavesFromCache,
} from "./geo-batch";
import {
  computeDiagonalProjection,
  createOverlayWave,
  evaluateWaveInfluence,
  sampleActiveWaves,
  WAVE_END_PADDING,
} from "./geo-wave";

test("LinkedBucketPool pushes, iterates, resets, and grows cleanly with zero allocations", () => {
  const pool = createLinkedBucketPool(6, 4);
  ensureLinkedBucketCapacity(pool, 10);
  assert.ok(pool.next.length >= 10);

  resetLinkedBucketPool(pool);
  pushToBucket(pool, 2, 1);
  pushToBucket(pool, 2, 5);
  pushToBucket(pool, 2, 8);
  pushToBucket(pool, 4, 3);

  const collected2: number[] = [];
  for (let idx = pool.heads[2]; idx !== -1; idx = pool.next[idx]) {
    collected2.push(idx);
  }
  assert.deepEqual(collected2, [8, 5, 1]);
  assert.equal(pool.heads[4], 3);
  assert.equal(pool.heads[0], -1);

  resetLinkedBucketPool(pool);
  assert.equal(pool.heads[2], -1);
});

test("quantizeBucket maps values cleanly across bucket range", () => {
  assert.equal(quantizeBucket(0, 1, 10), 0);
  assert.equal(quantizeBucket(0.5, 1, 10), 5);
  assert.equal(quantizeBucket(1, 1, 10), 9);
  assert.equal(quantizeBucket(5, 1, 10), 9);
});

test("buildPaletteColorTable precomputes all accent and resting color strings", () => {
  const table = buildPaletteColorTable(
    [
      { r: 34, g: 211, b: 238 },
      { r: 245, g: 158, b: 11 },
      { r: 217, g: 70, b: 239 },
    ],
    { r: 242, g: 245, b: 249 },
    { r: 64, g: 72, b: 92 },
    true,
  );
  assert.equal(table.fill.length, 3 * ALPHA_BUCKET_COUNT);
  assert.equal(table.border.length, 3 * ALPHA_BUCKET_COUNT);
  assert.equal(table.halo.length, 3 * HALO_BUCKET_COUNT);
  assert.ok(table.fill[0].startsWith("rgba(34, 211, 238,"));
  assert.ok(table.baseGridStroke.startsWith("rgba(242, 245, 249,"));
});

test("cached wave distances and sampleWavesFromCache match exact evaluateWaveInfluence & sampleActiveWaves", () => {
  const coords = [
    { x: 40, y: 40 },
    { x: 520, y: 310 },
    { x: 1380, y: 860 },
  ];
  const w1 = createOverlayWave(10, { x: 80, y: 40 }, 1440, 900, false);
  const w2 = createOverlayWave(11, { x: 120, y: 50 }, 1440, 900, true);
  w1.progress = w1.span * 0.55;
  w2.progress = w2.span + WAVE_END_PADDING;
  w2.intensity = 0.5;

  const cache = createWaveDistanceCache(8);
  prepareStaticWaveDistances(
    cache,
    [w1, w2],
    coords.length,
    1,
    0,
    (i) => coords[i].x,
    (i) => coords[i].y,
  );

  for (let i = 0; i < coords.length; i++) {
    const fastD = computeDiagonalDistanceFast(coords[i].x, coords[i].y, w1.x0, w1.y0, w1.ux, w1.uy);
    const exactD = computeDiagonalProjection(coords[i].x, coords[i].y, w1);
    assert.ok(Math.abs(fastD - exactD) < 1e-6);

    const singleFast = evaluateWaveFromDistance(fastD, w1.progress, w1.intensity);
    const singleExact = evaluateWaveInfluence(coords[i].x, coords[i].y, w1);
    assert.ok(Math.abs(singleFast.fill - singleExact.fill) < 1e-5);
    assert.ok(Math.abs(singleFast.crest - singleExact.crest) < 1e-5);

    const sampledCached = sampleWavesFromCache(cache, [w1, w2], i, w1.id);
    const sampledExact = sampleActiveWaves(coords[i].x, coords[i].y, [w1, w2]);
    assert.ok(Math.abs(sampledCached.fill - sampledExact.fill) < 1e-5);
    assert.ok(Math.abs(sampledCached.crest - sampledExact.crest) < 1e-5);
    assert.equal(sampledCached.oneShotAlpha, sampledExact.oneShotAlpha);
    assert.equal(sampledCached.latestFillingReached, singleExact.fill >= 0.08);
  }
});
