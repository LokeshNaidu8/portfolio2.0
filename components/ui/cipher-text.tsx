"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { buildCipherFrame } from "@/lib/text-cipher";

/**
 * Algorithmic Split-Character / Cipher Hover effect.
 * On pointer enter or keyboard focus, ripples a crisp technical character
 * scramble across the text and settles cleanly back to the exact original copy.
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
  const rafRef = useRef<number>(0);

  const stop = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    setDisplay(text);
  }, [text]);

  useEffect(() => {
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

    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      tickSeed += 1;
      setDisplay(buildCipherFrame(text, progress, tickSeed));
      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        rafRef.current = 0;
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
      className={`inline-block ${className}`}
    >
      <span aria-hidden="true">{display}</span>
    </span>
  );
}
