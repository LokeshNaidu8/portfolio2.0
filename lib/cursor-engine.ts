/**
 * Pure cursor physics, overlay-mapped geometric shapes, velocity stretch,
 * highlight rotation, hover classification, and persistence logic for
 * the theme-adaptive dual-layer <CustomCursor />.
 */

import type { GeoOverlayId } from "./geo-overlay";

export const CURSOR_STORAGE_KEY = "loki.portfolio.v2.customCursor";
export const DEFAULT_CURSOR_ENABLED = true;

export type CursorMode = "default" | "interactive" | "highlight" | "label" | "text";
export type CursorShape = "circle" | "triangle" | "square";

export interface CursorTargetInput {
  isTextEditable: boolean;
  labelText: string | null;
  isHighlightZone: boolean;
  isInteractive: boolean;
}

export interface CursorTargetResolution {
  mode: CursorMode;
  label: string;
  isHighlight: boolean;
}

export interface VelocityStretch {
  scaleX: number;
  scaleY: number;
  angleDeg: number;
  speed: number;
}

export function parseStoredCursorEnabled(raw: string | null | undefined): boolean {
  if (raw === null || raw === undefined || raw === "") return DEFAULT_CURSOR_ENABLED;
  const normalized = raw.trim().toLowerCase();
  if (normalized === "false" || normalized === "0" || normalized === "off") return false;
  if (normalized === "true" || normalized === "1" || normalized === "on") return true;
  return DEFAULT_CURSOR_ENABLED;
}

/**
 * Maps active geometric background overlay to its matched cursor shape:
 * - "radial" (Concentric Crosshairs) -> "circle"
 * - "constellation" (Nodes) -> "triangle"
 * - "isometric" (Isometric Wireframe Mesh) -> "square"
 * - "grid" (Modular Lumen Grid) -> "square"
 * - "none" (Off) -> "circle"
 */
export function resolveCursorShape(overlay: GeoOverlayId): CursorShape {
  switch (overlay) {
    case "constellation":
      return "triangle";
    case "isometric":
    case "grid":
      return "square";
    case "radial":
    case "none":
    default:
      return "circle";
  }
}

/**
 * Whether the active shape + hover state should continuously rotate along with resizing.
 * Triangle and square rotate smoothly when hovering highlighted zones (including highlighted label cards).
 */
export function shouldRotateOnHighlight(
  shape: CursorShape,
  mode: CursorMode,
  isHighlight: boolean,
): boolean {
  if (shape === "circle") return false;
  return mode === "highlight" || (mode === "label" && isHighlight);
}

/**
 * Angular velocity (degrees per second) for geometric shapes hovering highlighted areas.
 */
export function getHighlightRotationSpeed(shape: CursorShape): number {
  if (shape === "triangle") return 46;
  if (shape === "square") return 38;
  return 0;
}

/**
 * Snaps an arbitrary rotation angle to the nearest visually identical upright orientation
 * using each polygon's rotational symmetry (90° for square, 120° for equilateral triangle)
 * so leaving a highlight zone settles smoothly without unwinding multiple full turns.
 */
export function nearestSymmetryAngle(angleDeg: number, shape: CursorShape): number {
  if (shape === "square") return Math.round(angleDeg / 90) * 90;
  if (shape === "triangle") return Math.round(angleDeg / 120) * 120;
  return 0;
}

/**
 * Deterministic hover precedence:
 * 1. Native text inputs / textareas -> "text" (restore native I-beam)
 * 2. Contextual micro-label (`data-cursor-text`) -> "label" (retains `isHighlight` flag for highlight-zone rotation)
 * 3. Featured highlight cards / media zones -> "highlight"
 * 4. Standard buttons / links -> "interactive"
 * 5. Default resting pointer -> "default"
 */
export function resolveCursorTarget(input: CursorTargetInput): CursorTargetResolution {
  if (input.isTextEditable) {
    return { mode: "text", label: "", isHighlight: false };
  }
  const trimmed = input.labelText?.trim() ?? "";
  if (trimmed.length > 0) {
    return { mode: "label", label: trimmed, isHighlight: input.isHighlightZone };
  }
  if (input.isHighlightZone) {
    return { mode: "highlight", label: "", isHighlight: true };
  }
  if (input.isInteractive) {
    return { mode: "interactive", label: "", isHighlight: false };
  }
  return { mode: "default", label: "", isHighlight: false };
}

/**
 * Computes organic directional velocity stretch for the trailing glass aura:
 * - scaleX stretches smoothly up to 1.18
 * - scaleY compresses smoothly down to 0.86
 * - Below minimal speed, settles cleanly to 1:1 with zero angle jitter
 */
export function computeVelocityStretch(vx: number, vy: number): VelocityStretch {
  const speed = Math.hypot(vx, vy);
  if (speed < 0.75) {
    return { scaleX: 1, scaleY: 1, angleDeg: 0, speed };
  }

  // Smooth saturation curve: ~35px/frame reaches near-max organic stretch
  const t = Math.min(1, (speed - 0.75) / 34);
  const eased = t * (2 - t);
  const scaleX = Number((1 + eased * 0.18).toFixed(4));
  const scaleY = Number((1 - eased * 0.14).toFixed(4));
  const angleDeg = Number(((Math.atan2(vy, vx) * 180) / Math.PI).toFixed(2));

  return { scaleX, scaleY, angleDeg, speed };
}

/**
 * Base target scale for the outer glass ring across modes, geometric shapes,
 * click pulse, and hover breathing.
 */
export function getRingTargetScale(
  mode: CursorMode,
  isPressed: boolean,
  breathFactor = 0,
  shape: CursorShape = "circle",
): number {
  let base = 1;
  switch (mode) {
    case "interactive":
      base = shape === "triangle" ? 2.05 : 1.95;
      break;
    case "highlight":
      base = shape === "triangle" ? 3.2 : shape === "square" ? 3.0 : 3.05;
      break;
    case "label":
      // Triangle gets slightly extra breathing room so micro-labels stay centered inside its incircle while rotating
      base = shape === "triangle" ? 3.05 : shape === "square" ? 2.3 : 2.18;
      break;
    case "text":
      base = 0.45;
      break;
    case "default":
    default:
      base = 1;
      break;
  }

  // Subtle ±4% breathing while resting over highlighted cards or featured labels
  if ((mode === "highlight" || mode === "label") && !isPressed) {
    base *= 1 + Math.max(-1, Math.min(1, breathFactor)) * 0.04;
  }

  if (isPressed) {
    base *= 0.82;
  }

  return Number(base.toFixed(4));
}

export function isTextInputElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === "TEXTAREA") return true;
  if (tag === "INPUT") {
    const type = (el.getAttribute("type") || "text").toLowerCase();
    return (
      type === "text" ||
      type === "email" ||
      type === "search" ||
      type === "url" ||
      type === "password" ||
      type === "tel" ||
      type === "number"
    );
  }
  return el.getAttribute("contenteditable") === "true";
}
