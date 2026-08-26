"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useTheme } from "next-themes";
import {
  DEFAULT_SEED,
  PRESETS,
  STORAGE_KEY,
  buildVars,
  type PaletteSeed,
} from "@/lib/palette";

type PaletteCtx = {
  seed: PaletteSeed;
  presetId: string | null;
  setPreset: (id: string) => void;
  setSeed: (seed: PaletteSeed) => void;
  mode: "light" | "dark";
  toggleMode: () => void;
  mounted: boolean;
};

const Ctx = createContext<PaletteCtx | null>(null);

export function usePalette() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePalette must be used inside PaletteProvider");
  return ctx;
}

function readStored(): PaletteSeed {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SEED;
    const parsed = JSON.parse(raw);
    if (typeof parsed.hue === "number" && typeof parsed.softness === "number") return parsed;
  } catch {
    /* corrupt or unavailable storage falls back to the default seed */
  }
  return DEFAULT_SEED;
}

export function PaletteProvider({ children }: { children: React.ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [seed, setSeedState] = useState<PaletteSeed>(DEFAULT_SEED);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setSeedState(readStored());
    setMounted(true);
  }, []);

  const mode: "light" | "dark" = resolvedTheme === "dark" ? "dark" : "light";

  // Write the variables onto <html>. Runs on seed change and on mode change.
  useEffect(() => {
    if (!mounted) return;
    const vars = buildVars(seed, mode);
    const root = document.documentElement;
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    root.style.setProperty("--h", String(seed.hue));
  }, [seed, mode, mounted]);

  const setSeed = useCallback((next: PaletteSeed) => {
    setSeedState(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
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

  const presetId = useMemo(() => {
    const match = PRESETS.find((p) => p.hue === seed.hue && p.softness === seed.softness);
    return match?.id ?? null;
  }, [seed]);

  const toggleMode = useCallback(() => {
    setTheme(mode === "dark" ? "light" : "dark");
  }, [mode, setTheme]);

  const value = useMemo(
    () => ({ seed, presetId, setPreset, setSeed, mode, toggleMode, mounted }),
    [seed, presetId, setPreset, setSeed, mode, toggleMode, mounted],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
