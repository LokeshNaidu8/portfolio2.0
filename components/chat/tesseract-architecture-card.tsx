"use client";

import { useState } from "react";
import { ChevronDown, Cpu, Lock, ServerOff } from "lucide-react";

const ARCHITECTURE_SPECS = [
  {
    icon: ServerOff,
    label: "Zero Backend Server",
    detail:
      "No hosted LLM server or external API calls; inference happens entirely in your browser tab.",
  },
  {
    icon: Cpu,
    label: "Client-Side Execution",
    detail:
      "Powered by local WebAssembly / WebGPU inside a persistent background Web Worker.",
  },
  {
    icon: Lock,
    label: "100% Private & Cached",
    detail:
      "Your questions never leave your device, and once downloaded, the model stays cached in your browser.",
  },
] as const;

export function TesseractArchitectureCard() {
  const [expanded, setExpanded] = useState(false);

  return (
    <aside
      data-testid="tesseract-architecture-card"
      aria-label="Engineering Highlight: Serverless Client-Side LLM"
      className="relative overflow-hidden rounded-3xl border border-line bg-surface/85 p-5 shadow-[0_18px_42px_-26px_rgba(15,23,42,0.2)] backdrop-blur-sm sm:p-6"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent"
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-[68ch]">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-text">
            Architecture · Client-Side Inference
          </p>
          <h3 className="mt-1 font-display text-lg font-bold tracking-tight text-ink sm:text-xl">
            Engineering Highlight: Serverless Client-Side LLM
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Most AI chatbots rely on backend servers and paid cloud APIs to host an LLM. As a
            showcase of modern frontend and AI engineering, Tesseract runs a real language model
            directly inside your browser—with zero backend server—proving that private, responsive
            AI can work right on the client side.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-controls="tesseract-arch-specs"
          data-testid="tesseract-arch-toggle"
          className="inline-flex shrink-0 items-center justify-between gap-2 rounded-xl border border-line bg-bg/80 px-3.5 py-2 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-accent/60 hover:text-accent-text md:hidden"
        >
          <span>How does this run without a server?</span>
          <ChevronDown
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 text-accent-text transition-transform duration-300 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>

      <div
        id="tesseract-arch-specs"
        className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out md:mt-5 md:grid-rows-[1fr] md:opacity-100 ${
          expanded ? "mt-4 grid-rows-[1fr] opacity-100" : "mt-0 grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          <div className="grid gap-3 md:grid-cols-3">
            {ARCHITECTURE_SPECS.map(({ icon: Icon, label, detail }) => (
              <div
                key={label}
                className="flex items-start gap-3 rounded-2xl border border-line bg-bg/75 p-3.5 transition-colors hover:border-accent/40"
              >
                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent-text">
                  <Icon aria-hidden="true" className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink">
                    {label}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
