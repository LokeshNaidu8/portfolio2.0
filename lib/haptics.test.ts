import test from "node:test";
import assert from "node:assert/strict";
import {
  cancelHaptics,
  DEFAULT_HAPTICS_ENABLED,
  HAPTICS_STORAGE_KEY,
  HAPTIC_PATTERNS,
  parseStoredHapticsEnabled,
  triggerHaptic,
} from "./haptics";

function createStorageMock(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

test("HAPTIC_PATTERNS defines exact durations including 4ms colorWave opening tick", () => {
  assert.equal(HAPTIC_PATTERNS.colorWave, 4);
  assert.equal(HAPTIC_PATTERNS.micro, 8);
  assert.equal(HAPTIC_PATTERNS.nav, 14);
  assert.equal(HAPTIC_PATTERNS.select, 18);
  assert.deepEqual(HAPTIC_PATTERNS.success, [16, 40, 28]);
  assert.deepEqual(HAPTIC_PATTERNS.error, [24, 35, 24, 35, 24]);
});

test("parseStoredHapticsEnabled defaults to true unless explicitly false", () => {
  assert.equal(DEFAULT_HAPTICS_ENABLED, true);
  assert.equal(parseStoredHapticsEnabled(null), true);
  assert.equal(parseStoredHapticsEnabled("true"), true);
  assert.equal(parseStoredHapticsEnabled("garbage"), true);
  assert.equal(parseStoredHapticsEnabled("false"), false);
});

test("triggerHaptic executes navigator.vibrate synchronously with exact pattern", () => {
  const calls: Array<number | number[]> = [];
  const origNav = globalThis.navigator;
  const origWin = (globalThis as { window?: unknown }).window;

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      vibrate: (pattern: number | number[]) => {
        calls.push(pattern);
        return true;
      },
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: createStorageMock(),
      matchMedia: () => ({ matches: false }),
    },
  });

  try {
    assert.equal(triggerHaptic("colorWave"), true);
    assert.equal(triggerHaptic("micro"), true);
    assert.equal(triggerHaptic("nav"), true);
    assert.equal(triggerHaptic("select"), true);
    assert.equal(triggerHaptic("success"), true);
    assert.equal(triggerHaptic("error"), true);

    assert.deepEqual(calls, [
      4,
      8,
      14,
      18,
      [16, 40, 28],
      [24, 35, 24, 35, 24],
    ]);
  } finally {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNav });
    Object.defineProperty(globalThis, "window", { configurable: true, value: origWin });
  }
});

test("triggerHaptic respects reduced-motion preference and stored disabled toggle", () => {
  const calls: Array<number | number[]> = [];
  const origNav = globalThis.navigator;
  const origWin = (globalThis as { window?: unknown }).window;

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      vibrate: (pattern: number | number[]) => {
        calls.push(pattern);
        return true;
      },
    },
  });

  try {
    // Case 1: Disabled via localStorage
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: createStorageMock({ [HAPTICS_STORAGE_KEY]: "false" }),
        matchMedia: () => ({ matches: false }),
      },
    });
    assert.equal(triggerHaptic("nav"), false);
    assert.equal(calls.length, 0);

    // Explicit enabled override works when reducedMotion is false
    assert.equal(triggerHaptic("micro", { enabled: true }), true);
    assert.deepEqual(calls, [8]);

    // Case 2: prefers-reduced-motion: reduce suppresses vibration even when enabled
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: createStorageMock({ [HAPTICS_STORAGE_KEY]: "true" }),
        matchMedia: () => ({ matches: true }),
      },
    });
    assert.equal(triggerHaptic("colorWave"), false);
    assert.equal(calls.length, 1);
  } finally {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNav });
    Object.defineProperty(globalThis, "window", { configurable: true, value: origWin });
  }
});

test("triggerHaptic fails silently when navigator.vibrate is unsupported or throws", () => {
  const origNav = globalThis.navigator;
  const origWin = (globalThis as { window?: unknown }).window;

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      localStorage: createStorageMock(),
      matchMedia: () => ({ matches: false }),
    },
  });

  try {
    // Missing vibrate API (like desktop Safari / iOS Safari)
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {},
    });
    assert.equal(triggerHaptic("select"), false);

    // Throwing vibrate implementation
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        vibrate: () => {
          throw new Error("Blocked");
        },
      },
    });
    assert.equal(triggerHaptic("error"), false);
  } finally {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNav });
    Object.defineProperty(globalThis, "window", { configurable: true, value: origWin });
  }
});

test("cancelHaptics sends 0 to navigator.vibrate safely", () => {
  const calls: Array<number | number[]> = [];
  const origNav = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      vibrate: (pattern: number | number[]) => {
        calls.push(pattern);
        return true;
      },
    },
  });

  try {
    cancelHaptics();
    assert.deepEqual(calls, [0]);
  } finally {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: origNav });
  }
});
