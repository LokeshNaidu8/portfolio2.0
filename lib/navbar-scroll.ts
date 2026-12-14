/**
 * Pure scroll-direction helper for the MorphingGlassNavbar.
 * - Never auto-opens on scroll-up or returning to the top on any device (desktop or mobile).
 * - Still tucks the navbar closed if the user left it open and scrolls down past threshold.
 */

export type NavbarScrollAction = "open" | "close" | "none";

export type NavbarScrollState = {
  lastY: number;
  lastToggleAt: number;
};

export const SCROLL_DELTA_THRESHOLD = 18;
export const SCROLL_TOGGLE_COOLDOWN_MS = 260;

export function evaluateNavbarScroll(
  prev: NavbarScrollState,
  currentY: number,
  nowMs: number,
  options: { allowAutoOpen?: boolean } = {},
): { action: NavbarScrollAction; nextState: NavbarScrollState } {
  const allowAutoOpen = options.allowAutoOpen ?? false;
  const clampedY = Math.max(0, currentY);
  const delta = clampedY - prev.lastY;

  // Near the very top of the page: never auto-open unless explicitly enabled.
  if (clampedY <= 24) {
    if (allowAutoOpen && prev.lastY > 24 && nowMs - prev.lastToggleAt >= SCROLL_TOGGLE_COOLDOWN_MS) {
      return {
        action: "open",
        nextState: { lastY: clampedY, lastToggleAt: nowMs },
      };
    }
    return { action: "none", nextState: { ...prev, lastY: clampedY } };
  }

  // Ignore tiny trackpad/touch micro-jitter.
  if (Math.abs(delta) < SCROLL_DELTA_THRESHOLD) {
    return { action: "none", nextState: prev };
  }

  // Cooldown guard prevents flapping during momentum scroll bounce.
  if (nowMs - prev.lastToggleAt < SCROLL_TOGGLE_COOLDOWN_MS) {
    return { action: "none", nextState: { ...prev, lastY: clampedY } };
  }

  if (delta > 0) {
    // Scrolling down -> tuck back into the circular orbital dial button if open.
    return {
      action: "close",
      nextState: { lastY: clampedY, lastToggleAt: nowMs },
    };
  }

  // Scrolling up -> never auto-open by default on any device.
  if (!allowAutoOpen) {
    return { action: "none", nextState: { ...prev, lastY: clampedY } };
  }

  return {
    action: "open",
    nextState: { lastY: clampedY, lastToggleAt: nowMs },
  };
}
