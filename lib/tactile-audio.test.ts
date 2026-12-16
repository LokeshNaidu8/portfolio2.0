import test from "node:test";
import assert from "node:assert/strict";
import { computeTactileTickSpec, shouldUseAudioTactileFallback } from "./tactile-audio";

test("computeTactileTickSpec scales subtle gain, frequency, and duration cleanly across fillRatio", () => {
  const start = computeTactileTickSpec(0, false);
  assert.equal(start.gain, 0.012);
  assert.equal(start.frequencyHz, 220);
  assert.equal(start.durationSec, 0.018);

  const mid = computeTactileTickSpec(0.5, false);
  assert.ok(mid.gain > start.gain && mid.gain < 0.038);
  assert.equal(mid.frequencyHz, 305);
  assert.equal(mid.durationSec, 0.023);

  const nearEnd = computeTactileTickSpec(1, false);
  assert.equal(nearEnd.gain, 0.038);
  assert.equal(nearEnd.frequencyHz, 390);
  assert.equal(nearEnd.durationSec, 0.028);

  const complete = computeTactileTickSpec(1, true);
  assert.equal(complete.gain, 0.036);
  assert.equal(complete.frequencyHz, 390);
  assert.equal(complete.overtoneHz, 585);
  assert.equal(complete.durationSec, 0.03);
});

test("shouldUseAudioTactileFallback returns true on non-vibrating or fine-pointer desktop and false on coarse mobile with vibrate", () => {
  const origNav = globalThis.navigator;
  const origWin = (globalThis as { window?: unknown }).window;

  try {
    // Case 1: Desktop Chrome (has navigator.vibrate stub + fine pointer, no coarse touch)
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { vibrate: () => true },
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        matchMedia: (q: string) => ({ matches: q === "(pointer: fine)" }),
      },
    });
    assert.equal(shouldUseAudioTactileFallback(), true);

    // Case 2: Mobile Android (has navigator.vibrate + coarse pointer)
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        matchMedia: (q: string) => ({ matches: q === "(pointer: coarse)" }),
      },
    });
    assert.equal(shouldUseAudioTactileFallback(), false);

    // Case 3: iOS Safari / desktop Safari (no navigator.vibrate)
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {},
    });
    assert.equal(shouldUseAudioTactileFallback(), true);
  } finally {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNav });
    Object.defineProperty(globalThis, "window", { configurable: true, value: origWin });
  }
});
