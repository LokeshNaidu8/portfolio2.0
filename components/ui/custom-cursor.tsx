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
 * `any-pointer: fine` gates whether we bother mounting listeners at all —
 * false on a phone/tablet with no mouse or trackpad ever attached. But a
 * capability check alone isn't enough on hybrid devices (touchscreen
 * laptops, iPad + trackpad): those report a fine pointer even while the
 * user is actually poking the screen. So visibility itself tracks the
 * *live* input — every pointer event carries a pointerType, and the circle
 * only shows while the most recent one was "mouse", hiding the instant a
 * touch/pen event comes through and reappearing the moment the mouse moves
 * again.
 */
export function CustomCursor() {
  const dot = useRef<HTMLDivElement>(null);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    const canHaveMouse = window.matchMedia("(any-pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (canHaveMouse && !reduced) setSupported(true);
  }, []);

  useEffect(() => {
    if (!supported || !dot.current) return;

    const el = dot.current;
    gsap.set(el, { xPercent: -50, yPercent: -50 });
    const setX = gsap.quickTo(el, "x", { duration: 0.35, ease: "power3" });
    const setY = gsap.quickTo(el, "y", { duration: 0.35, ease: "power3" });

    let mouseActive = false;
    const show = () => {
      if (mouseActive) return;
      mouseActive = true;
      document.documentElement.classList.add("custom-cursor");
      gsap.to(el, { opacity: 1, duration: 0.2 });
    };
    const hide = () => {
      if (!mouseActive) return;
      mouseActive = false;
      document.documentElement.classList.remove("custom-cursor");
      gsap.to(el, { opacity: 0, duration: 0.15 });
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      show();
      setX(e.clientX);
      setY(e.clientY);
    };
    // Any non-mouse pointer activity (a tap, a pen stroke) means a finger or
    // stylus just took over — drop the circle until the mouse moves again.
    const onNonMouse = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") hide();
    };

    let hovered = false;
    const setHover = (next: boolean) => {
      if (next === hovered) return;
      hovered = next;
      gsap.to(el, { scale: next ? 3 : 1, duration: 0.4, ease: "power3.out" });
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      setHover(!!(e.target as Element).closest("a, button, [role='tab'], [role='button']"));
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      gsap.to(el, { scale: hovered ? 2.5 : 0.75, duration: 0.15, ease: "power2.out" });
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      setHover(hovered);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onNonMouse, true);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerover", onOver);
    window.addEventListener("pointerup", onUp);
    // pointerleave on the document, not window — it's the reliable signal
    // for "the mouse left the viewport" (e.g. up into the browser chrome).
    document.addEventListener("pointerleave", hide);

    return () => {
      document.documentElement.classList.remove("custom-cursor");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onNonMouse, true);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerover", onOver);
      window.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerleave", hide);
    };
  }, [supported]);

  if (!supported) return null;

  return (
    <div
      ref={dot}
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-[100] h-4 w-4 rounded-full bg-white opacity-0 mix-blend-difference"
    />
  );
}
