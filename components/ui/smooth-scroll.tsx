"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { readBrowserPerformanceTier, shouldEnableSmoothWheel } from "@/lib/perf-profile";
import { registerScrollController } from "@/lib/scroll-bus";
import { detectSoftwareGl } from "@/lib/webgl";

/**
 * Adaptive smooth-scroll controller.
 * - Low-end devices, touch/mobile devices, and reduced-motion users get 100% native
 *   compositor-threaded browser scrolling with zero JS wheel overhead.
 * - Mid/high-end desktop users get a lightweight wheel glide managed via a private
 *   module-scoped scroll bus (never exposed on `window`).
 */
export function SmoothScroll() {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
    const tier = readBrowserPerformanceTier(detectSoftwareGl());

    if (!shouldEnableSmoothWheel({ prefersReducedMotion, isCoarsePointer, tier })) {
      return;
    }

    const lenis = new Lenis({
      duration: 0.78,
      smoothWheel: true,
      syncTouch: false,
    });
    registerScrollController(lenis);

    let rafId = 0;
    let alive = true;

    const tick = (time: number) => {
      if (!alive || document.hidden) {
        rafId = 0;
        return;
      }
      lenis.raf(time);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!alive || document.hidden || rafId) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    startLoop();

    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
      registerScrollController(null);
      lenis.destroy();
    };
  }, []);

  return null;
}
