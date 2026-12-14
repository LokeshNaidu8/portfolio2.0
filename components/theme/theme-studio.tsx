"use client";

import { useEffect, useState } from "react";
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
import { accentInk, PRESETS, SOFTNESS_MAX, SOFTNESS_MIN, swatch, tint } from "@/lib/palette";
import { usePalette } from "@/components/theme/theme-context";

/** HeroUI slider, restyled to sit on a gradient rail instead of its own track. */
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
        <span className="font-mono text-[11px] text-muted">{hint}</span>
      </div>
      <Slider
        aria-label={label}
        size="sm"
        minValue={min}
        maxValue={max}
        step={1}
        value={value}
        onChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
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
  const { seed, setSeed, presetId, setPreset, mode, toggleMode, mounted } = usePalette();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [tab, setTab] = useState<"presets" | "custom">("presets");

  // Pause Lenis background scroll while the modal is open so touch/wheel scroll
  // inside the modal body works smoothly on mobile and desktop.
  useEffect(() => {
    if (isOpen) {
      window.__lenis?.stop();
    } else {
      window.__lenis?.start();
    }
    return () => {
      window.__lenis?.start();
    };
  }, [isOpen]);

  return (
    <>
      <Tooltip content="Theme" placement="left" delay={300} closeDelay={0}>
        <button
          onClick={onOpen}
          aria-label="Open theme settings"
          className="group flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-3 transition-colors hover:border-ink/40"
        >
          <span
            className="h-3.5 w-3.5 rounded-full border border-ink/15"
            style={{ background: mounted ? swatch(seed) : undefined }}
          />
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted group-hover:text-ink">
            {mounted ? (presetId ? PRESETS.find((p) => p.id === presetId)!.name : "Custom") : "Theme"}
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
          backdrop: "z-[79] bg-ink/25",
          base: "m-0 w-full max-w-[calc(100vw-1.5rem)] sm:max-w-lg max-h-[85dvh] flex flex-col border border-line bg-surface text-ink rounded-none shadow-xl",
          header: "shrink-0 border-b border-line px-4 py-4 sm:px-6 sm:pt-6 sm:pb-4",
          body: "flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:pb-7 sm:pt-5",
        }}
      >
        <ModalContent>
          <ModalHeader className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-xl tracking-tight sm:text-2xl">Theme</h2>
              <p className="mt-1 text-xs leading-snug text-muted sm:text-sm">
                Saturation is capped, so every palette stays pastel.
              </p>
            </div>
            <button
              onClick={onClose}
              className="eyebrow shrink-0 border border-line px-3 py-2 hover:border-ink hover:text-ink"
              aria-label="Close theme settings"
            >
              Close
            </button>
          </ModalHeader>

          <ModalBody data-lenis-prevent>
            {/* Light / dark ------------------------------------------------ */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4 sm:mb-5">
              <span className="eyebrow">Appearance</span>
              <div className="flex gap-1 rounded-full border border-line p-1">
                {(["light", "dark"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => mode !== m && toggleMode()}
                    className={`rounded-full px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors sm:px-4 ${
                      mode === m ? "bg-accent text-accent-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Tabs -------------------------------------------------------- */}
            <div className="mb-4 inline-flex w-fit gap-1 rounded-full border border-line p-1 sm:mb-5">
              {(["presets", "custom"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  aria-pressed={tab === t}
                  className={`eyebrow rounded-full px-3.5 py-1.5 transition-colors sm:px-4 ${
                    tab === t ? "bg-accent text-accent-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {tab === "presets" ? (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {PRESETS.map((p) => {
                  const active = presetId === p.id;
                  const color = accentInk(p, mode);
                  return (
                    <button
                      key={p.id}
                      onClick={() => setPreset(p.id)}
                      aria-pressed={active}
                      style={
                        active
                          ? {
                              background: tint(p, mode),
                              borderColor: color,
                              boxShadow: `inset 0 0 0 1px ${color}`,
                            }
                          : undefined
                      }
                      className={`group flex flex-col gap-2 border p-2.5 text-left transition-colors sm:gap-3 sm:p-3 ${
                        active ? "" : "border-line hover:border-ink/40"
                      }`}
                    >
                      <span
                        className="h-8 w-full border border-ink/10 sm:h-12"
                        style={{ background: swatch(p) }}
                      />
                      <span className="relative block pr-5">
                        <span
                          className="block text-sm font-medium"
                          style={active ? { color } : undefined}
                        >
                          {p.name}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-muted sm:text-xs">
                          {p.note}
                        </span>
                        {active && (
                          <svg
                            viewBox="0 0 20 20"
                            fill={swatch(p)}
                            className="absolute right-0 top-0 h-4 w-4 sm:bottom-0 sm:top-auto sm:h-5 sm:w-5"
                          >
                            <path
                              fillRule="evenodd"
                              clipRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z"
                            />
                          </svg>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-5 sm:space-y-6">
                <RailSlider
                  label="Hue"
                  hint={`${Math.round(seed.hue)}°`}
                  value={seed.hue}
                  min={0}
                  max={360}
                  rail="hue-rail"
                  onChange={(hue) => setSeed({ ...seed, hue })}
                />
                <RailSlider
                  label="Softness"
                  hint={`${Math.round(seed.softness)}%`}
                  value={seed.softness}
                  min={SOFTNESS_MIN}
                  max={SOFTNESS_MAX}
                  rail="softness-rail"
                  onChange={(softness) => setSeed({ ...seed, softness })}
                />

                <div>
                  <span className="eyebrow">Result</span>
                  <div className="mt-2 grid grid-cols-5 border border-line">
                    {(["--bg", "--surface", "--line", "--accent", "--ink"] as const).map((v) => (
                      <div key={v} className="border-r border-line last:border-r-0">
                        <div className="h-10 sm:h-14" style={{ background: `hsl(var(${v}))` }} />
                        <div className="border-t border-line px-1 py-1 font-mono text-[9px] text-muted sm:px-1.5">
                          {v.replace("--", "")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <Button
                  variant="bordered"
                  radius="none"
                  className="w-full border-line font-mono text-[11px] uppercase tracking-[0.14em] text-muted data-[hover=true]:border-ink data-[hover=true]:text-ink"
                  onPress={() => setPreset(PRESETS[0].id)}
                >
                  Reset to Porcelain
                </Button>
              </div>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  );
}
