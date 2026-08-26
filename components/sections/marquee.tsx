"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { STACK } from "@/lib/site";

const WORDS = STACK.flatMap((g) => g.items);

/** One slow horizontal line. Small, quiet, and the only ambient motion here. */
export function Marquee() {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.to("[data-track]", {
        xPercent: -50,
        duration: 38,
        ease: "none",
        repeat: -1,
      });
    },
    { scope },
  );

  return (
    <div
      ref={scope}
      className="overflow-hidden border-y border-line py-3.5"
      aria-hidden
    >
      <div data-track className="flex w-max gap-8 whitespace-nowrap will-change-transform">
        {[...WORDS, ...WORDS, ...WORDS, ...WORDS].map((w, i) => (
          <span
            key={i}
            className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted"
          >
            {w}
            <span className="ml-8 text-accent-text/60">/</span>
          </span>
        ))}
      </div>
    </div>
  );
}
