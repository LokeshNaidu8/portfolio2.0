import test from "node:test";
import assert from "node:assert/strict";
import {
  buildConstellation,
  buildIsometricMesh,
  buildModularGrid,
  buildRadialCrosshairs,
  computeProximityFalloff,
  DEFAULT_OVERLAY,
  GEO_OVERLAYS,
  hslTokenToRgb,
  parseStoredOverlay,
  stepCellEnergy,
  wrapOffset,
} from "./geo-overlay";

test("GEO_OVERLAYS defines all 5 requested presets with grid as default", () => {
  assert.equal(DEFAULT_OVERLAY, "grid");
  assert.deepEqual(
    GEO_OVERLAYS.map((o) => o.id),
    ["grid", "isometric", "constellation", "radial", "none"],
  );
});

test("parseStoredOverlay validates persisted values and falls back safely", () => {
  assert.equal(parseStoredOverlay("isometric"), "isometric");
  assert.equal(parseStoredOverlay('"radial"'), "radial");
  assert.equal(parseStoredOverlay("none"), "none");
  assert.equal(parseStoredOverlay("unknown-preset"), "grid");
  assert.equal(parseStoredOverlay(null), "grid");
});

test("hslTokenToRgb converts CSS HSL tokens into valid 0-255 RGB tuples", () => {
  const pureRed = hslTokenToRgb("0 100% 50%");
  assert.deepEqual(pureRed, { r: 255, g: 0, b: 0 });

  const cyan = hslTokenToRgb("190 92% 54%");
  assert.ok(cyan.b > cyan.r && cyan.g > cyan.r);

  const fallback = hslTokenToRgb("invalid", { r: 10, g: 20, b: 30 });
  assert.deepEqual(fallback, { r: 10, g: 20, b: 30 });
});

test("buildModularGrid produces deterministic non-empty cells covering viewport with 3 accent slots", () => {
  const g1 = buildModularGrid(1440, 900);
  const g2 = buildModularGrid(1440, 900);
  assert.ok(g1.cells.length > 60);
  assert.equal(g1.cells.length, g2.cells.length);
  const accents = new Set(g1.cells.map((c) => c.accentIndex));
  assert.deepEqual([...accents].sort(), [0, 1, 2]);
});

test("isometric, constellation, and radial geometry builders scale cleanly with viewport", () => {
  const iso = buildIsometricMesh(1440, 900);
  assert.ok(iso.diamonds.length > 80);

  const nodes = buildConstellation(1440, 900);
  assert.ok(nodes.nodes.length >= 26 && nodes.nodes.length <= 72);

  const radial = buildRadialCrosshairs(1440, 900);
  assert.equal(radial.rings.length, 8);
  assert.ok(radial.rings[0].radius < radial.rings[7].radius);
});

test("proximity falloff and ease-out energy decay behave monotonically", () => {
  assert.equal(computeProximityFalloff(0, 0, 200), 1);
  assert.equal(computeProximityFalloff(250, 0, 200), 0);
  const mid = computeProximityFalloff(100, 0, 200);
  assert.ok(mid > 0.4 && mid < 0.6);

  const charged = stepCellEnergy(0, 1, 0.016);
  const decayed = stepCellEnergy(1, 0, 0.016);
  // Attack is faster than release decay so cursor leaves a smooth trailing glow
  assert.ok(charged > 1 - decayed);
  assert.equal(wrapOffset(-25, 100), 75);
});
