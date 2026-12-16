import test from "node:test";
import assert from "node:assert/strict";
import {
  DESIGN_SYSTEM_BASE_CSS,
  detectAutomatedClient,
  PROTECTED_RUNTIME_CSS,
  shouldBlockInspectionShortcut,
} from "./client-protection";

test("detectAutomatedClient identifies webdriver, zero-dimension viewports, and headless UAs", () => {
  assert.equal(detectAutomatedClient({ webdriver: true, outerWidth: 1440, outerHeight: 900 }), true);
  assert.equal(detectAutomatedClient({ webdriver: false, outerWidth: 0, outerHeight: 0 }), true);
  assert.equal(
    detectAutomatedClient({
      webdriver: false,
      outerWidth: 1280,
      outerHeight: 800,
      userAgent: "Mozilla/5.0 HeadlessChrome/134.0.0.0 Safari/537.36",
    }),
    true,
  );
  assert.equal(
    detectAutomatedClient({
      webdriver: false,
      outerWidth: 1440,
      outerHeight: 900,
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36",
    }),
    false,
  );
});

test("shouldBlockInspectionShortcut blocks inspection combos while allowing normal shortcuts", () => {
  assert.equal(shouldBlockInspectionShortcut({ key: "F12" }), true);
  assert.equal(shouldBlockInspectionShortcut({ key: "s", ctrlKey: true }), true);
  assert.equal(shouldBlockInspectionShortcut({ key: "u", metaKey: true }), true);
  assert.equal(shouldBlockInspectionShortcut({ key: "I", ctrlKey: true, shiftKey: true }), true);
  assert.equal(shouldBlockInspectionShortcut({ key: "J", metaKey: true, shiftKey: true }), true);
  assert.equal(shouldBlockInspectionShortcut({ key: "C", ctrlKey: true, shiftKey: true }), true);

  // Allowed normal shortcuts
  assert.equal(shouldBlockInspectionShortcut({ key: "k", metaKey: true }), false);
  assert.equal(shouldBlockInspectionShortcut({ key: "c", ctrlKey: true }), false);
  assert.equal(shouldBlockInspectionShortcut({ key: "Escape" }), false);
  assert.equal(shouldBlockInspectionShortcut({ key: "1" }), false);
});

test("DESIGN_SYSTEM_BASE_CSS omits user-select locks while PROTECTED_RUNTIME_CSS includes full rules", () => {
  assert.equal(DESIGN_SYSTEM_BASE_CSS.includes("user-select: none"), false);
  assert.ok(DESIGN_SYSTEM_BASE_CSS.includes(".glass-nav"));
  assert.ok(PROTECTED_RUNTIME_CSS.includes(".glass-nav"));
  assert.ok(PROTECTED_RUNTIME_CSS.includes("@keyframes shimmerFlow"));
  assert.ok(PROTECTED_RUNTIME_CSS.includes("@keyframes marqueeScroll"));
  assert.ok(PROTECTED_RUNTIME_CSS.includes("user-select: none"));
  assert.ok(PROTECTED_RUNTIME_CSS.includes('[data-copyable="true"]'));
});
