"use client";

import { useState } from "react";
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
        backdrop="blur"
        hideCloseButton
        classNames={{
          backdrop: "bg-ink/20",
          base: "border border-line bg-surface text-ink rounded-none",
          body: "px-6 pb-7 pt-0",
          header: "px-6 pt-6 pb-4",
        }}
      >
        <ModalContent>
          <ModalHeader className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-2xl tracking-tight">Theme</h2>
              <p className="mt-1 text-sm text-muted">
                Saturation is capped, so every palette stays pastel.
              </p>
            </div>
            <button onClick={onClose} className="eyebrow hover:text-ink" aria-label="Close">
              Close
            </button>
          </ModalHeader>

          <ModalBody>
            {/* Light / dark ------------------------------------------------ */}
            <div className="mb-6 flex items-center justify-between border-y border-line py-4">
              <span className="eyebrow">Appearance</span>
              <div className="flex gap-1 rounded-full border border-line p-1">
                {(["light", "dark"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => mode !== m && toggleMode()}
                    className={`rounded-full px-4 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] transition-colors ${
                      mode === m ? "bg-accent text-accent-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Tabs -------------------------------------------------------- */}
            <div className="mb-5 inline-flex gap-1 rounded-full border border-line p-1 w-fit">
              {(["presets", "custom"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  aria-pressed={tab === t}
                  className={`eyebrow rounded-full px-4 py-1.5 transition-colors ${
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
                          ? { background: tint(p, mode), borderColor: color, boxShadow: `inset 0 0 0 1px ${color}` }
                          : undefined
                      }
                      className={`group flex flex-col gap-3 border p-3 text-left transition-colors ${
                        active ? "" : "border-line hover:border-ink/40"
                      }`}
                    >
                      <span
                        className="h-12 w-full border border-ink/10"
                        style={{ background: swatch(p) }}
                      />
                      <span className="relative pr-5">
                        <span
                          className="block text-sm"
                          style={active ? { color } : undefined}
                        >
                          {p.name}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-muted">{p.note}</span>
                        {active && (
                          <svg
                            viewBox="0 0 20 20"
                            fill={swatch(p)}
                            className="absolute bottom-0 right-0 h-5 w-5"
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
              <div className="space-y-6">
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
                        <div className="h-14" style={{ background: `hsl(var(${v}))` }} />
                        <div className="border-t border-line px-1.5 py-1 font-mono text-[9px] text-muted">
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
