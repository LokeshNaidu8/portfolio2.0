import test from "node:test";
import assert from "node:assert/strict";
import {
  NAVBAR_ROUTES,
  computeMagneticOffset,
  computeScrollProgress,
  resolveShortcutRoute,
} from "./navbar-telemetry";

test("NAVBAR_ROUTES aligns 1-to-1 with all 5 portfolio routes", () => {
  assert.equal(NAVBAR_ROUTES.length, 5);
  assert.deepEqual(
    NAVBAR_ROUTES.map((r) => r.href),
    ["/", "/work", "/about", "/connect", "/chai"],
  );
  assert.ok(NAVBAR_ROUTES.every((r) => r.preview.length > 10));
});

test("computeScrollProgress clamps cleanly between 0 and 1 and handles short pages", () => {
  assert.equal(computeScrollProgress(0, 2000, 1000), 0);
  assert.equal(computeScrollProgress(500, 2000, 1000), 0.5);
  assert.equal(computeScrollProgress(1400, 2000, 1000), 1);
  assert.equal(computeScrollProgress(-40, 2000, 1000), 0);
  assert.equal(computeScrollProgress(0, 800, 900), 0);
});

test("resolveShortcutRoute maps 1-5 to valid routes and ignores other keys", () => {
  assert.equal(resolveShortcutRoute("1"), "/");
  assert.equal(resolveShortcutRoute("2"), "/work");
  assert.equal(resolveShortcutRoute("5"), "/chai");
  assert.equal(resolveShortcutRoute("9"), null);
  assert.equal(resolveShortcutRoute("a"), null);
});

test("computeMagneticOffset clamps maximum pull radius cleanly", () => {
  const zero = computeMagneticOffset(100, 100, 100, 100, 6);
  assert.deepEqual(zero, { x: 0, y: 0 });

  const far = computeMagneticOffset(200, 100, 100, 100, 6);
  assert.equal(far.x, 6);
  assert.equal(far.y, 0);
});
