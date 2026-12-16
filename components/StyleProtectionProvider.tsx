"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Coffee } from "lucide-react";
import {
  DESIGN_SYSTEM_BASE_CSS,
  detectAutomatedClient,
  INSPECTION_TOAST_MESSAGE,
  PROTECTED_RUNTIME_CSS,
  shouldBlockInspectionShortcut,
} from "@/lib/client-protection";
import { isClientDevOrPreviewEnvironment } from "@/lib/envGuard";

interface StyleProtectionContextValue {
  isAutomated: boolean;
  ready: boolean;
}

const StyleProtectionContext = createContext<StyleProtectionContextValue>({
  isAutomated: false,
  ready: false,
});

export function useStyleProtection(): StyleProtectionContextValue {
  return useContext(StyleProtectionContext);
}

export function useIsAutomatedClient(): boolean {
  return useContext(StyleProtectionContext).isAutomated;
}

export function StyleProtectionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StyleProtectionContextValue>({
    isAutomated: false,
    ready: false,
  });
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    // Bypass all style locks, shortcut blocking, and headless gating in dev or AI Studio preview
    if (isClientDevOrPreviewEnvironment()) {
      setState({ isAutomated: false, ready: true });

      const styleEl = document.createElement("style");
      styleEl.setAttribute("data-design-system", "dev");
      styleEl.textContent = DESIGN_SYSTEM_BASE_CSS;
      document.head.appendChild(styleEl);

      return () => {
        styleEl.remove();
      };
    }

    const automated = detectAutomatedClient({
      webdriver: typeof navigator !== "undefined" ? navigator.webdriver : false,
      outerWidth: typeof window !== "undefined" ? window.outerWidth : undefined,
      outerHeight: typeof window !== "undefined" ? window.outerHeight : undefined,
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "",
    });

    setState({ isAutomated: automated, ready: true });

    if (automated) {
      // Disable static document stylesheets in memory for headless/automated browsers in production
      const disabledSheets: StyleSheet[] = [];
      try {
        for (const sheet of Array.from(document.styleSheets)) {
          if (!sheet.disabled) {
            sheet.disabled = true;
            disabledSheets.push(sheet);
          }
        }
        if ("adoptedStyleSheets" in document) {
          document.adoptedStyleSheets = [];
        }
      } catch {
        // Ignore cross-origin stylesheet security errors
      }
      return () => {
        for (const sheet of disabledSheets) {
          try {
            sheet.disabled = false;
          } catch {
            // Ignore cleanup errors
          }
        }
      };
    }

    // Production human browser: inject protected CSS in memory via adoptedStyleSheets
    let injectedSheet: CSSStyleSheet | null = null;
    try {
      if (typeof CSSStyleSheet !== "undefined" && "adoptedStyleSheets" in document) {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(PROTECTED_RUNTIME_CSS);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        injectedSheet = sheet;
      }
    } catch {
      const styleEl = document.createElement("style");
      styleEl.setAttribute("data-runtime-styles", "true");
      styleEl.textContent = PROTECTED_RUNTIME_CSS;
      document.head.appendChild(styleEl);
    }

    const triggerToast = () => {
      setToastVisible(true);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastVisible(false);
        toastTimerRef.current = null;
      }, 3200);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!shouldBlockInspectionShortcut(event)) return;
      event.preventDefault();
      event.stopPropagation();
      triggerToast();
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });

    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (injectedSheet && "adoptedStyleSheets" in document) {
        try {
          document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
            (s) => s !== injectedSheet,
          );
        } catch {
          // Ignore teardown errors
        }
      }
    };
  }, []);

  return (
    <StyleProtectionContext.Provider value={state}>
      {children}

      <AnimatePresence>
        {toastVisible && !state.isAutomated && (
          <motion.div
            role="status"
            aria-live="polite"
            data-testid="protection-toast"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none fixed bottom-6 left-1/2 z-[10000] flex max-w-[92vw] -translate-x-1/2 items-center gap-2.5 rounded-full border border-accent/40 bg-surface/92 px-4 py-2.5 text-xs font-semibold text-ink shadow-2xl backdrop-blur-xl"
          >
            <Coffee className="h-4 w-4 shrink-0 text-accent-text" />
            <span className="truncate">{INSPECTION_TOAST_MESSAGE}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </StyleProtectionContext.Provider>
  );
}
