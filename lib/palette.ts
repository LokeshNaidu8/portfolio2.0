/**
 * One generator drives both the presets and the custom colour picker, so a
 * hand-dragged palette is guaranteed to be as coherent as a built-in one.
 *
 * `softness` is the saturation ceiling and is clamped to 45. That clamp is the
 * whole reason this site can't go vibrant: there is no input, preset or custom,
 * that produces a saturated colour.
 */

export const SOFTNESS_MIN = 6;
export const SOFTNESS_MAX = 45;

export type PaletteSeed = { hue: number; softness: number };

export type Preset = PaletteSeed & {
  id: string;
  name: string;
  note: string;
};

export const PRESETS: Preset[] = [
  { id: "porcelain", name: "Porcelain", note: "Cool grey, periwinkle accent", hue: 232, softness: 22 },
  { id: "sage", name: "Sage", note: "Dusted green, herbarium paper", hue: 138, softness: 24 },
  { id: "blush", name: "Blush", note: "Faded rose on warm white", hue: 350, softness: 26 },
  { id: "almond", name: "Almond", note: "Soft apricot, low contrast", hue: 32, softness: 28 },
  { id: "mist", name: "Mist", note: "Sea glass and overcast light", hue: 194, softness: 24 },
  { id: "lilac", name: "Lilac", note: "Pale violet, printed ink", hue: 278, softness: 24 },
  { id: "olive", name: "Olive", note: "Muted olive, linen paper", hue: 85, softness: 26 },
  { id: "teal", name: "Teal", note: "Washed teal, cool paper", hue: 166, softness: 24 },
  { id: "plum", name: "Plum", note: "Dusty plum, faded ink", hue: 314, softness: 24 },
];

export const DEFAULT_SEED: PaletteSeed = { hue: PRESETS[0].hue, softness: PRESETS[0].softness };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const hsl = (h: number, s: number, l: number) =>
  `${Math.round(h)} ${Math.round(clamp(s, 0, 100))}% ${Math.round(clamp(l, 0, 100))}%`;

export function buildVars(seed: PaletteSeed, mode: "light" | "dark"): Record<string, string> {
  const h = ((seed.hue % 360) + 360) % 360;
  const s = clamp(seed.softness, SOFTNESS_MIN, SOFTNESS_MAX);

  if (mode === "dark") {
    return {
      "--bg": hsl(h, s * 0.22, 8),
      "--surface": hsl(h, s * 0.2, 12),
      "--line": hsl(h, s * 0.16, 21),
      "--ink": hsl(h, s * 0.18, 94),
      "--muted": hsl(h, s * 0.14, 62),
      "--accent": hsl(h, s * 0.78, 74),
      "--accent-ink": hsl(h, s * 0.8, 11),
      // Accent used as *text* on the page background — needs real contrast in
      // both modes, so it is a separate lightness from the fill accent.
      "--accent-text": hsl(h, s * 0.55, 78),
    };
  }

  return {
    // Was a near-flat s*0.26 — too faint to register as anything but white.
    // A stronger wash on the page background (surface stays closer to white
    // so cards still lift off it) makes the palette visible at a glance.
    "--bg": hsl(h, s * 1.2, 93),
    "--surface": hsl(h, s * 0.75, 97),
    "--line": hsl(h, s * 0.24, 87),
    "--ink": hsl(h, s * 0.3, 12),
    "--muted": hsl(h, s * 0.16, 43),
    "--accent": hsl(h, s, 72),
    "--accent-ink": hsl(h, s * 0.6, 22),
    // Accent used as *text* on the page background — needs real contrast in
    // both modes, so it is a separate lightness from the fill accent.
    "--accent-text": hsl(h, s * 0.82, 38),
  };
}

/** Swatch shown in the theme studio — the accent as it will appear in light mode. */
export const swatch = (seed: PaletteSeed) =>
  `hsl(${seed.hue} ${clamp(seed.softness, SOFTNESS_MIN, SOFTNESS_MAX)}% 72%)`;

/** Barely-there wash of a preset's own hue — used to highlight the selected card. */
export const tint = (seed: PaletteSeed, mode: "light" | "dark") => {
  const s = clamp(seed.softness, SOFTNESS_MIN, SOFTNESS_MAX);
  return mode === "dark" ? hsl(seed.hue, s * 0.5, 16) : hsl(seed.hue, s * 0.6, 95);
};

/** Strong, legible version of a preset's hue — its own border/ring/checkmark colour. */
export const accentInk = (seed: PaletteSeed, mode: "light" | "dark") => {
  const s = clamp(seed.softness, SOFTNESS_MIN, SOFTNESS_MAX);
  return mode === "dark" ? hsl(seed.hue, s * 0.78, 74) : hsl(seed.hue, s * 0.9, 45);
};

export const STORAGE_KEY = "portfolio.palette";
