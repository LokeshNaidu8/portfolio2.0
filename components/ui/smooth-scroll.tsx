"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { readBrowserPerformanceTier, shouldEnableSmoothWheel } from "@/lib/perf-profile";
import { registerScrollController } from "@/lib/scroll-bus";
import { stripLenisHtmlSignatures } from "@/lib/stack-shield";
import { detectSoftwareGl } from "@/lib/webgl";

/**
 * Adaptive smooth-scroll controller using standard requestAnimationFrame loop.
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
      duration: 1.05,
      smoothWheel: true,
      syncTouch: false,
      prevent: (node) =>
        Boolean(node?.closest?.("[data-scroll-prevent], [data-lenis-prevent]")),
    });
    registerScrollController(lenis);
    lenis.on("scroll", ScrollTrigger.update);

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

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

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      registerScrollController(null);
      lenis.destroy();
      html.classList.remove("smooth-scroll-active");
      stripLenisHtmlSignatures(html);
    };
  }, []);

  return null;
}
