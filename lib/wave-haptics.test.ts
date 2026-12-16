import test from "node:test";
import assert from "node:assert/strict";
import {
  WAVE_COMPLETION_PULSE_MS,
  WAVE_OPENING_PULSE_MS,
  canUseVibrationForWave,
  computeWavePulseSpec,
  createWaveHapticTracker,
  evaluateWaveHapticStep,
  fireWaveMilestoneFeedback,
  stopWaveHapticFeedback,
  subscribeWaveMilestones,
  type WaveMilestoneEvent,
} from "./wave-haptics";

test("computeWavePulseSpec escalates cleanly across 0-25%, 25-65%, and 65-99% tile ratios", () => {
  const earlyStart = computeWavePulseSpec(0.02);
  assert.ok(earlyStart.durationMs >= 4 && earlyStart.durationMs <= 6);
  assert.equal(earlyStart.minIntervalMs, 115);

  const earlyEnd = computeWavePulseSpec(0.24);
  assert.ok(earlyEnd.durationMs >= 4 && earlyEnd.durationMs <= 6);
  assert.equal(earlyEnd.minIntervalMs, 115);

  const midStart = computeWavePulseSpec(0.26);
  const midEnd = computeWavePulseSpec(0.64);
  assert.ok(midStart.durationMs >= 7 && midStart.durationMs <= 11);
  assert.ok(midEnd.durationMs >= 7 && midEnd.durationMs <= 11);
  assert.equal(midStart.minIntervalMs, 95);

  const lateStart = computeWavePulseSpec(0.66);
  const lateEnd = computeWavePulseSpec(0.99);
  assert.ok(lateStart.durationMs >= 12 && lateStart.durationMs <= 16);
  assert.ok(lateEnd.durationMs >= 12 && lateEnd.durationMs <= 16);
  assert.equal(lateStart.minIntervalMs, 80);
});

test("evaluateWaveHapticStep gates pulses on tile count progress and stops immediately at 100%", () => {
  const tracker = createWaveHapticTracker("manual", 1000, true);

  // Frame before spacing elapses: no pulse yet
  const tooSoon = evaluateWaveHapticStep(tracker, 100, 10, 1050);
  assert.equal(tooSoon.shouldPulse, false);

  // Frame after 115ms with tile progress -> 0-25% pulse (4-6ms)
  const step1 = evaluateWaveHapticStep(tracker, 100, 15, 1120);
  assert.equal(step1.shouldPulse, true);
  assert.equal(step1.isComplete, false);
  assert.ok(step1.durationMs >= 4 && step1.durationMs <= 6);

  // Same colored tile count -> no pulse even if enough time passes
  const stagnant = evaluateWaveHapticStep(tracker, 100, 15, 1400);
  assert.equal(stagnant.shouldPulse, false);

  // Advance into 25-65% tier
  const step2 = evaluateWaveHapticStep(tracker, 100, 45, 1400);
  assert.equal(step2.shouldPulse, true);
  assert.ok(step2.durationMs >= 7 && step2.durationMs <= 11);

  // Advance into 65-99% tier
  const step3 = evaluateWaveHapticStep(tracker, 100, 82, 1500);
  assert.equal(step3.shouldPulse, true);
  assert.ok(step3.durationMs >= 12 && step3.durationMs <= 16);

  // Reach 100% of visible tiles -> immediate 18ms completion pulse + hapticsFinished = true
  const complete = evaluateWaveHapticStep(tracker, 100, 100, 1520);
  assert.equal(complete.shouldPulse, true);
  assert.equal(complete.isComplete, true);
  assert.equal(complete.durationMs, WAVE_COMPLETION_PULSE_MS);
  assert.equal(complete.fillRatio, 1);
  assert.equal(tracker.hapticsFinished, true);

  // Hold / Fade frames after 100%: zero extra pulses regardless of timestamps
  const hold1 = evaluateWaveHapticStep(tracker, 100, 100, 1700);
  const hold2 = evaluateWaveHapticStep(tracker, 100, 95, 2100);
  assert.equal(hold1.shouldPulse, false);
  assert.equal(hold2.shouldPulse, false);
});

test("auto-press wave emits opening 4ms tick on first tile and checks userActivation", () => {
  const tracker = createWaveHapticTracker("auto-press", 500, false);
  const zeroTiles = evaluateWaveHapticStep(tracker, 60, 0, 510);
  assert.equal(zeroTiles.shouldPulse, false);

  const firstTile = evaluateWaveHapticStep(tracker, 60, 1, 520);
  assert.equal(firstTile.shouldPulse, true);
  assert.equal(firstTile.durationMs, WAVE_OPENING_PULSE_MS);

  const inactiveNav = {
    vibrate: () => true,
    userActivation: { hasBeenActive: false },
  } as unknown as Navigator & { userActivation?: { hasBeenActive?: boolean } };

  const activeNav = {
    vibrate: () => true,
    userActivation: { hasBeenActive: true },
  } as unknown as Navigator & { userActivation?: { hasBeenActive?: boolean } };

  assert.equal(canUseVibrationForWave("auto-press", inactiveNav), false);
  assert.equal(canUseVibrationForWave("manual", inactiveNav), true);
  assert.equal(canUseVibrationForWave("auto-press", activeNav), true);
});

test("fireWaveMilestoneFeedback and stopWaveHapticFeedback notify listeners and cancel hardware vibration", () => {
  const calls: Array<number | number[]> = [];
  const events: WaveMilestoneEvent[] = [];
  const origNav = globalThis.navigator;
  const origWin = (globalThis as { window?: unknown }).window;

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      vibrate: (pattern: number | number[]) => {
        calls.push(pattern);
        return true;
      },
      userActivation: { hasBeenActive: true },
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      matchMedia: () => ({ matches: false }),
    },
  });

  const unsub = subscribeWaveMilestones((ev) => events.push(ev));
  const tracker = createWaveHapticTracker("manual", 0, true);

  try {
    const fired = fireWaveMilestoneFeedback({
      durationMs: 9,
      fillRatio: 0.45,
      isComplete: false,
      source: "manual",
      enabled: true,
      reducedMotion: false,
    });
    assert.equal(fired, true);
    assert.deepEqual(calls, [9]);
    assert.equal(events.length, 1);
    assert.equal(events[0].fillRatio, 0.45);

    stopWaveHapticFeedback([tracker]);
    assert.equal(tracker.hapticsFinished, true);
    assert.deepEqual(calls, [9, 0]);
    assert.equal(events.length, 2);
    assert.equal(events[1].cancelled, true);
  } finally {
    unsub();
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNav });
    Object.defineProperty(globalThis, "window", { configurable: true, value: origWin });
  }
});
