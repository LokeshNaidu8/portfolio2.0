"use client";

import { SITE } from "@/lib/site";

export interface PlayfulBrandWordmarkProps {
  /** Extra classes applied to the inner clipped text row (e.g. dimmed while roaming) */
  dimmed?: boolean;
}

/**
 * Splits "Lokesh Naidu." into GPU-animatable character spans with an independent
 * tittle dot on the letter "i" (`data-brand-idot`) and accent period (`data-brand-period`),
 * housed inside a full-pill-height `overflow-hidden rounded-full` stage so playful
 * inner letter and "i"-dot motion stays strictly contained inside the pill.
 */
export function PlayfulBrandWordmark({ dimmed = false }: PlayfulBrandWordmarkProps) {
  const chars = Array.from(SITE.name);

  return (
    <span
      data-testid="brand-wordmark-stage"
      className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full px-4 sm:px-5 transition-colors duration-200 group-hover:text-accent ${
        dimmed ? "opacity-35" : ""
      }`}
    >
      <span className="sr-only">{SITE.name}.</span>
      <span
        aria-hidden="true"
        className="inline-flex items-baseline leading-none select-none"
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
    </span>
  );
}
