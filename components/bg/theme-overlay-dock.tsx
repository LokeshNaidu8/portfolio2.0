"use client";

import { useEffect, useRef, useState } from "react";
import { Compass, Grid3X3, Hexagon, Layers, Share2, SlidersHorizontal, X } from "lucide-react";
import { usePalette } from "@/components/theme/theme-context";
import { GEO_OVERLAYS, type GeoOverlayId } from "@/lib/geo-overlay";
import { triggerHaptic } from "@/lib/haptics";
import { STUDIO_THEMES } from "@/lib/palette";

const OVERLAY_ICON: Record<GeoOverlayId, React.ComponentType<{ className?: string }>> = {
  grid: Grid3X3,
  isometric: Hexagon,
  constellation: Share2,
  radial: Compass,
  none: X,
};

/**
 * Unobtrusive floating Theme & Geometric Overlay Control Drawer.
 * Collapses to a compact 44px button in the bottom-right corner and opens
 * cleanly to independently switch the 4 signature themes and 5 canvas overlays.
 */
export function ThemeOverlayDock() {
  const {
    studioThemeId,
    setStudioTheme,
    overlay,
    setOverlay,
    customCursorEnabled,
    setCustomCursorEnabled,
    hapticsEnabled,
    setHapticsEnabled,
    mounted,
  } = usePalette();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const activeTheme = STUDIO_THEMES.find((t) => t.id === studioThemeId);
  const activeOverlay = GEO_OVERLAYS.find((o) => o.id === overlay) ?? GEO_OVERLAYS[0];

  return (
    <div
      ref={rootRef}
      className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2.5 sm:right-6 sm:bottom-6"
    >
      {open && (
        <section
          role="dialog"
          aria-label="Theme and background overlay controls"
          data-testid="theme-overlay-drawer"
          className="glass-nav w-[min(320px,calc(100vw-2rem))] rounded-2xl p-4 text-ink shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between border-b border-line/80 pb-2.5">
            <div className="flex items-center gap-2">
              <Layers className="h-3.5 w-3.5 text-accent" />
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
                Surface Studio
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("micro");
                setOpen(false);
              }}
              aria-label="Close surface controls"
              className="tactile-press flex h-7 w-7 items-center justify-center rounded-lg border border-line/80 text-muted transition-colors hover:border-accent hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Independent Color Theme Selector */}
          <div className="mb-4">
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.15em] text-muted">
              Color Theme
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {STUDIO_THEMES.map((theme) => {
                const active = studioThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    data-testid={`studio-theme-${theme.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic("micro");
                      setStudioTheme(theme.id);
                    }}
                    className={`tactile-press flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                      active
                        ? "border-accent bg-accent/14 text-ink"
                        : "border-line/80 bg-bg/50 text-muted hover:border-ink/35 hover:text-ink"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/25"
                      style={{ background: theme.preview }}
                    />
                    <span className="truncate text-xs font-medium">{theme.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Independent Background Overlay Selector */}
          <div className="mb-3.5">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-mono text-[10px] uppercase tracking-[0.15em] text-muted">
                Background Overlay
              </p>
              <span className="font-mono text-[10px] text-accent-text">
                {activeOverlay.shortLabel}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-1">
              {GEO_OVERLAYS.map((preset) => {
                const active = overlay === preset.id;
                const Icon = OVERLAY_ICON[preset.id];
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`overlay-preset-${preset.id}`}
                    aria-pressed={active}
                    onClick={() => {
                      triggerHaptic("micro");
                      setOverlay(preset.id);
                    }}
                    className={`tactile-press flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-accent bg-accent/14 text-ink"
                        : "border-transparent bg-bg/40 text-muted hover:border-line hover:text-ink"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? "text-accent" : "text-muted"
                        }`}
                      />
                      <span className="truncate text-xs font-medium">{preset.label}</span>
                    </div>
                    {active && (
                      <span className="font-mono text-[10px] font-semibold text-accent-text whitespace-nowrap shrink-0">
                        Active
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Cursor & Haptic Feedback Accessibility Toggles */}
          <div className="space-y-3 border-t border-line/80 pt-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="block text-xs font-medium text-ink">Custom Cursor</span>
                <span className="block text-[10px] text-muted">Glass aura &amp; spotlight lens</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={customCursorEnabled}
                aria-label="Toggle custom cursor"
                data-testid="custom-cursor-toggle"
                onClick={() => {
                  triggerHaptic("micro");
                  setCustomCursorEnabled(!customCursorEnabled);
                }}
                className={`tactile-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  customCursorEnabled
                    ? "border-accent bg-accent"
                    : "border-line bg-bg/80"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-200 ${
                    customCursorEnabled ? "translate-x-[22px]" : "translate-x-[3px]"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="block text-xs font-medium text-ink">Haptic Feedback</span>
                <span className="block text-[10px] text-muted">Tactile vibrations on taps &amp; waves</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hapticsEnabled}
                aria-label="Toggle haptic feedback"
                data-testid="haptics-toggle"
                onClick={() => {
                  const next = !hapticsEnabled;
                  setHapticsEnabled(next);
                  if (next) {
                    triggerHaptic("micro", { enabled: true });
                  }
                }}
                className={`tactile-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                  hapticsEnabled
                    ? "border-accent bg-accent"
                    : "border-line bg-bg/80"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-200 ${
                    hapticsEnabled ? "translate-x-[22px]" : "translate-x-[3px]"
                  }`}
                />
              </button>
            </div>
          </div>
        </section>
      )}

      <button
        type="button"
        data-testid="theme-overlay-dock-trigger"
        aria-expanded={open}
        aria-label={open ? "Close theme and overlay controls" : "Open theme and overlay controls"}
        onClick={() => {
          triggerHaptic("micro");
          setOpen((prev) => !prev);
        }}
        className="tactile-press glass-nav group flex h-11 items-center gap-2 rounded-full px-3.5 text-xs font-medium text-ink transition-transform hover:scale-[1.03]"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
        <span className="whitespace-nowrap font-mono text-[11px]">
          {mounted
            ? `${activeTheme ? activeTheme.shortName : "Custom"} · ${activeOverlay.shortLabel}`
            : "Grid"}
        </span>
      </button>
    </div>
  );
}
