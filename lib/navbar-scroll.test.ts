import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateNavbarScroll,
  SCROLL_DELTA_THRESHOLD,
  SCROLL_TOGGLE_COOLDOWN_MS,
} from "./navbar-scroll";

test("scrolling down past threshold tucks the navbar closed", () => {
  const { action, nextState } = evaluateNavbarScroll(
    { lastY: 100, lastToggleAt: 0 },
    100 + SCROLL_DELTA_THRESHOLD + 5,
    500,
  );
  assert.equal(action, "close");
  assert.equal(nextState.lastY, 100 + SCROLL_DELTA_THRESHOLD + 5);
});

test("scrolling up NEVER auto-opens the navbar on any device by default", () => {
  const scrollUp = evaluateNavbarScroll(
    { lastY: 320, lastToggleAt: 0 },
    320 - SCROLL_DELTA_THRESHOLD - 40,
    600,
  );
  assert.equal(scrollUp.action, "none");
});

test("returning to the top of the page NEVER auto-opens the navbar on any device", () => {
  const backToTop = evaluateNavbarScroll(
    { lastY: 160, lastToggleAt: 0 },
    8,
    1000,
  );
  assert.equal(backToTop.action, "none");
});

test("tiny micro-jitter below threshold does not toggle navbar", () => {
  const { action } = evaluateNavbarScroll(
    { lastY: 200, lastToggleAt: 0 },
    205,
    600,
  );
  assert.equal(action, "none");
});

test("cooldown prevents rapid flapping during momentum scroll", () => {
  const { action } = evaluateNavbarScroll(
    { lastY: 100, lastToggleAt: 1000 },
    220,
    1000 + SCROLL_TOGGLE_COOLDOWN_MS - 50,
  );
  assert.equal(action, "none");
});
