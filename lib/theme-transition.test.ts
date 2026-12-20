import test from "node:test";
import assert from "node:assert/strict";
import {
  THEME_REVEAL_DURATION_MS,
  THEME_REVEAL_EASING,
  THEME_RIPPLE_DURATION_MS,
  computeRevealOriginRadius,
  resolveThemeTransitionStrategy,
} from "./theme-transition";

test("computeRevealOriginRadius reaches farthest viewport corner accurately", () => {
  const corner = computeRevealOriginRadius(0, 0, 300, 400);
  assert.equal(corner.x, 0);
  assert.equal(corner.y, 0);
  assert.equal(corner.maxRadius, 500);

  const navbarBtn = computeRevealOriginRadius(180, 44, 1440, 900);
  const expected = Math.hypot(1440 - 180, 900 - 44);
  assert.equal(navbarBtn.maxRadius, expected);

  const center = computeRevealOriginRadius(500, 400, 1000, 800);
  assert.equal(center.maxRadius, Math.hypot(500, 400));
});

test("computeRevealOriginRadius guards against non-finite and negative dimensions", () => {
  const result = computeRevealOriginRadius(Number.NaN, Number.POSITIVE_INFINITY, -100, 200);
  assert.equal(result.x, 0);
  assert.equal(result.y, 100);
  assert.ok(Number.isFinite(result.maxRadius));
});

test("resolveThemeTransitionStrategy picks view-transition, ripple, or instant correctly", () => {
  assert.equal(
    resolveThemeTransitionStrategy({
      supportsViewTransition: true,
      prefersReducedMotion: false,
      tier: "high",
    }),
    "view-transition",
  );
  assert.equal(
    resolveThemeTransitionStrategy({
      supportsViewTransition: true,
      prefersReducedMotion: false,
      tier: "medium",
    }),
    "view-transition",
  );
  assert.equal(
    resolveThemeTransitionStrategy({
      supportsViewTransition: true,
      prefersReducedMotion: false,
      tier: "low",
    }),
    "ripple",
  );
  assert.equal(
    resolveThemeTransitionStrategy({
      supportsViewTransition: false,
      prefersReducedMotion: false,
      tier: "high",
    }),
    "ripple",
  );
  assert.equal(
    resolveThemeTransitionStrategy({
      supportsViewTransition: true,
      prefersReducedMotion: true,
      tier: "high",
    }),
    "instant",
  );
  assert.equal(THEME_REVEAL_DURATION_MS, 520);
  assert.equal(THEME_REVEAL_EASING, "cubic-bezier(0.22, 1, 0.36, 1)");
  assert.equal(THEME_RIPPLE_DURATION_MS, 280);
});
