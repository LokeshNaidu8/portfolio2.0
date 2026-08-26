"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

/**
 * Replaces the system arrow with a soft circle that trails the pointer and
 * blows up over anything clickable. `mix-blend-mode: difference` does the
 * colour inversion for free — whatever sits under the circle gets its colour
 * flipped, so it stays legible on the accent bar, the dark curtain, presets,
 * all of it, with no per-surface colour logic needed.
 *
 * Skipped entirely on touch/coarse pointers and when the user asked for
 * reduced motion — there is no cursor to replace there, and rendering the
 * dot anyway would just leave a stray white circle stuck in the corner.
 */
export function CustomCursor() {
  const dot = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (canHover && !reduced) setEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabled || !dot.current) return;

    const el = dot.current;
    document.documentElement.classList.add("custom-cursor");

    gsap.set(el, { xPercent: -50, yPercent: -50 });
    const setX = gsap.quickTo(el, "x", { duration: 0.35, ease: "power3" });
    const setY = gsap.quickTo(el, "y", { duration: 0.35, ease: "power3" });

    const onMove = (e: PointerEvent) => {
      setX(e.clientX);
      setY(e.clientY);
    };

    let hovered = false;
    const setHover = (next: boolean) => {
      if (next === hovered) return;
      hovered = next;
      gsap.to(el, { scale: next ? 3 : 1, duration: 0.4, ease: "power3.out" });
    };
    const onOver = (e: PointerEvent) => {
      setHover(!!(e.target as Element).closest("a, button, [role='tab'], [role='button']"));
    };
    const onDown = () => gsap.to(el, { scale: hovered ? 2.5 : 0.75, duration: 0.15, ease: "power2.out" });
    const onUp = () => setHover(hovered);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerover", onOver);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);

    return () => {
      document.documentElement.classList.remove("custom-cursor");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerover", onOver);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div
      ref={dot}
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-[100] h-4 w-4 rounded-full bg-white mix-blend-difference"
    />
  );
}
