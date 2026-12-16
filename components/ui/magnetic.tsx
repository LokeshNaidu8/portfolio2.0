"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

/**
 * Magnetic Kinetic Pull using gsap.quickTo() for zero-allocation 60fps
 * cursor-following displacement on primary CTAs and interactive items.
 * Automatically disabled on touch devices and prefers-reduced-motion.
 */
export function Magnetic({
  children,
  strength = 0.28,
  className = "",
}: {
  children: React.ReactNode;
  strength?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const quickXRef = useRef<gsap.QuickToFunc | null>(null);
  const quickYRef = useRef<gsap.QuickToFunc | null>(null);
  const enabledRef = useRef(false);
  const rectRef = useRef<{ cx: number; cy: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (reduced || coarse) {
      enabledRef.current = false;
      return;
    }

    enabledRef.current = true;
    quickXRef.current = gsap.quickTo(el, "x", { duration: 0.42, ease: "power3.out" });
    quickYRef.current = gsap.quickTo(el, "y", { duration: 0.42, ease: "power3.out" });

    const invalidateRect = () => {
      rectRef.current = null;
    };
    window.addEventListener("scroll", invalidateRect, { passive: true });
    window.addEventListener("resize", invalidateRect, { passive: true });

    return () => {
      enabledRef.current = false;
      quickXRef.current = null;
      quickYRef.current = null;
      rectRef.current = null;
      window.removeEventListener("scroll", invalidateRect);
      window.removeEventListener("resize", invalidateRect);
      gsap.killTweensOf(el);
      gsap.set(el, { clearProps: "x,y" });
    };
  }, []);

  const cacheCenter = () => {
    if (!ref.current) return null;
    const rect = ref.current.getBoundingClientRect();
    const center = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
    rectRef.current = center;
    return center;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!enabledRef.current || !ref.current || !quickXRef.current || !quickYRef.current) return;
    const center = rectRef.current ?? cacheCenter();
    if (!center) return;
    const dx = (e.clientX - center.cx) * strength;
    const dy = (e.clientY - center.cy) * (strength * 1.15);
    quickXRef.current(Math.max(-14, Math.min(14, dx)));
    quickYRef.current(Math.max(-12, Math.min(12, dy)));
  };

  const handlePointerLeave = () => {
    rectRef.current = null;
    if (!enabledRef.current || !ref.current) return;
    gsap.to(ref.current, {
      x: 0,
      y: 0,
      duration: 0.65,
      ease: "elastic.out(1, 0.45)",
      overwrite: "auto",
    });
  };

  return (
    <span
      ref={ref}
      onPointerEnter={cacheCenter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`inline-block will-change-transform ${className}`}
    >
      {children}
    </span>
  );
}
