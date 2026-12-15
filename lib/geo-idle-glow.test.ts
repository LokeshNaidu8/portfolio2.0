import test from "node:test";
import assert from "node:assert/strict";
import {
  IDLE_DELAY_MS,
  OVERLAY_IDLE_CONFIGS,
  beginSmoothWindDown,
  buildIdleIntensityMap,
  createIdleGlowSystem,
  evaluateSparkIntensity,
  stepIdleGlowSystem,
} from "./geo-idle-glow";

function makeRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test("IDLE_DELAY_MS is a calm static threshold (~1–2s)", () => {
  assert.ok(IDLE_DELAY_MS >= 1000 && IDLE_DELAY_MS <= 2000);
});

test("evaluateSparkIntensity follows C1-smooth rise, hold plateau, and fade-out to zero", () => {
  const spark = {
    id: 1,
    index: 3,
    age: 0,
    fadeIn: 1.0,
    hold: 0.5,
    fadeOut: 1.0,
    peak: 0.8,
    angle: 0,
    windingDown: false,
    windDownStartIntensity: 0,
    windDownAge: 0,
    windDownDuration: 1.0,
  };

  assert.equal(evaluateSparkIntensity({ ...spark, age: 0 }), 0);
  const midRise = evaluateSparkIntensity({ ...spark, age: 0.5 });
  assert.ok(Math.abs(midRise - 0.4) < 0.001, `Expected 0.4 at mid-rise, got ${midRise}`);
  assert.equal(evaluateSparkIntensity({ ...spark, age: 1.25 }), 0.8);
  const midFall = evaluateSparkIntensity({ ...spark, age: 2.0 });
  assert.ok(Math.abs(midFall - 0.4) < 0.001, `Expected 0.4 at mid-fall, got ${midFall}`);
  assert.equal(evaluateSparkIntensity({ ...spark, age: 2.5 }), 0);
});

test("idle mode spawns distinct random sparks capped at maxConcurrent", () => {
  const sys = createIdleGlowSystem();
  const rng = makeRng(7);
  const candidates = Array.from({ length: 40 }, (_, i) => i);
  const cfg = OVERLAY_IDLE_CONFIGS.grid;

  for (let frame = 0; frame < 300; frame++) {
    stepIdleGlowSystem(sys, 0.033, true, candidates, cfg, rng);
    assert.ok(sys.sparks.length <= cfg.maxConcurrent);
    const unique = new Set(sys.sparks.map((s) => s.index));
    assert.equal(unique.size, sys.sparks.length, "Active sparks must target distinct tiles");
  }
  assert.ok(sys.sparks.length >= 3, "Should sustain multiple softly glowing tiles while idle");
});

test("activity interrupts do NOT stop glow instantly — sparks smoothly wind down without jump", () => {
  const sys = createIdleGlowSystem();
  const rng = makeRng(19);
  const candidates = Array.from({ length: 30 }, (_, i) => i);
  const cfg = OVERLAY_IDLE_CONFIGS.grid;

  // Let idle glow build up for ~2.5s
  for (let i = 0; i < 75; i++) {
    stepIdleGlowSystem(sys, 0.033, true, candidates, cfg, rng);
  }
  assert.ok(sys.sparks.length >= 2);

  // Capture exact intensities right before mouse moves
  const before = new Map(sys.sparks.map((s) => [s.id, evaluateSparkIntensity(s)]));
  const countBefore = sys.sparks.length;

  // Mouse moves (isIdle = false) for one frame (16ms)
  stepIdleGlowSystem(sys, 0.016, false, candidates, cfg, rng);

  // Sparks must NOT instantly vanish!
  assert.ok(sys.sparks.length > 0, "Sparks must still be glowing smoothly right after mouse moves");
  assert.ok(sys.sparks.length <= countBefore, "No new sparks may spawn when user is active");

  // Continuity check: intensity delta across the interrupt boundary must be tiny (< 0.03)
  for (const s of sys.sparks) {
    const prev = before.get(s.id) ?? 0;
    const now = evaluateSparkIntensity(s);
    assert.equal(s.windingDown, true);
    assert.ok(now <= prev + 0.001, "Wind-down must never spike upward");
    assert.ok(prev - now < 0.04, `Expected smooth continuity, jumped from ${prev} to ${now}`);
  }

  // Advance 1.6s while active -> all sparks finish smoothly winding down to zero
  for (let i = 0; i < 50; i++) {
    stepIdleGlowSystem(sys, 0.033, false, candidates, cfg, rng);
  }
  assert.equal(sys.sparks.length, 0, "All sparks must finish smoothly fading out");
  assert.equal(buildIdleIntensityMap(sys).size, 0);
});

test("beginSmoothWindDown preserves exact intensity at t=0", () => {
  const sys = createIdleGlowSystem();
  sys.sparks.push({
    id: 1,
    index: 5,
    age: 0.6,
    fadeIn: 1.2,
    hold: 0.5,
    fadeOut: 1.4,
    peak: 0.75,
    angle: 1.2,
    windingDown: false,
    windDownStartIntensity: 0,
    windDownAge: 0,
    windDownDuration: 1.0,
  });
  const pre = evaluateSparkIntensity(sys.sparks[0]);
  beginSmoothWindDown(sys, 1.0);
  const post = evaluateSparkIntensity(sys.sparks[0]);
  assert.ok(Math.abs(pre - post) < 1e-6, "Transition into wind-down must have zero discontinuity");
});
