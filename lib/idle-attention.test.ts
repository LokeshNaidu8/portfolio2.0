import test from "node:test";
import assert from "node:assert/strict";
import {
  ATTENTION_ACCENT_PALETTE,
  CALM_PAUSE_MAX_MS,
  CALM_PAUSE_MIN_MS,
  INNER_PILL_BOUNDS,
  INNER_TEXT_PLAY_POOL,
  RANDOM_CHOREOGRAPHY_POOL,
  WAVE_DISCOVERED_SESSION_KEY,
  computeCalmPauseMs,
  computeOffscreenEdgePlan,
  computeOverflowZoomTarget,
  computeRoamDestination,
  isDiscoveryFlagSet,
  isSignificantPointerMove,
  isSignificantScrollDelta,
  markWaveDiscovered,
  pickNextDirectorMove,
  pickNextInnerTextPlay,
  pickRandomCharIndices,
  type IdleMoveId,
  type InnerTextPlayId,
} from "./idle-attention";

test("pickNextDirectorMove always starts gently on first beat and never repeats back-to-back", () => {
  assert.equal(
    pickNextDirectorMove({ hasCompletedOpening: false, lastMove: "none", reducedMotion: false }),
    "opening-nudge",
  );

  // Reduced motion always resolves to calm reduced-shimmer
  assert.equal(
    pickNextDirectorMove({ hasCompletedOpening: false, lastMove: "none", reducedMotion: true }),
    "reduced-shimmer",
  );
  assert.equal(
    pickNextDirectorMove({ hasCompletedOpening: true, lastMove: "reduced-shimmer", reducedMotion: true }),
    "reduced-shimmer",
  );

  // Subsequent beats never repeat lastMove and cover the full random choreography pool
  let prev: IdleMoveId = "opening-nudge";
  const history: IdleMoveId[] = [];
  const seen = new Set<string>();
  let seed = 0.13;
  const detRng = () => {
    seed = (seed * 7.31 + 0.29) % 1;
    return seed;
  };
  for (let i = 0; i < 40; i++) {
    const next = pickNextDirectorMove({
      hasCompletedOpening: true,
      lastMove: prev,
      recentHistory: history,
      reducedMotion: false,
      rng: detRng,
    });
    assert.notEqual(next, prev, `Repeated move back-to-back: ${next}`);
    assert.ok(RANDOM_CHOREOGRAPHY_POOL.includes(next));
    seen.add(next);
    history.push(next);
    prev = next;
  }
  assert.equal(seen.size, RANDOM_CHOREOGRAPHY_POOL.length);
});

test("computeCalmPauseMs stays strictly within 1200ms-2000ms range", () => {
  assert.equal(computeCalmPauseMs(() => 0), CALM_PAUSE_MIN_MS);
  assert.equal(computeCalmPauseMs(() => 1), CALM_PAUSE_MAX_MS);
  const mid = computeCalmPauseMs(() => 0.5);
  assert.ok(mid >= CALM_PAUSE_MIN_MS && mid <= CALM_PAUSE_MAX_MS);
});

test("computeRoamDestination stays safely inside viewport on both 1440px desktop and 360px mobile", () => {
  for (const [vw, vh, pw, ph] of [
    [1440, 900, 168, 48],
    [360, 740, 152, 44],
  ]) {
    const origin = { left: 20, top: 18, width: pw, height: ph };
    const traj = computeRoamDestination({
      originRect: origin,
      viewportWidth: vw,
      viewportHeight: vh,
      rng: () => 0.62,
    });
    const finalLeft = origin.left + traj.targetDx;
    const finalTop = origin.top + traj.targetDy;
    assert.ok(finalLeft >= 16 && finalLeft + pw <= vw - 16, `X out of safe bounds on ${vw}px`);
    assert.ok(finalTop >= 80 && finalTop + ph <= vh - 80, `Y out of safe bounds on ${vh}px`);
    assert.ok(traj.durationSec >= 1.1 && traj.durationSec <= 1.4);
  }
});

test("computeOffscreenEdgePlan exits off-viewport and re-enters from a strictly different edge", () => {
  const origin = { left: 24, top: 20, width: 168, height: 48 };
  for (let i = 0; i < 12; i++) {
    let k = (i * 0.19) % 1;
    const rng = () => {
      k = (k + 0.37) % 1;
      return k;
    };
    const plan = computeOffscreenEdgePlan({
      originRect: origin,
      viewportWidth: 1440,
      viewportHeight: 900,
      rng,
    });
    assert.notEqual(plan.exitEdge, plan.entryEdge);

    // Exit position must be completely outside viewport
    const exitLeft = origin.left + plan.exitDx;
    const exitTop = origin.top + plan.exitDy;
    const isOffscreen =
      exitLeft + origin.width < 0 ||
      exitLeft > 1440 ||
      exitTop + origin.height < 0 ||
      exitTop > 900;
    assert.equal(isOffscreen, true, `Exit (${exitLeft}, ${exitTop}) did not leave viewport`);

    // Peek position must be visible inside viewport
    const peekLeft = origin.left + plan.peekDx;
    const peekTop = origin.top + plan.peekDy;
    assert.ok(peekLeft >= 0 && peekLeft + origin.width <= 1440);
    assert.ok(peekTop >= 0 && peekTop + origin.height <= 900);
  }
});

test("computeOverflowZoomTarget scales to 4.5x-6.5x+ so pill expands past viewport boundaries", () => {
  const desktop = computeOverflowZoomTarget({
    originRect: { left: 24, top: 20, width: 168, height: 48 },
    viewportWidth: 1440,
    viewportHeight: 900,
    rng: () => 0.5,
  });
  assert.ok(desktop.overflowScale >= 4.5 && desktop.overflowScale <= 7.5);
  assert.ok(desktop.centerDx > 0 && desktop.centerDy > 0);

  const mobile = computeOverflowZoomTarget({
    originRect: { left: 16, top: 14, width: 152, height: 44 },
    viewportWidth: 360,
    viewportHeight: 740,
    rng: () => 0.25,
  });
  assert.ok(mobile.overflowScale >= 4.5 && mobile.overflowScale <= 7.5);
  assert.ok(152 * mobile.overflowScale > 360);
});

test("session discovery flag persists and tolerates throwing storage cleanly", () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
  assert.equal(isDiscoveryFlagSet(mockStorage), false);
  markWaveDiscovered(mockStorage);
  assert.equal(map.get(WAVE_DISCOVERED_SESSION_KEY), "true");
  assert.equal(isDiscoveryFlagSet(mockStorage), true);

  const brokenStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(isDiscoveryFlagSet(brokenStorage), false);
  assert.doesNotThrow(() => markWaveDiscovered(brokenStorage));
  assert.ok(ATTENTION_ACCENT_PALETTE.length >= 5);
});

test("pickNextInnerTextPlay cycles without back-to-back repeats and respects reduced motion", () => {
  assert.equal(pickNextInnerTextPlay({ lastPlay: "none", reducedMotion: true }), "none");

  let prev: InnerTextPlayId = "none";
  const seen = new Set<string>();
  let seed = 0.21;
  const rng = () => {
    seed = (seed * 5.17 + 0.31) % 1;
    return seed;
  };
  for (let i = 0; i < 30; i++) {
    const next = pickNextInnerTextPlay({ lastPlay: prev, reducedMotion: false, rng });
    assert.notEqual(next, prev);
    assert.ok((INNER_TEXT_PLAY_POOL as readonly string[]).includes(next));
    seen.add(next);
    prev = next;
  }
  assert.equal(seen.size, INNER_TEXT_PLAY_POOL.length);

  // Inner pill bounds remain strictly contained inside 44px-48px pill interior
  assert.ok(INNER_PILL_BOUNDS.letterMinY >= -7 && INNER_PILL_BOUNDS.letterMaxY <= 6);
  assert.ok(INNER_PILL_BOUNDS.iDotMinY >= -7 && INNER_PILL_BOUNDS.iDotMaxY <= 9);
  assert.ok(INNER_PILL_BOUNDS.iDotMinX >= -26 && INNER_PILL_BOUNDS.iDotMaxX <= 14);

  const picks = pickRandomCharIndices(12, 3, rng);
  assert.equal(picks.length, 3);
  assert.equal(new Set(picks).size, 3);
});

test("activity noise filters ignore synthetic zero-delta pointer moves and sub-pixel Lenis scroll tails", () => {
  // First observed pointer sample seeds baseline without falsely interrupting
  assert.equal(isSignificantPointerMove(null, { x: 400, y: 300 }), false);
  // Identical coordinates or 1-2px optical jitter are ignored
  assert.equal(isSignificantPointerMove({ x: 400, y: 300 }, { x: 400, y: 300 }), false);
  assert.equal(isSignificantPointerMove({ x: 400, y: 300 }, { x: 402, y: 301 }), false);
  // Real user cursor movement interrupts immediately
  assert.equal(isSignificantPointerMove({ x: 400, y: 300 }, { x: 406, y: 300 }), true);

  // Sub-pixel smooth-scroll coasting tail (<1.5px) does not keep resetting static timer
  assert.equal(isSignificantScrollDelta(320.0, 320.4), false);
  assert.equal(isSignificantScrollDelta(320.0, 321.1), false);
  // Real user scrolling interrupts immediately
  assert.equal(isSignificantScrollDelta(320.0, 324.0), true);
});
