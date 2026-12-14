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

    return () => {
      enabledRef.current = false;
      quickXRef.current = null;
      quickYRef.current = null;
      gsap.killTweensOf(el);
      gsap.set(el, { clearProps: "x,y" });
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!enabledRef.current || !ref.current || !quickXRef.current || !quickYRef.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * (strength * 1.15);
    quickXRef.current(Math.max(-14, Math.min(14, dx)));
    quickYRef.current(Math.max(-12, Math.min(12, dy)));
  };

  const handlePointerLeave = () => {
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
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`inline-block will-change-transform ${className}`}
    >
      {children}
    </span>
  );
}
