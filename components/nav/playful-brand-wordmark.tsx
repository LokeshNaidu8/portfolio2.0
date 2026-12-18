"use client";

import {
  ABOUT_PROMPT_LABEL,
  DOWNLOADING_MODEL_LABEL,
  GEMMA_MODEL_READY_LABEL,
  HOME_PROMPT_LABEL,
  type BrandPillLabelMode,
} from "@/lib/brand-pill-home-prompt";
import { SITE } from "@/lib/site";

export interface PlayfulBrandWordmarkProps {
  /** Extra classes applied to the inner clipped text row (e.g. dimmed while roaming) */
  dimmed?: boolean;
  /** Optional ref to the "Lokesh Naidu." text layer for GPU swap transitions */
  brandLayerRef?: React.Ref<HTMLSpanElement>;
  /** Optional ref to the armed "Go to Home" text layer; omit on clones without prompt swap */
  homePromptLayerRef?: React.Ref<HTMLSpanElement>;
  /** Optional ref to the armed "Go to About Me" overlay layer; kept absolute so pill never resizes */
  aboutPromptLayerRef?: React.Ref<HTMLSpanElement>;
  /** Optional ref to the "Gemma Model" downloading overlay layer; kept absolute so pill never resizes */
  downloadingLayerRef?: React.Ref<HTMLSpanElement>;
  /** Optional ref to the "[✓] Gemma Model" completion tick overlay layer; kept absolute so pill never resizes */
  readyTickLayerRef?: React.Ref<HTMLSpanElement>;
  /** Label shown while armed for Home navigation */
  homePromptLabel?: string;
  /** Label shown while armed for About Me navigation */
  aboutPromptLabel?: string;
  /** Label shown while Gemma downloads in the browser (e.g. "Gemma Model" or "Gemma 48%") */
  downloadingLabel?: string;
  /** Label shown beside the completion SVG tick mark */
  readyTickLabel?: string;
  /** Current priority label mode for screen readers */
  labelMode?: BrandPillLabelMode;
  /** Accessible state toggle for screen readers */
  isHomeArmed?: boolean;
}

/**
 * Renders "Lokesh Naidu." inside an `inline-grid` (`place-items: center`, `grid-area: 1 / 1`)
 * stack alongside the optional "Go to Home" layer and strictly absolute overlays for
 * "Gemma Model", completion SVG checkmark, and "Go to About Me" so swapping labels is 100%
 * GPU-composited (`transform` + `opacity`) and NEVER changes the pill's width or height.
 */
export function PlayfulBrandWordmark({
  dimmed = false,
  brandLayerRef,
  homePromptLayerRef,
  aboutPromptLayerRef,
  downloadingLayerRef,
  readyTickLayerRef,
  homePromptLabel = HOME_PROMPT_LABEL,
  aboutPromptLabel = ABOUT_PROMPT_LABEL,
  downloadingLabel = DOWNLOADING_MODEL_LABEL,
  readyTickLabel = DOWNLOADING_MODEL_LABEL,
  labelMode,
  isHomeArmed = false,
}: PlayfulBrandWordmarkProps) {
  const chars = Array.from(SITE.name);
  const resolvedMode: BrandPillLabelMode = labelMode ?? (isHomeArmed ? "home-prompt" : "brand");
  const srText =
    resolvedMode === "home-prompt"
      ? homePromptLabel
      : resolvedMode === "about-prompt"
        ? aboutPromptLabel
        : resolvedMode === "ready-tick"
          ? GEMMA_MODEL_READY_LABEL
          : resolvedMode === "downloading"
            ? downloadingLabel
            : `${SITE.name}.`;

  return (
    <span
      data-testid="brand-wordmark-stage"
      className={`relative z-10 flex h-full w-full items-center justify-center overflow-hidden rounded-full px-4 sm:px-5 transition-colors duration-200 group-hover:text-accent ${
        dimmed ? "opacity-35" : ""
      }`}
    >
      <span className="sr-only">{srText}</span>
      <span
        aria-hidden="true"
        className="inline-grid place-items-center leading-none select-none"
      >
        <span
          ref={brandLayerRef}
          data-testid="brand-label-default"
          style={{ gridArea: "1 / 1" }}
          className="inline-flex items-baseline whitespace-nowrap leading-none will-change-[transform,opacity]"
        >
          {chars.map((ch, idx) => {
            if (ch === " ") {
              return (
                <span key={`sp-${idx}`} className="inline-block w-[0.28em]">
                  &nbsp;
                </span>
              );
            }

            if (ch === "i") {
              return (
                <span
                  key={`ch-${idx}`}
                  data-brand-char="true"
                  data-char="i"
                  className="relative inline-block will-change-transform"
                >
                  {/* Native bold font stem with native dot cleanly masked off */}
                  <span
                    className="inline-block"
                    style={{ clipPath: "inset(34% 0 0 0)" }}
                  >
                    i
                  </span>
                  {/* Independent playful dot of "i" inheriting current text color */}
                  <span
                    data-brand-idot="true"
                    className="pointer-events-none absolute left-1/2 top-[0.14em] h-[0.155em] w-[0.155em] -translate-x-1/2 rounded-full bg-current will-change-transform"
                  />
                </span>
              );
            }

            return (
              <span
                key={`ch-${idx}`}
                data-brand-char="true"
                data-char={ch}
                className="inline-block will-change-transform"
              >
                {ch}
              </span>
            );
          })}

          <span
            data-brand-char="true"
            data-brand-period="true"
            data-char="."
            className="inline-block text-accent transition-colors duration-200 group-hover:text-ink will-change-transform"
          >
            .
          </span>
        </span>

        {homePromptLayerRef !== undefined && (
          <span
            ref={homePromptLayerRef}
            data-testid="brand-label-home-prompt"
            style={{
              gridArea: "1 / 1",
              opacity: 0,
              transform: "translate3d(0, 16px, 0)",
            }}
            className="inline-flex items-center justify-center whitespace-nowrap leading-none text-ink transition-colors duration-200 group-hover:text-accent-text will-change-[transform,opacity]"
          >
            {homePromptLabel}
          </span>
        )}
      </span>

      {downloadingLayerRef !== undefined && (
        <span
          ref={downloadingLayerRef}
          aria-hidden="true"
          data-testid="brand-label-downloading"
          style={{
            opacity: 0,
            transform: "translate3d(0, 12px, 0)",
          }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap font-sans text-[11px] sm:text-[12px] font-semibold tracking-normal tabular-nums text-ink transition-colors duration-200 group-hover:text-accent-text will-change-[transform,opacity]"
        >
          {downloadingLabel}
        </span>
      )}

      {readyTickLayerRef !== undefined && (
        <span
          ref={readyTickLayerRef}
          aria-hidden="true"
          data-testid="brand-label-ready-tick"
          style={{
            opacity: 0,
            transform: "translate3d(0, 10px, 0)",
          }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center gap-1.5 whitespace-nowrap font-sans text-[11px] sm:text-[12px] font-semibold tracking-normal text-ink will-change-[transform,opacity]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="h-3.5 w-3.5 shrink-0 text-accent"
            fill="none"
          >
            <path
              d="M3.25 8.5L6.5 11.75L12.75 4.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{readyTickLabel}</span>
        </span>
      )}

      {aboutPromptLayerRef !== undefined && (
        <span
          ref={aboutPromptLayerRef}
          aria-hidden="true"
          data-testid="brand-label-about-prompt"
          style={{
            opacity: 0,
            transform: "translate3d(0, 14px, 0)",
          }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center whitespace-nowrap font-sans text-[11px] sm:text-[12.5px] font-semibold tracking-normal text-ink transition-colors duration-200 group-hover:text-accent-text will-change-[transform,opacity]"
        >
          {aboutPromptLabel}
        </span>
      )}
    </span>
  );
}
