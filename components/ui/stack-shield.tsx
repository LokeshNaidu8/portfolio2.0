"use client";

import { useEffect } from "react";
import { scrubDocumentFingerprints, scrubGlobalFingerprints } from "@/lib/stack-shield";

/**
 * Client-side fingerprint shield that scrubs passive framework meta tags and
 * read-only library telemetry globals on mount and after lazy route/WebGL loads.
 */
export function StackShield() {
  useEffect(() => {
    const sweep = () => {
      scrubGlobalFingerprints(window as unknown as Record<string, unknown>);
      scrubDocumentFingerprints(document);
    };

    sweep();

    // Catch dynamically appended meta tags (e.g., during route transitions)
    const observer = new MutationObserver(() => {
      scrubDocumentFingerprints(document);
    });
    observer.observe(document.head, { childList: true });

    // Re-sweep after initial lazy chunks (3D workstation / Chai Tapri) finish evaluating
    const timer = window.setTimeout(sweep, 900);

    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, []);

  return null;
}
