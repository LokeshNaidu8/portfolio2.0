"use client";

import { Component, useEffect, type ErrorInfo, type ReactNode } from "react";
import { isClientDevOrPreviewEnvironment } from "@/lib/envGuard";
import {
  scrubDocumentFingerprints,
  scrubDomLibrarySignatures,
  scrubGlobalFingerprints,
  stripLenisHtmlSignatures,
  stripLucideSignatures,
} from "@/lib/stack-shield";

class StackGuardErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[StackStealthGuard] Guard error recovered:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

function StackStealthGuardInner() {
  useEffect(() => {
    try {
      if (isClientDevOrPreviewEnvironment()) {
        return;
      }

      const sweepAll = () => {
        try {
          scrubGlobalFingerprints(window as unknown as Record<string, unknown>);
        } catch (err) {
          console.error("[StackStealthGuard] Global scrub error:", err);
        }

        try {
          scrubDocumentFingerprints(document);
        } catch (err) {
          console.error("[StackStealthGuard] Document scrub error:", err);
        }

        try {
          scrubDomLibrarySignatures(document);
        } catch (err) {
          console.error("[StackStealthGuard] DOM signature scrub error:", err);
        }
      };

      sweepAll();

      let headObserver: MutationObserver | null = null;
      let htmlObserver: MutationObserver | null = null;
      let bodyObserver: MutationObserver | null = null;
      let rafId = 0;

      try {
        headObserver = new MutationObserver(() => {
          try {
            scrubDocumentFingerprints(document);
          } catch (err) {
            console.error("[StackStealthGuard] Head observer error:", err);
          }
        });
        if (document.head) {
          headObserver.observe(document.head, { childList: true });
        }
      } catch (err) {
        console.error("[StackStealthGuard] Head observer setup error:", err);
      }

      try {
        htmlObserver = new MutationObserver(() => {
          try {
            stripLenisHtmlSignatures(document.documentElement);
          } catch (err) {
            console.error("[StackStealthGuard] HTML observer error:", err);
          }
        });
        if (document.documentElement) {
          htmlObserver.observe(document.documentElement, { attributes: true });
        }
      } catch (err) {
        console.error("[StackStealthGuard] HTML observer setup error:", err);
      }

      const scheduleDomScrub = () => {
        try {
          if (rafId) return;
          rafId = window.requestAnimationFrame(() => {
            rafId = 0;
            try {
              stripLucideSignatures(document);
              document.querySelectorAll("[data-projection-id]").forEach((el) => {
                el.removeAttribute("data-projection-id");
              });
            } catch (err) {
              console.error("[StackStealthGuard] Scheduled DOM scrub error:", err);
            }
          });
        } catch (err) {
          console.error("[StackStealthGuard] RAF schedule error:", err);
        }
      };

      try {
        bodyObserver = new MutationObserver(scheduleDomScrub);
        if (document.body) {
          bodyObserver.observe(document.body, { childList: true, subtree: true });
        }
      } catch (err) {
        console.error("[StackStealthGuard] Body observer setup error:", err);
      }

      const delayedSweepTimer = window.setTimeout(sweepAll, 900);

      return () => {
        try {
          headObserver?.disconnect();
          htmlObserver?.disconnect();
          bodyObserver?.disconnect();
          if (rafId) window.cancelAnimationFrame(rafId);
          window.clearTimeout(delayedSweepTimer);
        } catch (err) {
          console.error("[StackStealthGuard] Cleanup error:", err);
        }
      };
    } catch (err) {
      console.error("[StackStealthGuard] Effect initialization error:", err);
    }
  }, []);

  return null;
}

/**
 * Production-only runtime stealth guard wrapped in an ErrorBoundary + isolated try/catch blocks
 * so no runtime or non-configurable global error can ever disrupt page rendering.
 */
export function StackStealthGuard() {
  return (
    <StackGuardErrorBoundary>
      <StackStealthGuardInner />
    </StackGuardErrorBoundary>
  );
}
