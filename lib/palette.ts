/**
 * Vibrant, multi-hue palette engine for Loki Portfolio V2.
 * Drives both curated presets and custom hue/vibrancy sliders while keeping
 * WCAG AA text contrast in both light and dark modes (60-30-10 balance).
 */

export const SOFTNESS_MIN = 35;
export const SOFTNESS_MAX = 95;

export type PaletteSeed = { hue: number; softness: number };

export type Preset = PaletteSeed & {
  id: string;
  name: string;
  note: string;
  secondaryOffset: number;
  tertiaryOffset: number;
  recommended?: boolean;
};

export const PRESETS: Preset[] = [
  {
    id: "masala-pop",
    name: "Masala Pop",
    note: "Saffron spice, electric cobalt & mint",
    hue: 18,
    softness: 88,
    secondaryOffset: 202,
    tertiaryOffset: 138,
    recommended: true,
  },
  {
    id: "cobalt-spark",
    name: "Cobalt Spark",
    note: "Electric blue, coral punch & marigold",
    hue: 222,
    softness: 86,
    secondaryOffset: 130,
    tertiaryOffset: 178,
    recommended: true,
  },
  {
    id: "monsoon-mint",
    name: "Monsoon Mint",
    note: "Emerald green, mango zest & indigo",
    hue: 158,
    softness: 80,
    secondaryOffset: 230,
    tertiaryOffset: 80,
  },
  {
    id: "darjeeling-rose",
    name: "Darjeeling Rose",
    note: "Berry magenta, warm amber & teal",
    hue: 334,
    softness: 84,
    secondaryOffset: 62,
    tertiaryOffset: 206,
  },
  {
    id: "electric-mango",
    name: "Electric Mango",
    note: "Marigold gold, deep violet & aqua",
    hue: 38,
    softness: 90,
    secondaryOffset: 234,
    tertiaryOffset: 146,
    recommended: true,
  },
  {
    id: "cyber-chai",
    name: "Cyber Chai",
    note: "Violet surge, tangerine & lime",
    hue: 266,
    softness: 84,
    secondaryOffset: 112,
    tertiaryOffset: 204,
  },
  {
    id: "mumbai-sunset",
    name: "Mumbai Sunset",
    note: "Vermilion crimson, golden dusk & plum",
    hue: 4,
    softness: 85,
    secondaryOffset: 38,
    tertiaryOffset: 282,
    recommended: true,
  },
  {
    id: "arabian-tide",
    name: "Arabian Tide",
    note: "Ocean cyan, coral reef & warm gold",
    hue: 192,
    softness: 82,
    secondaryOffset: 164,
    tertiaryOffset: 214,
  },
  {
    id: "jaipur-terracotta",
    name: "Jaipur Clay",
    note: "Warm terracotta, desert sage & ochre",
    hue: 12,
    softness: 62,
    secondaryOffset: 156,
    tertiaryOffset: 30,
  },
  {
    id: "nilgiri-forest",
    name: "Nilgiri Mist",
    note: "Pine emerald, citrus zest & slate blue",
    hue: 134,
    softness: 66,
    secondaryOffset: 238,
    tertiaryOffset: 76,
  },
  {
    id: "neon-orchid",
    name: "Neon Orchid",
    note: "Vivid orchid, laser cyan & amber glow",
    hue: 298,
    softness: 84,
    secondaryOffset: 242,
    tertiaryOffset: 100,
  },
  {
    id: "midnight-slate",
    name: "Steel & Copper",
    note: "Architectural steel blue, copper & sky",
    hue: 210,
    softness: 48,
    secondaryOffset: 174,
    tertiaryOffset: 34,
  },
];

export const RECOMMENDED_PRESET_IDS = PRESETS.filter((p) => p.recommended).map((p) => p.id);

export type StudioThemeId =
  | "dark-obsidian"
  | "midnight-warm"
  | "cyber-slate"
  | "minimal-light";

export interface StudioTheme {
  id: StudioThemeId;
  name: string;
  shortName: string;
  note: string;
  mode: "dark" | "light";
  seed: PaletteSeed;
  vars: Record<string, string>;
  /** Preview gradient for swatches */
  preview: string;
}

export const DEFAULT_STUDIO_THEME_ID: StudioThemeId = "dark-obsidian";
export const STUDIO_THEME_STORAGE_KEY = "loki.portfolio.v2.studioTheme";

export const STUDIO_THEMES: readonly StudioTheme[] = [
  {
    id: "dark-obsidian",
    name: "Dark Obsidian",
    shortName: "Obsidian",
    note: "Deep obsidian canvas with cyan, amber & violet lumen accents",
    mode: "dark",
    seed: { hue: 190, softness: 88 },
    vars: {
      "--ui-bg": "228 24% 4%",
      "--ui-surface": "226 20% 8%",
      "--ui-line": "224 16% 18%",
      "--ui-ink": "210 20% 96%",
      "--ui-muted": "220 12% 66%",
      "--ui-accent": "190 88% 54%",
      "--ui-accent-2": "34 92% 54%",
      "--ui-accent-3": "318 78% 58%",
      "--ui-accent-ink": "228 30% 6%",
      "--ui-accent-text": "190 92% 66%",
    },
    preview: "linear-gradient(135deg, #07090e 0%, #22d3ee 48%, #f59e0b 78%, #d946ef 100%)",
  },
  {
    id: "midnight-warm",
    name: "Midnight Warm",
    shortName: "Warm Night",
    note: "Charcoal espresso canvas with amber gold, coral & teal glow",
    mode: "dark",
    seed: { hue: 34, softness: 90 },
    vars: {
      "--ui-bg": "24 22% 5%",
      "--ui-surface": "24 18% 9%",
      "--ui-line": "26 16% 19%",
      "--ui-ink": "34 24% 95%",
      "--ui-muted": "28 12% 66%",
      "--ui-accent": "34 92% 56%",
      "--ui-accent-2": "12 86% 58%",
      "--ui-accent-3": "188 82% 52%",
      "--ui-accent-ink": "24 28% 7%",
      "--ui-accent-text": "36 94% 68%",
    },
    preview: "linear-gradient(135deg, #100c09 0%, #f59e0b 50%, #fb7185 80%, #2dd4bf 100%)",
  },
  {
    id: "cyber-slate",
    name: "Cyber Slate",
    shortName: "Cyber Slate",
    note: "Architectural deep slate with electric sky, indigo & mint",
    mode: "dark",
    seed: { hue: 204, softness: 86 },
    vars: {
      "--ui-bg": "218 28% 7%",
      "--ui-surface": "218 24% 11%",
      "--ui-line": "216 20% 22%",
      "--ui-ink": "210 26% 96%",
      "--ui-muted": "215 14% 68%",
      "--ui-accent": "198 92% 56%",
      "--ui-accent-2": "252 86% 66%",
      "--ui-accent-3": "158 80% 50%",
      "--ui-accent-ink": "220 32% 8%",
      "--ui-accent-text": "198 94% 68%",
    },
    preview: "linear-gradient(135deg, #0b111c 0%, #38bdf8 48%, #818cf8 78%, #34d399 100%)",
  },
  {
    id: "minimal-light",
    name: "Minimal Light",
    shortName: "Light",
    note: "Crisp architectural alabaster with cobalt, saffron & emerald",
    mode: "light",
    seed: { hue: 222, softness: 86 },
    vars: {
      "--ui-bg": "216 22% 98%",
      "--ui-surface": "0 0% 100%",
      "--ui-line": "216 16% 87%",
      "--ui-ink": "222 28% 11%",
      "--ui-muted": "220 12% 42%",
      "--ui-accent": "222 86% 52%",
      "--ui-accent-2": "24 90% 52%",
      "--ui-accent-3": "160 76% 40%",
      "--ui-accent-ink": "0 0% 100%",
      "--ui-accent-text": "222 86% 42%",
    },
    preview: "linear-gradient(135deg, #f8fafc 0%, #2563eb 52%, #f97316 82%, #10b981 100%)",
  },
] as const;

export function getStudioTheme(id: string | null | undefined): StudioTheme | undefined {
  return STUDIO_THEMES.find((t) => t.id === id);
}

export const DEFAULT_SEED: PaletteSeed = STUDIO_THEMES[0].seed;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const wrapHue = (h: number) => ((h % 360) + 360) % 360;
const hsl = (h: number, s: number, l: number) =>
  `${Math.round(wrapHue(h))} ${Math.round(clamp(s, 0, 100))}% ${Math.round(clamp(l, 0, 100))}%`;

export function buildVars(
  seed: PaletteSeed,
  mode: "light" | "dark",
  studioThemeId?: StudioThemeId | null,
): Record<string, string> {
  if (studioThemeId) {
    const exact = getStudioTheme(studioThemeId);
    if (exact && exact.mode === mode) {
      return { ...exact.vars };
    }
  }

  const h = wrapHue(seed.hue);
  const roundedH = Math.round(h);
  const roundedS = Math.round(seed.softness);
  const preset =
    PRESETS.find((p) => p.hue === roundedH && p.softness === roundedS) ??
    PRESETS.find((p) => p.hue === roundedH);
  const h2 = wrapHue(h + (preset?.secondaryOffset ?? 145));
  const h3 = wrapHue(h + (preset?.tertiaryOffset ?? 220));
  const s = clamp(seed.softness, SOFTNESS_MIN, SOFTNESS_MAX);

  if (mode === "dark") {
    return {
      "--ui-bg": hsl(h2, 16, 6),
      "--ui-surface": hsl(h2, 15, 10),
      "--ui-line": hsl(h2, 14, 20),
      "--ui-ink": hsl(h, 12, 96),
      "--ui-muted": hsl(h2, 10, 68),
      "--ui-accent": hsl(h, s, 58),
      "--ui-accent-2": hsl(h2, clamp(s - 4, 45, 92), 60),
      "--ui-accent-3": hsl(h3, clamp(s - 6, 45, 90), 56),
      "--ui-accent-ink": hsl(h, 24, 98),
      "--ui-accent-text": hsl(h, clamp(s, 65, 95), 68),
    };
  }

  return {
    "--ui-bg": hsl(h, 24, 98),
    "--ui-surface": "0 0% 100%",
    "--ui-line": hsl(h, 16, 87),
    "--ui-ink": hsl(h2, 22, 11),
    "--ui-muted": hsl(h2, 11, 41),
    "--ui-accent": hsl(h, s, 51),
    "--ui-accent-2": hsl(h2, clamp(s - 4, 45, 92), 50),
    "--ui-accent-3": hsl(h3, clamp(s - 8, 45, 88), 43),
    "--ui-accent-ink": "0 0% 100%",
    "--ui-accent-text": hsl(h, clamp(s, 65, 95), 40),
  };
}

export const swatch = (seed: PaletteSeed) =>
  `hsl(${Math.round(wrapHue(seed.hue))} ${Math.round(clamp(seed.softness, SOFTNESS_MIN, SOFTNESS_MAX))}% 54%)`;

export const swatchGradient = (preset: Preset) => {
  const h1 = wrapHue(preset.hue);
  const h2 = wrapHue(preset.hue + preset.secondaryOffset);
  const h3 = wrapHue(preset.hue + preset.tertiaryOffset);
  return `linear-gradient(135deg, hsl(${h1} ${preset.softness}% 54%), hsl(${h2} ${Math.max(55, preset.softness - 6)}% 52%), hsl(${h3} ${Math.max(50, preset.softness - 10)}% 48%))`;
};

export const tint = (seed: PaletteSeed, mode: "light" | "dark") => {
  const s = clamp(seed.softness, SOFTNESS_MIN, SOFTNESS_MAX);
  return mode === "dark"
    ? `hsl(${Math.round(wrapHue(seed.hue))} ${Math.round(s * 0.35)}% 16%)`
    : `hsl(${Math.round(wrapHue(seed.hue))} ${Math.round(s * 0.45)}% 94%)`;
};

export const accentInk = (seed: PaletteSeed, mode: "light" | "dark") => {
  const s = clamp(seed.softness, SOFTNESS_MIN, SOFTNESS_MAX);
  return mode === "dark"
    ? `hsl(${Math.round(wrapHue(seed.hue))} ${Math.round(s)}% 66%)`
    : `hsl(${Math.round(wrapHue(seed.hue))} ${Math.round(s)}% 42%)`;
};

export const STORAGE_KEY = "loki.portfolio.v2.palette";
