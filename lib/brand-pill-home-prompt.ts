import { normalizeRoutePath } from "./transition-state";

export const HOME_PROMPT_LABEL = "Go to Home";
export const ABOUT_PROMPT_LABEL = "Go to About Me";
export const DOWNLOADING_MODEL_LABEL = "Local AI";
export const GEMMA_MODEL_READY_LABEL = "Local AI Ready";
export const HOME_PROMPT_DURATION_S = 2.9;
export const ABOUT_PROMPT_DURATION_S = 3.8;
export const READY_TICK_ABOUT_MS = 2000;
export const READY_TICK_OTHER_MS = 1500;
export const HOME_PROMPT_SWAP_S = 0.28;

export type BrandPillLabelMode =
  | "brand"
  | "home-prompt"
  | "about-prompt"
  | "downloading"
  | "ready-tick";

export type BrandPillClickAction =
  | "ignore"
  | "wave-only"
  | "wave-and-arm"
  | "navigate-home"
  | "navigate-about";

/**
 * Checks whether the active route is the About Me page (`/about`).
 */
export function isAboutRoute(pathname: string | null | undefined): boolean {
  return normalizeRoutePath(pathname ?? "/") === "/about";
}

/**
 * Resolves which label should be displayed inside the locked-size navbar pill.
 * Priority: armed "Go to Home" > armed "Go to About Me" > ready tick > downloading > default brand.
 */
export function resolveBrandPillLabelMode(params: {
  isHomeArmed: boolean;
  isAboutArmed?: boolean;
  isReadyTickVisible?: boolean;
  isDownloading: boolean;
}): BrandPillLabelMode {
  if (params.isHomeArmed) return "home-prompt";
  if (params.isAboutArmed) return "about-prompt";
  if (params.isReadyTickVisible) return "ready-tick";
  if (params.isDownloading) return "downloading";
  return "brand";
}

/**
 * Home navigation arming is only active on non-Home routes (`pathname !== "/"`).
 */
export function shouldEnableHomePrompt(pathname: string | null | undefined): boolean {
  return normalizeRoutePath(pathname ?? "/") !== "/";
}

/**
 * Pure click state resolver for the "Lokesh Naidu." navbar pill:
 * - While transitioning: ignore clicks cleanly.
 * - While "Go to About Me" countdown is active: cancel countdown and navigate to `/about`.
 * - On `/`: 1st/any click only triggers the background tile wave ("wave-only").
 * - On non-Home routes when disarmed: 1st click fires tile wave AND arms "Go to Home" ("wave-and-arm").
 * - On non-Home routes when armed: 2nd click before countdown ends navigates Home ("navigate-home").
 */
export function resolveBrandPillClick(params: {
  pathname: string | null | undefined;
  isArmed: boolean;
  isAboutArmed?: boolean;
  isTransitioning: boolean;
}): BrandPillClickAction {
  if (params.isTransitioning) return "ignore";
  if (params.isAboutArmed) return "navigate-about";
  if (!shouldEnableHomePrompt(params.pathname)) return "wave-only";
  return params.isArmed ? "navigate-home" : "wave-and-arm";
}

/**
 * Returns the pill label while Local AI downloads:
 * - On `/about`: `"Local AI"`
 * - On any other route (`pathname !== "/about"`): `"Local AI {progress}%"`
 */
export function getBrandPillDownloadLabel(
  pathname: string | null | undefined,
  progress?: number,
): string {
  if (isAboutRoute(pathname)) {
    return DOWNLOADING_MODEL_LABEL;
  }
  const safePct =
    typeof progress === "number" && Number.isFinite(progress)
      ? Math.round(Math.min(100, Math.max(0, progress)))
      : 0;
  return `Local AI ${safePct}%`;
}

/**
 * Accessible label matching the current visual and interactive state of the pill.
 */
export function getBrandPillAriaLabel(
  pathname: string | null | undefined,
  isArmed: boolean,
  brandName = "Lokesh Naidu",
  isDownloading = false,
  downloadProgress?: number,
  isReadyTickVisible = false,
  isAboutArmed = false,
): string {
  if (isAboutArmed) {
    return ABOUT_PROMPT_LABEL;
  }
  if (isArmed && shouldEnableHomePrompt(pathname)) {
    return HOME_PROMPT_LABEL;
  }
  if (isReadyTickVisible) {
    return GEMMA_MODEL_READY_LABEL;
  }
  const pct =
    typeof downloadProgress === "number" && Number.isFinite(downloadProgress)
      ? ` (${Math.round(Math.min(100, Math.max(0, downloadProgress)))}%)`
      : "";
  const prefix = isDownloading
    ? isAboutRoute(pathname)
      ? `${DOWNLOADING_MODEL_LABEL}${pct}`
      : getBrandPillDownloadLabel(pathname, downloadProgress)
    : brandName;
  if (!shouldEnableHomePrompt(pathname)) {
    return `${prefix} — Trigger background color wave`;
  }
  return `${prefix} — Trigger background color wave, click again to go to Home`;
}
