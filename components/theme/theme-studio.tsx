"use client";

import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
  Slider,
  Tooltip,
  useDisclosure,
} from "@heroui/react";
import {
  accentInk,
  PRESETS,
  SOFTNESS_MAX,
  SOFTNESS_MIN,
  STUDIO_THEMES,
  swatch,
  swatchGradient,
  tint,
} from "@/lib/palette";
import { GEO_OVERLAYS } from "@/lib/geo-overlay";
import { triggerHaptic } from "@/lib/haptics";
import { usePalette } from "@/components/theme/theme-context";
import { pauseSmoothScroll, resumeSmoothScroll } from "@/lib/scroll-bus";

function RailSlider({
  label,
  hint,
  value,
  min,
  max,
  rail,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  rail: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <span className="eyebrow">{label}</span>
        <span className="font-mono text-xs tabular-nums text-muted">{hint}</span>
      </div>
      <Slider
        aria-label={label}
        size="sm"
        minValue={min}
        maxValue={max}
        step={1}
        value={value}
        onChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
        onChangeEnd={() => triggerHaptic("micro")}
        classNames={{
          base: "w-full",
          trackWrapper: "py-1",
          track: `h-4 rounded-full border border-line ${rail} data-[fill-start=true]:border-line`,
          filler: "bg-transparent",
          thumb:
            "h-5 w-5 border-2 border-ink bg-surface shadow-none after:hidden data-[dragging=true]:scale-110",
        }}
      />
    </div>
  );
}

export function ThemeStudio() {
  const {
    seed,
    setSeed,
    presetId,
    setPreset,
    studioThemeId,
    setStudioTheme,
    overlay,
    setOverlay,
    customCursorEnabled,
    setCustomCursorEnabled,
    hapticsEnabled,
    setHapticsEnabled,
    mode,
    toggleMode,
    mounted,
  } = usePalette();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [tab, setTab] = useState<"presets" | "custom">("presets");

  useEffect(() => {
    if (isOpen) {
      pauseSmoothScroll();
    } else {
      resumeSmoothScroll();
    }
    return () => {
      resumeSmoothScroll();
    };
  }, [isOpen]);

  const activeStudioTheme = STUDIO_THEMES.find((t) => t.id === studioThemeId);
  const activePreset = PRESETS.find((p) => p.id === presetId);
  const triggerLabel = activeStudioTheme?.shortName ?? activePreset?.name ?? "Custom";

  return (
    <>
      <Tooltip content="Theme & Overlay Studio" placement="bottom" delay={250} closeDelay={0}>
        <button
          type="button"
          onClick={() => {
            triggerHaptic("micro");
            onOpen();
          }}
          aria-label="Open theme settings"
          className="tactile-press glass-nav group flex h-11 items-center gap-2 rounded-full px-3 transition-transform hover:scale-[1.03] sm:h-12 sm:px-3.5"
        >
          <span
            className="h-4 w-4 rounded-full border border-white/40 shadow-sm"
            style={{
              background: mounted
                ? activeStudioTheme
                  ? activeStudioTheme.preview
                  : activePreset
                    ? swatchGradient(activePreset)
                    : swatch(seed)
                : undefined,
            }}
          />
          <span className="hidden font-mono text-xs font-medium text-ink/85 group-hover:text-ink sm:inline whitespace-nowrap">
            {mounted ? triggerLabel : "Theme"}
          </span>
        </button>
      </Tooltip>

      <Modal
        isOpen={isOpen}
        onClose={onClose}
        size="lg"
        placement="center"
        scrollBehavior="inside"
        backdrop="blur"
        hideCloseButton
        classNames={{
          wrapper: "z-[80] items-center justify-center p-3 sm:p-6 overflow-hidden",
          backdrop: "z-[79] bg-ink/30",
          base: "m-0 w-full max-w-[calc(100vw-1.5rem)] sm:max-w-lg max-h-[85dvh] flex flex-col border border-line bg-surface text-ink rounded-2xl shadow-2xl",
          header: "shrink-0 border-b border-line px-4 py-4 sm:px-6 sm:pt-5 sm:pb-4",
          body: "flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:pb-6 sm:pt-5",
        }}
      >
        <ModalContent>
          <ModalHeader className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
                Color &amp; Surface Studio
              </h2>
              <p className="mt-1 text-xs leading-snug text-muted sm:text-sm">
                Switch architectural themes, vibrant palettes, and live geometric canvas overlays.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("micro");
                onClose();
              }}
              className="tactile-press shrink-0 rounded-xl border border-line px-3 py-2 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent-text"
              aria-label="Close theme settings"
            >
              Close
            </button>
          </ModalHeader>

          <ModalBody data-scroll-prevent>
            {/* Appearance, Custom Cursor & Haptics Quick Controls */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-muted">Appearance</span>
                <div className="flex gap-1 rounded-xl border border-line p-1">
                  {(["light", "dark"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        triggerHaptic("micro");
                        if (mode !== m) toggleMode();
                      }}
                      className={`tactile-press rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                        mode === m ? "bg-accent text-accent-ink" : "text-muted hover:text-ink"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted">Custom Cursor</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={customCursorEnabled}
                    aria-label="Toggle custom cursor in color studio"
                    onClick={() => {
                      triggerHaptic("micro");
                      setCustomCursorEnabled(!customCursorEnabled);
                    }}
                    className={`tactile-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      customCursorEnabled ? "border-accent bg-accent" : "border-line bg-bg/80"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform duration-200 ${
                        customCursorEnabled ? "translate-x-[22px]" : "translate-x-[3px]"
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted">Haptics</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hapticsEnabled}
                    aria-label="Toggle haptic feedback in color studio"
                    data-testid="studio-haptics-toggle"
                    onClick={() => {
                      const next = !hapticsEnabled;
                      setHapticsEnabled(next);
                      if (next) triggerHaptic("micro", { enabled: true });
                    }}
                    className={`tactile-press relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                      hapticsEnabled ? "border-accent bg-accent" : "border-line bg-bg/80"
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
            </div>

            <div className="mb-5 border-b border-line pb-4">
              <span className="mb-2 block text-xs font-medium text-muted">
                Geometric Background Overlay
              </span>
              <div className="flex flex-wrap gap-1.5">
                {GEO_OVERLAYS.map((item) => {
                  const active = overlay === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic("micro");
                        setOverlay(item.id);
                      }}
                      className={`tactile-press rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? "border-accent bg-accent text-accent-ink"
                          : "border-line text-muted hover:border-ink/40 hover:text-ink"
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Signature Architectural Themes */}
            <div className="mb-5">
              <span className="mb-2 block text-xs font-medium text-muted">Studio Themes</span>
              <div className="grid grid-cols-2 gap-2">
                {STUDIO_THEMES.map((theme) => {
                  const active = studioThemeId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        triggerHaptic("micro");
                        setStudioTheme(theme.id);
                      }}
                      className={`tactile-press flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                        active
                          ? "border-accent bg-accent/12 text-ink"
                          : "border-line hover:border-ink/40"
                      }`}
                    >
                      <span
                        className="h-7 w-7 shrink-0 rounded-lg border border-white/20"
                        style={{ background: theme.preview }}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold text-ink">
                          {theme.name}
                        </span>
                        <span className="block truncate text-[10px] text-muted capitalize">
                          {theme.mode} canvas
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex w-fit gap-1 rounded-xl border border-line p-1">
                {(["presets", "custom"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      triggerHaptic("micro");
                      setTab(t);
                    }}
                    aria-pressed={tab === t}
                    className={`tactile-press rounded-lg px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                      tab === t ? "bg-accent text-accent-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {t === "presets" ? "12 Color Palettes" : "Custom"}
                  </button>
                ))}
              </div>

              {tab === "presets" && (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium text-muted">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden />
                  <span>Best Pick</span>
                </span>
              )}
            </div>

            {tab === "presets" ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {PRESETS.map((p) => {
                  const active = presetId === p.id;
                  const color = accentInk(p, mode);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("micro");
                        setPreset(p.id);
                      }}
                      aria-pressed={active}
                      aria-label={p.recommended ? `${p.name} — Best Pick theme` : p.name}
                      data-recommended={p.recommended ? "true" : undefined}
                      style={
                        active
                          ? {
                              background: tint(p, mode),
                              borderColor: color,
                              boxShadow: `inset 0 0 0 1px ${color}`,
                            }
                          : undefined
                      }
                      className={`tactile-press group flex flex-col gap-2 rounded-xl border p-2.5 text-left transition-colors sm:p-3 ${
                        active ? "" : "border-line hover:border-ink/40"
                      }`}
                    >
                      <span
                        className="relative block h-9 w-full overflow-hidden rounded-lg sm:h-11"
                        style={{ background: swatchGradient(p) }}
                      >
                        {p.recommended && (
                          <span
                            title="Best Pick — Recommended Theme"
                            className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold leading-none tracking-tight text-amber-200 shadow-sm backdrop-blur-md"
                          >
                            <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" aria-hidden />
                            <span>Best Pick</span>
                          </span>
                        )}
                      </span>
                      <span className="block">
                        <span
                          className="flex items-center gap-1 text-sm font-semibold"
                          style={active ? { color } : undefined}
                        >
                          <span className="truncate">{p.name}</span>
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-muted">
                          {p.note}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-5">
                <RailSlider
                  label="Primary Hue"
                  hint={`${Math.round(seed.hue)}°`}
                  value={seed.hue}
                  min={0}
                  max={360}
                  rail="hue-rail"
                  onChange={(hue) => setSeed({ ...seed, hue })}
                />
                <RailSlider
                  label="Vibrancy"
                  hint={`${Math.round(seed.softness)}%`}
                  value={seed.softness}
                  min={SOFTNESS_MIN}
                  max={SOFTNESS_MAX}
                  rail="softness-rail"
                  onChange={(softness) => setSeed({ ...seed, softness })}
                />

                <div>
                  <span className="text-xs font-medium text-muted">Live Palette</span>
                  <div className="mt-2 grid grid-cols-5 overflow-hidden rounded-xl border border-line">
                    {(["--ui-bg", "--ui-surface", "--ui-accent", "--ui-accent-2", "--ui-accent-3"] as const).map(
                      (v) => (
                        <div key={v} className="border-r border-line last:border-r-0">
                          <div className="h-10 sm:h-12" style={{ background: `hsl(var(${v}))` }} />
                          <div className="border-t border-line px-1 py-1 text-center font-mono text-[10px] text-muted">
                            {v.replace("--ui-", "")}
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                </div>

                <Button
                  variant="bordered"
                  radius="lg"
                  className="tactile-press w-full border-line text-xs font-semibold text-ink data-[hover=true]:border-accent"
                  onPress={() => {
                    triggerHaptic("micro");
                    setStudioTheme("dark-obsidian");
                  }}
                >
                  Reset to Dark Obsidian
                </Button>
              </div>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  );
}
