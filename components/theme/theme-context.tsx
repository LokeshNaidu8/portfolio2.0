"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useTheme } from "next-themes";
import {
  DEFAULT_SEED,
  DEFAULT_STUDIO_THEME_ID,
  PRESETS,
  STORAGE_KEY,
  STUDIO_THEMES,
  STUDIO_THEME_STORAGE_KEY,
  buildVars,
  getStudioTheme,
  type PaletteSeed,
  type StudioThemeId,
} from "@/lib/palette";
import {
  DEFAULT_OVERLAY,
  OVERLAY_STORAGE_KEY,
  parseStoredOverlay,
  type GeoOverlayId,
} from "@/lib/geo-overlay";
import {
  CURSOR_STORAGE_KEY,
  DEFAULT_CURSOR_ENABLED,
  parseStoredCursorEnabled,
} from "@/lib/cursor-engine";
import {
  DEFAULT_HAPTICS_ENABLED,
  readStoredHapticsEnabled,
  writeStoredHapticsEnabled,
} from "@/lib/haptics";
import { dispatchOverlayWave } from "@/lib/geo-wave-bus";
import { THEME_SYNC_EVENT } from "@/lib/theme-transition";
import type { OverlayWaveOrigin } from "@/lib/geo-wave";

type PaletteCtx = {
  seed: PaletteSeed;
  presetId: string | null;
  studioThemeId: StudioThemeId | null;
  setPreset: (id: string) => void;
  setStudioTheme: (id: StudioThemeId) => void;
  setSeed: (seed: PaletteSeed) => void;
  mode: "light" | "dark";
  toggleMode: () => void;
  overlay: GeoOverlayId;
  setOverlay: (next: GeoOverlayId) => void;
  /** Fires a top-left-to-bottom-right diagonal signature wave on #geo-bg-canvas with zero React re-renders */
  triggerOverlayWave: (origin: OverlayWaveOrigin) => void;
  customCursorEnabled: boolean;
  setCustomCursorEnabled: (enabled: boolean) => void;
  hapticsEnabled: boolean;
  setHapticsEnabled: (enabled: boolean) => void;
  /** Increments whenever CSS theme tokens update so #geo-bg-canvas syncs immediately */
  paletteRevision: number;
  mounted: boolean;
};

const Ctx = createContext<PaletteCtx | null>(null);

export function usePalette() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePalette must be used inside PaletteProvider");
  return ctx;
}

function readStoredSeed(): PaletteSeed {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SEED;
    const parsed = JSON.parse(raw);
    if (typeof parsed.hue === "number" && typeof parsed.softness === "number") return parsed;
  } catch {
    /* corrupt or unavailable storage falls back to default */
  }
  return DEFAULT_SEED;
}

function readStoredStudioTheme(): StudioThemeId | null {
  try {
    const raw = localStorage.getItem(STUDIO_THEME_STORAGE_KEY);
    if (raw === "none") return null;
    if (!raw) return DEFAULT_STUDIO_THEME_ID;
    const match = getStudioTheme(raw);
    return match ? match.id : DEFAULT_STUDIO_THEME_ID;
  } catch {
    return DEFAULT_STUDIO_THEME_ID;
  }
}

function readStoredOverlay(): GeoOverlayId {
  try {
    return parseStoredOverlay(localStorage.getItem(OVERLAY_STORAGE_KEY));
  } catch {
    return DEFAULT_OVERLAY;
  }
}

function readStoredCursorEnabled(): boolean {
  try {
    return parseStoredCursorEnabled(localStorage.getItem(CURSOR_STORAGE_KEY));
  } catch {
    return DEFAULT_CURSOR_ENABLED;
  }
}

export function PaletteProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [seed, setSeedState] = useState<PaletteSeed>(DEFAULT_SEED);
  const [studioThemeId, setStudioThemeIdState] = useState<StudioThemeId | null>(
    DEFAULT_STUDIO_THEME_ID,
  );
  const [overlay, setOverlayState] = useState<GeoOverlayId>(DEFAULT_OVERLAY);
  const [customCursorEnabled, setCustomCursorEnabledState] = useState<boolean>(
    DEFAULT_CURSOR_ENABLED,
  );
  const [hapticsEnabled, setHapticsEnabledState] = useState<boolean>(
    DEFAULT_HAPTICS_ENABLED,
  );
  const [paletteRevision, setPaletteRevision] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setSeedState(readStoredSeed());
    setStudioThemeIdState(readStoredStudioTheme());
    setOverlayState(readStoredOverlay());
    setCustomCursorEnabledState(readStoredCursorEnabled());
    setHapticsEnabledState(readStoredHapticsEnabled());
    setMounted(true);
  }, []);

  const mode: "light" | "dark" = resolvedTheme === "light" ? "light" : "dark";

  // Write the CSS variables onto <html> and notify #geo-bg-canvas immediately
  useEffect(() => {
    if (!mounted) return;
    const vars = buildVars(seed, mode, studioThemeId);
    const root = document.documentElement;
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    root.style.setProperty("--ui-hue", String(seed.hue));
    root.dataset.studioTheme = studioThemeId ?? "custom";
    setPaletteRevision((rev) => rev + 1);
  }, [seed, mode, studioThemeId, mounted]);

  const setSeed = useCallback((next: PaletteSeed) => {
    setSeedState(next);
    setStudioThemeIdState(null);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      localStorage.setItem(STUDIO_THEME_STORAGE_KEY, "none");
    } catch {
      /* private mode: theme still applies for this session */
    }
  }, []);

  const setPreset = useCallback(
    (id: string) => {
      const preset = PRESETS.find((p) => p.id === id);
      if (preset) setSeed({ hue: preset.hue, softness: preset.softness });
    },
    [setSeed],
  );

  const setStudioTheme = useCallback(
    (id: StudioThemeId) => {
      const target = getStudioTheme(id);
      if (!target) return;
      setStudioThemeIdState(target.id);
      setSeedState(target.seed);
      setTheme(target.mode);
      try {
        localStorage.setItem(STUDIO_THEME_STORAGE_KEY, target.id);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(target.seed));
      } catch {
        /* ignore storage restrictions */
      }
    },
    [setTheme],
  );

  const setOverlay = useCallback((next: GeoOverlayId) => {
    setOverlayState(next);
    try {
      localStorage.setItem(OVERLAY_STORAGE_KEY, next);
    } catch {
      /* ignore storage restrictions */
    }
  }, []);

  const setCustomCursorEnabled = useCallback((enabled: boolean) => {
    setCustomCursorEnabledState(enabled);
    try {
      localStorage.setItem(CURSOR_STORAGE_KEY, String(enabled));
    } catch {
      /* ignore storage restrictions */
    }
  }, []);

  const setHapticsEnabled = useCallback((enabled: boolean) => {
    setHapticsEnabledState(enabled);
    writeStoredHapticsEnabled(enabled);
  }, []);

  const presetId = useMemo(() => {
    if (studioThemeId) return null;
    const match = PRESETS.find((p) => p.hue === seed.hue && p.softness === seed.softness);
    return match?.id ?? null;
  }, [seed, studioThemeId]);

  const toggleMode = useCallback(() => {
    const nextMode = mode === "dark" ? "light" : "dark";
    let nextStudioThemeId = studioThemeId;
    let nextSeed = seed;

    // Keep studio theme in sync if toggling between dark and light directly
    if (nextMode === "light" && studioThemeId && studioThemeId !== "minimal-light") {
      nextStudioThemeId = "minimal-light";
      nextSeed = STUDIO_THEMES[3].seed;
      setStudioThemeIdState("minimal-light");
      setSeedState(nextSeed);
      try {
        localStorage.setItem(STUDIO_THEME_STORAGE_KEY, "minimal-light");
      } catch {}
    } else if (nextMode === "dark" && studioThemeId === "minimal-light") {
      nextStudioThemeId = "dark-obsidian";
      nextSeed = STUDIO_THEMES[0].seed;
      setStudioThemeIdState("dark-obsidian");
      setSeedState(nextSeed);
      try {
        localStorage.setItem(STUDIO_THEME_STORAGE_KEY, "dark-obsidian");
      } catch {}
    }

    // Apply class and CSS tokens synchronously so startViewTransition captures the exact new theme
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      root.classList.toggle("dark", nextMode === "dark");
      root.classList.toggle("light", nextMode === "light");
      root.style.colorScheme = nextMode;
      const vars = buildVars(nextSeed, nextMode, nextStudioThemeId);
      Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
      root.style.setProperty("--ui-hue", String(nextSeed.hue));
      root.dataset.studioTheme = nextStudioThemeId ?? "custom";
    }

    setTheme(nextMode);

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(THEME_SYNC_EVENT, { detail: { mode: nextMode } }));
    }
  }, [mode, seed, setTheme, studioThemeId]);

  const triggerOverlayWave = useCallback((origin: OverlayWaveOrigin) => {
    dispatchOverlayWave(origin);
  }, []);

  const value = useMemo(
    () => ({
      seed,
      presetId,
      studioThemeId,
      setPreset,
      setStudioTheme,
      setSeed,
      mode,
      toggleMode,
      overlay,
      setOverlay,
      triggerOverlayWave,
      customCursorEnabled,
      setCustomCursorEnabled,
      hapticsEnabled,
      setHapticsEnabled,
      paletteRevision,
      mounted,
    }),
    [
      seed,
      presetId,
      studioThemeId,
      setPreset,
      setStudioTheme,
      setSeed,
      mode,
      toggleMode,
      overlay,
      setOverlay,
      triggerOverlayWave,
      customCursorEnabled,
      setCustomCursorEnabled,
      hapticsEnabled,
      setHapticsEnabled,
      paletteRevision,
      mounted,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
