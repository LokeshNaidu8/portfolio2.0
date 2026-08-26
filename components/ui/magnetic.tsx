"use client";

import { useRef } from "react";
import gsap from "gsap";

/**
 * Cursor-follow micro-interaction. Used only on the two primary CTAs — any more
 * and the page starts to feel like a demo reel.
 */
export function Magnetic({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);

  const move = (e: React.MouseEvent<HTMLSpanElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    gsap.to(el, {
      x: (e.clientX - (rect.left + rect.width / 2)) * 0.28,
      y: (e.clientY - (rect.top + rect.height / 2)) * 0.34,
      duration: 0.5,
      ease: "power3.out",
    });
  };

  const reset = () => {
    gsap.to(ref.current, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1, 0.4)" });
  };

  return (
    <span
      ref={ref}
      onMouseMove={move}
      onMouseLeave={reset}
      className="inline-block will-change-transform"
    >
      {children}
    </span>
  );
}
