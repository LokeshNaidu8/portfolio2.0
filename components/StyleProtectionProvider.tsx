"use client";

import {
  Component,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Coffee } from "lucide-react";
import {
  detectAutomatedClient,
  INSPECTION_TOAST_MESSAGE,
  PRODUCTION_SELECTION_CSS,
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

class ClientGuardErrorBoundary extends Component<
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
    console.error("[StyleProtectionProvider] Client guard error recovered:", error, info);
  }

  render() {
    return this.props.children;
  }
}

function StyleProtectionProviderInner({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StyleProtectionContextValue>({
    isAutomated: false,
    ready: false,
  });
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      // Bypass all protection locks in dev or Google AI Studio preview
      if (isClientDevOrPreviewEnvironment()) {
        setState({ isAutomated: false, ready: true });
        return;
      }

      const automated = detectAutomatedClient({
        webdriver: typeof navigator !== "undefined" ? navigator.webdriver === true : false,
      });

      setState({ isAutomated: automated, ready: true });

      if (automated) {
        return;
      }

      // Apply lightweight selective user-select protection via standard <style> tag (no adoptedStyleSheets)
      let selectionStyleEl: HTMLStyleElement | null = null;
      try {
        selectionStyleEl = document.createElement("style");
        selectionStyleEl.setAttribute("data-selection-guard", "true");
        selectionStyleEl.textContent = PRODUCTION_SELECTION_CSS;
        document.head?.appendChild(selectionStyleEl);
      } catch (err) {
        console.error("[StyleProtectionProvider] Selection style attach failed:", err);
      }

      const triggerToast = () => {
        try {
          setToastVisible(true);
          if (toastTimerRef.current !== null) {
            window.clearTimeout(toastTimerRef.current);
          }
          toastTimerRef.current = window.setTimeout(() => {
            setToastVisible(false);
            toastTimerRef.current = null;
          }, 3200);
        } catch (err) {
          console.error("[StyleProtectionProvider] Toast timer error:", err);
        }
      };

      const onKeyDown = (event: KeyboardEvent) => {
        try {
          if (!shouldBlockInspectionShortcut(event)) return;
          event.preventDefault();
          event.stopPropagation();
          triggerToast();
        } catch (err) {
          console.error("[StyleProtectionProvider] Keydown handler error:", err);
        }
      };

      window.addEventListener("keydown", onKeyDown, { capture: true });

      return () => {
        try {
          window.removeEventListener("keydown", onKeyDown, { capture: true });
        } catch (err) {
          console.error("[StyleProtectionProvider] Keydown cleanup error:", err);
        }
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
          toastTimerRef.current = null;
        }
        try {
          selectionStyleEl?.remove();
        } catch (err) {
          console.error("[StyleProtectionProvider] Style cleanup error:", err);
        }
      };
    } catch (err) {
      console.error("[StyleProtectionProvider] Effect error:", err);
      setState({ isAutomated: false, ready: true });
    }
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

export function StyleProtectionProvider({ children }: { children: ReactNode }) {
  return (
    <ClientGuardErrorBoundary>
      <StyleProtectionProviderInner>{children}</StyleProtectionProviderInner>
    </ClientGuardErrorBoundary>
  );
}
