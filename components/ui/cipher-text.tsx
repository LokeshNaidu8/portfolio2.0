"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildCipherFrame } from "@/lib/text-cipher";

/**
 * Algorithmic Split-Character / Cipher Hover effect.
 * On pointer enter or keyboard focus, ripples a crisp technical character
 * scramble across each word while keeping word bounding boxes locked to the
 * resting copy so lines never re-wrap or expand on mobile or desktop.
 * Cleans up immediately on unmount or Barba beforeLeave.
 */
export function CipherText({
  text,
  className = "",
  durationMs = 340,
}: {
  text: string;
  className?: string;
  durationMs?: number;
}) {
  const [display, setDisplay] = useState(text);
  const [scrambling, setScrambling] = useState(false);
  const rafRef = useRef<number>(0);

  const originalTokens = useMemo(() => text.split(/(\s+)/), [text]);
  const displayTokens = useMemo(() => display.split(/(\s+)/), [display]);

  const stop = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setScrambling(false);
    setDisplay(text);
  }, [text]);

  useEffect(() => {
    setScrambling(false);
    setDisplay(text);
  }, [text]);

  useEffect(() => {
    const onBeforeLeave = () => stop();
    window.addEventListener("barba:beforeLeave", onBeforeLeave);
    return () => {
      window.removeEventListener("barba:beforeLeave", onBeforeLeave);
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [stop]);

  const trigger = () => {
    if (
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
    }

    const start = performance.now();
    let tickSeed = 1;
    setScrambling(true);

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      tickSeed += 1;
      setDisplay(buildCipherFrame(text, progress, tickSeed));
      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = 0;
        setScrambling(false);
        setDisplay(text);
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
  };

  return (
    <span
      onPointerEnter={trigger}
      onFocus={trigger}
      aria-label={text}
      className={`inline-block max-w-full ${className}`}
    >
      {originalTokens.map((token, idx) => {
        if (/^\s+$/.test(token)) {
          return token;
        }
        return (
          <span key={idx} className="relative inline-block align-baseline">
            <span aria-hidden="true" className={scrambling ? "invisible select-none" : undefined}>
              {token}
            </span>
            {scrambling && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 whitespace-nowrap"
              >
                {displayTokens[idx] ?? token}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
