/**
 * Centralized Tactile Haptic Feedback Engine.
 *
 * Uses the standard Web Vibration API (`navigator.vibrate`) strictly inside
 * synchronous user-activation paths when available, with silent graceful fallback
 * on desktop browsers and iOS Safari (zero console warnings).
 *
 * Automatically respects:
 *  - User "Haptic Feedback" preference persisted in localStorage (enabled by default)
 *  - OS / browser `prefers-reduced-motion: reduce` setting
 */

export type HapticPattern =
  | "colorWave"
  | "micro"
  | "nav"
  | "select"
  | "success"
  | "error";

export const HAPTIC_PATTERNS: Readonly<Record<HapticPattern, number | readonly number[]>> = {
  /**
   * Synchronous 4ms opening tick on manual "Lokesh Naidu." pill activation;
   * subsequent rising pulses are driven in real time by canvas tile coverage.
   */
  colorWave: 4,
  /** Whisper-light mechanical tick for navbar utilities, steppers, switches & bot replies. */
  micro: 8,
  /** Clean confirmation tap for navigation links, primary CTAs, checkout launch & social hubs. */
  nav: 14,
  /** Distinct tactile detent for cards, 3D hotspots, filters, tiers & resume inspection. */
  select: 18,
  /** Celebratory two-step pulse for payment verified, PDF download, copy & message sent. */
  success: [16, 40, 28],
  /** Gentle triple-alert for invalid inputs or payment/network errors. */
  error: [24, 35, 24, 35, 24],
};

export const HAPTICS_STORAGE_KEY = "loki.portfolio.v2.haptics";
export const DEFAULT_HAPTICS_ENABLED = true;

export function parseStoredHapticsEnabled(raw: string | null): boolean {
  if (raw === "false") return false;
  return DEFAULT_HAPTICS_ENABLED;
}

export function readStoredHapticsEnabled(): boolean {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
      return DEFAULT_HAPTICS_ENABLED;
    }
    return parseStoredHapticsEnabled(window.localStorage.getItem(HAPTICS_STORAGE_KEY));
  } catch {
    return DEFAULT_HAPTICS_ENABLED;
  }
}

export function writeStoredHapticsEnabled(enabled: boolean): void {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
      return;
    }
    window.localStorage.setItem(HAPTICS_STORAGE_KEY, String(enabled));
  } catch {
    /* ignore storage restrictions */
  }
}

export function isReducedMotionPreferred(): boolean {
  try {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export interface TriggerHapticOptions {
  /** Override stored preference (useful during immediate toggle-on confirmation). */
  enabled?: boolean;
  /** Override `prefers-reduced-motion` detection (primarily for deterministic testing). */
  reducedMotion?: boolean;
}

/**
 * Fires a synchronous haptic vibration when supported and enabled.
 * Always fails silently on unsupported browsers with zero console output.
 */
export function triggerHaptic(
  pattern: HapticPattern,
  options?: TriggerHapticOptions,
): boolean {
  const enabled = options?.enabled ?? readStoredHapticsEnabled();
  if (!enabled) return false;

  const reducedMotion = options?.reducedMotion ?? isReducedMotionPreferred();
  if (reducedMotion) return false;

  try {
    if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
      return false;
    }
    const raw = HAPTIC_PATTERNS[pattern];
    const payload = Array.isArray(raw) ? [...raw] : (raw as number);
    const ok = navigator.vibrate(payload);
    return ok !== false;
  } catch {
    return false;
  }
}

/**
 * Immediately stops any active hardware vibration (`navigator.vibrate(0)`).
 */
export function cancelHaptics(): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(0);
    }
  } catch {
    /* fail silently on restricted/unsupported browsers */
  }
}
