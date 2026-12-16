"use client";

import { useEffect } from "react";
import { isClientDevOrPreviewEnvironment } from "@/lib/envGuard";
import {
  scrubDocumentFingerprints,
  scrubDomLibrarySignatures,
  scrubGlobalFingerprints,
  stripLenisHtmlSignatures,
  stripLucideSignatures,
} from "@/lib/stack-shield";

/**
 * Production-only runtime stealth guard that scrubs third-party tech-stack globals
 * (`window.__THREE__`, `window.gsap`, `window.ScrollTrigger`, `window.Lenis`,
 * `window.gsapVersions`), masks `window.next.version`, and strips passive DOM signatures
 * (`lucide*` SVG classes, `lenis*` HTML classes/attrs, `data-projection-id`, framework
 * precedence hints) without interfering with Next.js hydration, GSAP tweens, Lenis scroll,
 * Three.js canvases, or `<meta property="og:*">` social preview tags.
 */
export function StackStealthGuard() {
  useEffect(() => {
    if (isClientDevOrPreviewEnvironment()) {
      return;
    }

    const sweepAll = () => {
      scrubGlobalFingerprints(window as unknown as Record<string, unknown>);
      scrubDocumentFingerprints(document);
      scrubDomLibrarySignatures(document);
    };

    sweepAll();

    // Watch <head> for dynamically inserted precedence/meta tags
    const headObserver = new MutationObserver(() => {
      scrubDocumentFingerprints(document);
    });
    headObserver.observe(document.head, { childList: true });

    // Watch <html> attributes so Lenis class mutations never linger
    const htmlObserver = new MutationObserver(() => {
      stripLenisHtmlSignatures(document.documentElement);
    });
    htmlObserver.observe(document.documentElement, { attributes: true });

    // Coalesce subtree SVG / attribute scrubs onto animation frames so typing & scrolling stay smooth
    let rafId = 0;
    const scheduleDomScrub = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        stripLucideSignatures(document);
        document.querySelectorAll("[data-projection-id]").forEach((el) => {
          el.removeAttribute("data-projection-id");
        });
      });
    };

    const bodyObserver = new MutationObserver(scheduleDomScrub);
    if (document.body) {
      bodyObserver.observe(document.body, { childList: true, subtree: true });
    }

    // Re-sweep after lazy 3D workstation / Chai Tapri chunks finish initializing
    const delayedSweepTimer = window.setTimeout(sweepAll, 900);

    return () => {
      headObserver.disconnect();
      htmlObserver.disconnect();
      bodyObserver.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      window.clearTimeout(delayedSweepTimer);
    };
  }, []);

  return null;
}
