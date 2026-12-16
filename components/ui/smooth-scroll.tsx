"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { readBrowserPerformanceTier, shouldEnableSmoothWheel } from "@/lib/perf-profile";
import { registerScrollController } from "@/lib/scroll-bus";
import { stripLenisHtmlSignatures } from "@/lib/stack-shield";
import { detectSoftwareGl } from "@/lib/webgl";

/**
 * Adaptive smooth-scroll controller.
 * - Uses generic `.smooth-scroll-active` styling in `globals.css` (zero `lenis.css` import).
 * - Immediately removes `lenis`, `lenis-smooth`, `lenis-stopped`, `lenis-scrolling`, and `data-lenis-*`
 *   attributes from `<html>` via a lightweight MutationObserver so DOM fingerprints never leak.
 */
export function SmoothScroll() {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;
    const tier = readBrowserPerformanceTier(detectSoftwareGl());

    if (!shouldEnableSmoothWheel({ prefersReducedMotion, isCoarsePointer, tier })) {
      return;
    }

    const html = document.documentElement;
    html.classList.add("smooth-scroll-active");

    const lenis = new Lenis({
      duration: 0.78,
      smoothWheel: true,
      syncTouch: false,
      prevent: (node) =>
        Boolean(node?.closest?.("[data-scroll-prevent], [data-lenis-prevent]")),
    });
    registerScrollController(lenis);

    // Clear any global Lenis constructor exposure and strip DOM signature classes
    try {
      delete (globalThis as Record<string, unknown>).Lenis;
    } catch {
      /* ignore non-configurable */
    }
    stripLenisHtmlSignatures(html);

    const observer = new MutationObserver(() => {
      stripLenisHtmlSignatures(html);
    });
    observer.observe(html, { attributes: true });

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
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (rafId) window.cancelAnimationFrame(rafId);
      registerScrollController(null);
      lenis.destroy();
      html.classList.remove("smooth-scroll-active");
      stripLenisHtmlSignatures(html);
    };
  }, []);

  return null;
}
