import test from "node:test";
import assert from "node:assert/strict";
import {
  computeVelocityStretch,
  DEFAULT_CURSOR_ENABLED,
  getHighlightRotationSpeed,
  getRingTargetScale,
  nearestSymmetryAngle,
  parseStoredCursorEnabled,
  resolveCursorShape,
  resolveCursorTarget,
  shouldRotateOnHighlight,
} from "./cursor-engine";

test("parseStoredCursorEnabled defaults to true and parses persisted booleans cleanly", () => {
  assert.equal(DEFAULT_CURSOR_ENABLED, true);
  assert.equal(parseStoredCursorEnabled(null), true);
  assert.equal(parseStoredCursorEnabled("true"), true);
  assert.equal(parseStoredCursorEnabled("false"), false);
  assert.equal(parseStoredCursorEnabled("off"), false);
  assert.equal(parseStoredCursorEnabled("invalid"), true);
});

test("resolveCursorShape maps radial->circle, constellation(nodes)->triangle, isometric/grid->square", () => {
  assert.equal(resolveCursorShape("radial"), "circle");
  assert.equal(resolveCursorShape("constellation"), "triangle");
  assert.equal(resolveCursorShape("isometric"), "square");
  assert.equal(resolveCursorShape("grid"), "square");
  assert.equal(resolveCursorShape("none"), "circle");
});

test("shouldRotateOnHighlight enables rotation only for triangle and square on highlighted zones", () => {
  assert.equal(shouldRotateOnHighlight("circle", "highlight", true), false);
  assert.equal(shouldRotateOnHighlight("circle", "label", true), false);

  assert.equal(shouldRotateOnHighlight("triangle", "highlight", true), true);
  assert.equal(shouldRotateOnHighlight("triangle", "label", true), true);
  assert.equal(shouldRotateOnHighlight("triangle", "label", false), false);
  assert.equal(shouldRotateOnHighlight("triangle", "default", false), false);

  assert.equal(shouldRotateOnHighlight("square", "highlight", true), true);
  assert.equal(shouldRotateOnHighlight("square", "label", true), true);
  assert.equal(shouldRotateOnHighlight("square", "interactive", false), false);

  assert.ok(getHighlightRotationSpeed("triangle") > 0);
  assert.ok(getHighlightRotationSpeed("square") > 0);
  assert.equal(getHighlightRotationSpeed("circle"), 0);
});

test("nearestSymmetryAngle settles polygons smoothly to nearest upright face", () => {
  assert.equal(nearestSymmetryAngle(132, "square"), 90);
  assert.equal(nearestSymmetryAngle(140, "square"), 180);
  assert.equal(nearestSymmetryAngle(110, "triangle"), 120);
  assert.equal(nearestSymmetryAngle(235, "triangle"), 240);
  assert.equal(nearestSymmetryAngle(210, "circle"), 0);
});

test("resolveCursorTarget enforces strict precedence and preserves isHighlight on labeled highlight cards", () => {
  assert.deepEqual(
    resolveCursorTarget({
      isTextEditable: true,
      labelText: "Open",
      isHighlightZone: true,
      isInteractive: true,
    }),
    { mode: "text", label: "", isHighlight: false },
  );

  assert.deepEqual(
    resolveCursorTarget({
      isTextEditable: false,
      labelText: "  Inspect  ",
      isHighlightZone: true,
      isInteractive: true,
    }),
    { mode: "label", label: "Inspect", isHighlight: true },
  );

  assert.deepEqual(
    resolveCursorTarget({
      isTextEditable: false,
      labelText: "Copy",
      isHighlightZone: false,
      isInteractive: true,
    }),
    { mode: "label", label: "Copy", isHighlight: false },
  );

  assert.deepEqual(
    resolveCursorTarget({
      isTextEditable: false,
      labelText: null,
      isHighlightZone: true,
      isInteractive: true,
    }),
    { mode: "highlight", label: "", isHighlight: true },
  );

  assert.deepEqual(
    resolveCursorTarget({
      isTextEditable: false,
      labelText: null,
      isHighlightZone: false,
      isInteractive: true,
    }),
    { mode: "interactive", label: "", isHighlight: false },
  );

  assert.deepEqual(
    resolveCursorTarget({
      isTextEditable: false,
      labelText: null,
      isHighlightZone: false,
      isInteractive: false,
    }),
    { mode: "default", label: "", isHighlight: false },
  );
});

test("computeVelocityStretch stays circular at rest and clamps organic stretch between 0.86 and 1.18", () => {
  const rest = computeVelocityStretch(0.1, 0.2);
  assert.equal(rest.scaleX, 1);
  assert.equal(rest.scaleY, 1);

  const fastRight = computeVelocityStretch(60, 0);
  assert.equal(fastRight.scaleX, 1.18);
  assert.equal(fastRight.scaleY, 0.86);
  assert.equal(fastRight.angleDeg, 0);

  const diag = computeVelocityStretch(20, 20);
  assert.ok(diag.scaleX > 1.05 && diag.scaleX <= 1.18);
  assert.ok(diag.scaleY < 0.96 && diag.scaleY >= 0.86);
  assert.equal(diag.angleDeg, 45);
});

test("getRingTargetScale applies click compression (0.82), shape sizing, and ±4% highlight breathing", () => {
  assert.equal(getRingTargetScale("default", false), 1);
  assert.equal(getRingTargetScale("default", true), 0.82);
  assert.ok(getRingTargetScale("interactive", false) >= 1.8 && getRingTargetScale("interactive", false) <= 2.2);
  assert.ok(getRingTargetScale("highlight", false, 0, "circle") >= 2.8 && getRingTargetScale("highlight", false, 0, "circle") <= 3.4);
  assert.ok(getRingTargetScale("highlight", false, 0, "square") >= 2.8 && getRingTargetScale("highlight", false, 0, "square") <= 3.4);
  assert.ok(getRingTargetScale("highlight", false, 0, "triangle") >= 2.8 && getRingTargetScale("highlight", false, 0, "triangle") <= 3.4);
  assert.ok(getRingTargetScale("label", false, 0, "triangle") > getRingTargetScale("label", false, 0, "circle"));

  const breathUp = getRingTargetScale("highlight", false, 1, "square");
  const breathDown = getRingTargetScale("highlight", false, -1, "square");
  assert.ok(breathUp > getRingTargetScale("highlight", false, 0, "square"));
  assert.ok(breathDown < getRingTargetScale("highlight", false, 0, "square"));
});
