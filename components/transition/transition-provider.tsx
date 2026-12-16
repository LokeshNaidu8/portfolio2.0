"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { NAV } from "@/lib/site";
import { scrollToTopImmediate } from "@/lib/scroll-bus";
import {
  INITIAL_TRANSITION_STATE,
  PAGE_TRANSITION_END_EVENT,
  PAGE_TRANSITION_START_EVENT,
  beginPopstateTransition,
  beginTransition,
  completeCover,
  completeReveal,
  handlePathnameCommitted,
  isPhaseTransitioning,
  normalizeRoutePath,
  type TransitionState,
} from "@/lib/transition-state";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * Barba.js-architecture page transition engine for Next.js App Router.
 *
 * Strictly synchronized sequence with zero memory leaks:
 * 1. Transition Start: exposes `isTransitioning = true` and synchronously dispatches
 *    `page-transition:start` so overlays/pill idle timers halt immediately.
 * 2. beforeLeave / afterLeave: sweeps a 6-column staggered curtain (z-[9995]) strictly
 *    above navbar & roaming portal, clears leaving GSAP/ScrollTrigger instances, pushes route,
 *    and HOLDS closed until Next.js commits the new pathname AND paints 2 frames.
 * 3. afterEnter: resets scroll to top, calls `ScrollTrigger.refresh()`, dispatches
 *    `barba:afterEnter`, lifts the curtain panels, and only AFTER exit completes sets
 *    `isTransitioning = false` + dispatches `page-transition:end`.
 */

type Ctx = { navigate: (href: string) => void; busy: boolean; isTransitioning: boolean };

const TransitionCtx = createContext<Ctx>({
  navigate: () => {},
  busy: false,
  isTransitioning: false,
});
export const useTransitionRouter = () => useContext(TransitionCtx);

const PANEL_COUNT = 6;
const EMERGENCY_FAILSAFE_MS = 12000;
const POPSTATE_FAILSAFE_MS = 3500;

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const labelFor = (href: string) => {
  const clean = href.split(/[?#]/)[0] || "/";
  const match = NAV.find((n) => n.href === clean);
  if (match) return match.label;
  if (clean === "/contact") return "Connect Me";
  return clean.replace("/", "") || "Home";
};

const fontSizeFor = (text: string) => {
  const chars = Math.max(text.length, 1);
  const preferred = Math.min(82 / (chars * 0.58), 22);
  return `clamp(2.5rem, ${preferred.toFixed(1)}vw, 14rem)`;
};

function panelBackground(index: number): string {
  const pct = Math.round((index / (PANEL_COUNT - 1)) * 100);
  if (index < 2) {
    return `linear-gradient(180deg, hsl(var(--ui-accent)) 0%, color-mix(in srgb, hsl(var(--ui-accent)) ${100 - pct * 0.4}%, hsl(var(--ui-accent-2))) 100%)`;
  }
  if (index < 4) {
    return `linear-gradient(180deg, color-mix(in srgb, hsl(var(--ui-accent)) 55%, hsl(var(--ui-accent-2))) 0%, hsl(var(--ui-accent-2)) 100%)`;
  }
  return `linear-gradient(180deg, hsl(var(--ui-accent-2)) 0%, color-mix(in srgb, hsl(var(--ui-accent-2)) 45%, hsl(var(--ui-accent-3))) 100%)`;
}

function dispatchTransitionEvent(
  eventName: typeof PAGE_TRANSITION_START_EVENT | typeof PAGE_TRANSITION_END_EVENT,
  detail: Record<string, unknown>,
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(eventName, { detail }));
}

export function TransitionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const curtain = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const stateRef = useRef<TransitionState>(INITIAL_TRANSITION_STATE);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  const failsafeTimer = useRef<number | null>(null);
  const popstateFailsafeTimer = useRef<number | null>(null);
  const rafPairRef = useRef<[number, number]>([0, 0]);

  const [labelText, setLabelText] = useState("");
  const [phase, setPhase] = useState<TransitionState["phase"]>("idle");
  const isTransitioning = isPhaseTransitioning(phase);
  const busy = isTransitioning;

  const panels = () =>
    gsap.utils.toArray<HTMLElement>("[data-panel]", curtain.current ?? undefined);

  const clearTimers = useCallback(() => {
    if (failsafeTimer.current) {
      window.clearTimeout(failsafeTimer.current);
      failsafeTimer.current = null;
    }
    if (popstateFailsafeTimer.current) {
      window.clearTimeout(popstateFailsafeTimer.current);
      popstateFailsafeTimer.current = null;
    }
    if (rafPairRef.current[0]) {
      window.cancelAnimationFrame(rafPairRef.current[0]);
      rafPairRef.current[0] = 0;
    }
    if (rafPairRef.current[1]) {
      window.cancelAnimationFrame(rafPairRef.current[1]);
      rafPairRef.current[1] = 0;
    }
  }, []);

  /** Barba beforeLeave / afterLeave lifecycle cleanup to guarantee zero ScrollTrigger leaks */
  const cleanupLeavingPage = useCallback(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new Event("barba:beforeLeave"));
    ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
    const leavingContainer = document.querySelector('[data-view-stage="container"]');
    if (leavingContainer) {
      gsap.killTweensOf(leavingContainer.querySelectorAll("*"));
    }
  }, []);

  const finishPopstateTransition = useCallback(() => {
    clearTimers();
    rafPairRef.current[0] = window.requestAnimationFrame(() => {
      rafPairRef.current[1] = window.requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        stateRef.current = completeReveal();
        setPhase("idle");
        dispatchTransitionEvent(PAGE_TRANSITION_END_EVENT, {
          path: normalizeRoutePath(pathnameRef.current),
          trigger: "popstate",
        });
      });
    });
  }, [clearTimers]);

  useEffect(() => {
    gsap.set(panels(), { scaleY: 0, transformOrigin: "bottom" });
    gsap.set(curtain.current, { pointerEvents: "none" });

    const prefetchTimer = window.setTimeout(() => {
      NAV.forEach((item) => {
        router.prefetch(item.href);
      });
    }, 600);

    // Capture browser back/forward navigation BEFORE Next.js updates the pathname
    const onPopState = () => {
      const next = beginPopstateTransition(
        stateRef.current,
        pathnameRef.current,
        window.location.pathname,
      );
      if (!next) return;

      clearTimers();
      stateRef.current = next;
      setPhase(next.phase);
      dispatchTransitionEvent(PAGE_TRANSITION_START_EVENT, {
        from: next.originPath,
        to: next.targetPath,
        trigger: "popstate",
      });

      popstateFailsafeTimer.current = window.setTimeout(() => {
        if (stateRef.current.phase === "popstate") {
          finishPopstateTransition();
        }
      }, POPSTATE_FAILSAFE_MS);
    };

    window.addEventListener("popstate", onPopState, { capture: true });

    return () => {
      window.clearTimeout(prefetchTimer);
      window.removeEventListener("popstate", onPopState, { capture: true });
      clearTimers();
    };
  }, [clearTimers, finishPopstateTransition, router]);

  const cover = useCallback(
    () =>
      new Promise<void>((resolve) => {
        const d = reduced() ? 0.001 : 0.42;
        const p = panels();
        gsap.killTweensOf(p);
        if (label.current) gsap.killTweensOf(label.current);

        gsap.set(curtain.current, { pointerEvents: "auto" });
        gsap.set(p, { transformOrigin: "bottom", scaleY: 0 });
        gsap
          .timeline({ onComplete: () => resolve() })
          .to(p, {
            scaleY: 1,
            duration: d,
            ease: "power4.inOut",
            stagger: reduced() ? 0 : 0.032,
          })
          .fromTo(
            label.current,
            { yPercent: 40, opacity: 0 },
            { yPercent: 0, opacity: 1, duration: d * 0.54, ease: "power3.out" },
            `-=${d * 0.42}`,
          );
      }),
    [],
  );

  const reveal = useCallback(() => {
    clearTimers();
    setPhase("revealing");

    scrollToTopImmediate();
    window.scrollTo(0, 0);

    // Wait 2 animation frames so React paints the destination page, then refresh ScrollTrigger
    rafPairRef.current[0] = window.requestAnimationFrame(() => {
      rafPairRef.current[1] = window.requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        window.dispatchEvent(new Event("barba:afterEnter"));

        const d = reduced() ? 0.001 : 0.48;
        const p = panels();
        gsap.killTweensOf(p);
        if (label.current) gsap.killTweensOf(label.current);

        gsap
          .timeline({
            onComplete: () => {
              gsap.set(curtain.current, { pointerEvents: "none" });
              stateRef.current = completeReveal();
              setPhase("idle");
              ScrollTrigger.refresh();
              dispatchTransitionEvent(PAGE_TRANSITION_END_EVENT, {
                path: normalizeRoutePath(pathnameRef.current),
                trigger: "navigate",
              });
            },
          })
          .to(label.current, { opacity: 0, yPercent: -24, duration: 0.16, ease: "power2.in" }, 0)
          .set(p, { transformOrigin: "top" })
          .to(p, {
            scaleY: 0,
            duration: d,
            ease: "power4.inOut",
            stagger: reduced() ? 0 : { each: 0.032, from: "end" },
          });
      });
    });
  }, [clearTimers]);

  useEffect(() => {
    const result = handlePathnameCommitted(stateRef.current, pathname);
    stateRef.current = result.state;
    if (result.action === "reveal") {
      reveal();
    } else if (result.action === "finish-popstate") {
      finishPopstateTransition();
    } else {
      // Direct non-curtain route refresh: refresh ScrollTrigger cleanly
      const id = window.requestAnimationFrame(() => ScrollTrigger.refresh());
      return () => window.cancelAnimationFrame(id);
    }
  }, [finishPopstateTransition, pathname, reveal]);

  const navigate = useCallback(
    (href: string) => {
      const next = beginTransition(stateRef.current, pathnameRef.current, href);
      if (!next) return;

      clearTimers();
      stateRef.current = next;
      setPhase(next.phase);
      setLabelText(labelFor(href));
      dispatchTransitionEvent(PAGE_TRANSITION_START_EVENT, {
        from: next.originPath,
        to: next.targetPath,
        trigger: "navigate",
      });

      router.prefetch(href);

      void cover().then(() => {
        // Barba afterLeave hook: clean up leaving ScrollTriggers & tweens while covered
        cleanupLeavingPage();
        window.dispatchEvent(new Event("barba:afterLeave"));

        const after = completeCover(stateRef.current, pathnameRef.current);
        stateRef.current = after.state;
        setPhase(after.state.phase);

        if (after.action === "reveal") {
          reveal();
          return;
        }

        if (after.action === "push") {
          router.push(href);

          failsafeTimer.current = window.setTimeout(() => {
            if (stateRef.current.phase === "waiting-for-route") {
              stateRef.current = { ...stateRef.current, phase: "revealing" };
              reveal();
            }
          }, EMERGENCY_FAILSAFE_MS);
        }
      });
    },
    [cleanupLeavingPage, clearTimers, cover, reveal, router],
  );

  return (
    <TransitionCtx.Provider value={{ navigate, busy, isTransitioning }}>
      {children}

      <div
        ref={curtain}
        data-testid="route-curtain"
        data-busy={busy ? "true" : "false"}
        data-transitioning={isTransitioning ? "true" : "false"}
        data-phase={phase}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[9995] overflow-hidden"
      >
        {Array.from({ length: PANEL_COUNT }).map((_, i) => (
          <div
            key={i}
            data-panel
            style={{
              background: panelBackground(i),
              left: i === 0 ? "0%" : `calc(${i} * 100% / ${PANEL_COUNT} - 1px)`,
              width: `calc(100% / ${PANEL_COUNT} + 2px)`,
            }}
            className="curtain-panel absolute inset-y-0"
          />
        ))}

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden px-6">
          <span
            ref={label}
            style={{ fontSize: fontSizeFor(labelText || "Home") }}
            className="block whitespace-nowrap font-display font-bold uppercase leading-none tracking-tight text-white opacity-0 drop-shadow-[0_12px_28px_rgba(0,0,0,0.28)]"
          >
            {labelText}
          </span>
        </div>
      </div>
    </TransitionCtx.Provider>
  );
}

/**
 * Wraps only the transitioning route view inside Barba wrapper/container attributes,
 * keeping #geo-bg-canvas, MorphingGlassNavbar, and ThemeOverlayDock persistently mounted outside.
 */
export function BarbaContainer({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div data-view-stage="wrapper" className="relative z-10 min-h-dvh">
      <div data-view-stage="container" data-view-path={pathname} className="relative z-10">
        {children}
      </div>
    </div>
  );
}
