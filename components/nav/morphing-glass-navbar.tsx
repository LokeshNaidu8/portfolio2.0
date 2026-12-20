"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { ArrowUpRight, Moon, Sun } from "lucide-react";
import { Tooltip } from "@heroui/react";
import { usePalette } from "@/components/theme/theme-context";
import { ThemeStudio } from "@/components/theme/theme-studio";
import { TransitionLink } from "@/components/transition/transition-link";
import { useTransitionRouter } from "@/components/transition/transition-provider";
import { IdleRoamPortal } from "@/components/nav/idle-roam-portal";
import { PlayfulBrandWordmark } from "@/components/nav/playful-brand-wordmark";
import { useLokiBotStatus } from "@/components/chat/lokibot-provider";
import { evaluateNavbarScroll, type NavbarScrollState } from "@/lib/navbar-scroll";
import {
  NAVBAR_ROUTES,
  computeMagneticOffset,
  computeScrollProgress,
  resolveShortcutRoute,
} from "@/lib/navbar-telemetry";
import { isReducedMotionPreferred, triggerHaptic } from "@/lib/haptics";
import { playTactileTick, unlockTactileAudio } from "@/lib/tactile-audio";
import {
  dispatchWaveMilestone,
  subscribeWaveMilestones,
  WAVE_OPENING_PULSE_MS,
} from "@/lib/wave-haptics";
import { PAGE_TRANSITION_START_EVENT } from "@/lib/transition-state";
import { useIdleAttention } from "@/lib/use-idle-attention";
import {
  ABOUT_PROMPT_DURATION_S,
  HOME_PROMPT_DURATION_S,
  HOME_PROMPT_SWAP_S,
  READY_TICK_ABOUT_MS,
  READY_TICK_OTHER_MS,
  DOWNLOADING_MODEL_LABEL,
  getBrandPillAriaLabel,
  getBrandPillDownloadLabel,
  isAboutRoute,
  resolveBrandPillClick,
  resolveBrandPillLabelMode,
  shouldEnableHomePrompt,
} from "@/lib/brand-pill-home-prompt";
import { SITE } from "@/lib/site";

const RING_RADIUS = 23;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Developer-Engineered "Kinetic Command Compass" Navbar.
 *
 * Signature engineering touches that set it apart from conventional navbars:
 * - Precision Orbital Scroll-Dial Trigger: live SVG scroll-progress ring updated via DOM ref
 *   (zero React re-renders per scroll pixel) + magnetic pointer pull + morphing aperture icon.
 * - Asymmetric Split-Plane Command Deck (Desktop): unfolds directly from the dial's origin via
 *   pure GPU `transform` + `opacity` (zero clip-path lag), featuring a cursor-following refractive
 *   spotlight, a gliding Vernier active/hover rail, kinetic dual-layer slot-roll typography, a live
 *   single-line route preview stage, and full keyboard navigation (`Cmd/Ctrl+K`, `1-5`, `Esc`).
 * - Mobile (< 768px): opens strictly on manual tap (never auto-opens on scroll) into a crisp
 *   numbered architectural sheet with >= 48px touch targets.
 */
export function MorphingGlassNavbar() {
  const pathname = usePathname();
  const { navigate, isTransitioning } = useTransitionRouter();
  const isTransitioningRef = useRef(isTransitioning);
  isTransitioningRef.current = isTransitioning;
  const { triggerOverlayWave, mode, toggleMode, mounted, hapticsEnabled } = usePalette();
  const { status: lokiStatus, progress: lokiProgress, isBusy: isLokiBusy } = useLokiBotStatus();
  const isDownloading = lokiStatus === "downloading";
  const isDownloadingRef = useRef(isDownloading);
  isDownloadingRef.current = isDownloading;
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const ringGradId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [isHomeArmed, setIsHomeArmed] = useState(false);
  const isHomeArmedRef = useRef(false);
  const [isAboutArmed, setIsAboutArmed] = useState(false);
  const isAboutArmedRef = useRef(false);
  const [isReadyTickVisible, setIsReadyTickVisible] = useState(false);
  const [pillSize, setPillSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [borderVisible, setBorderVisible] = useState(false);
  const [borderProgress, setBorderProgress] = useState(0);
  const [borderCompletedGlow, setBorderCompletedGlow] = useState(false);
  const prevLokiStatusRef = useRef(lokiStatus);
  const readyTickTimerRef = useRef<number | null>(null);
  const [isDesktop, setIsDesktop] = useState(true);
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const [sliderBox, setSliderBox] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const isDesktopRef = useRef(true);
  const hapticsEnabledRef = useRef(hapticsEnabled);
  hapticsEnabledRef.current = hapticsEnabled;
  const scrollState = useRef<NavbarScrollState>({ lastY: 0, lastToggleAt: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLElement>(null);
  const dialBtnRef = useRef<HTMLButtonElement>(null);
  const brandRef = useRef<HTMLAnchorElement>(null);
  const brandHaloRef = useRef<HTMLSpanElement>(null);
  const brandLayerRef = useRef<HTMLSpanElement>(null);
  const homeLayerRef = useRef<HTMLSpanElement>(null);
  const aboutLayerRef = useRef<HTMLSpanElement>(null);
  const downloadingLayerRef = useRef<HTMLSpanElement>(null);
  const readyTickLayerRef = useRef<HTMLSpanElement>(null);
  const progressFillRef = useRef<HTMLSpanElement>(null);
  const progressRailRef = useRef<HTMLSpanElement>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const homePromptTlRef = useRef<gsap.core.Timeline | null>(null);
  const brandOriginCacheRef = useRef<{ x: number; y: number } | null>(null);
  const dialCenterCacheRef = useRef<{ cx: number; cy: number } | null>(null);
  const deckOriginCacheRef = useRef<{ left: number; top: number } | null>(null);
  const brandPulseRef = useRef<gsap.core.Timeline | null>(null);
  const ringProgressRef = useRef<SVGCircleElement>(null);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const labelMode = resolveBrandPillLabelMode({
    isHomeArmed,
    isAboutArmed,
    isReadyTickVisible,
    isDownloading,
  });

  const {
    activeMove: idleMove,
    activeInnerPlay,
    isRoaming,
    rippleBurst,
    roamClone,
    roamCloneRef,
    onBrandActivated,
    interrupt,
  } = useIdleAttention({
    enabled:
      !isOpen && !isHomeArmed && !isAboutArmed && !isReadyTickVisible && !isDownloading && !isLokiBusy,
    transitioning: isTransitioning,
    targetRef: brandRef,
    onTriggerWave: triggerOverlayWave,
  });

  const activeRoute =
    NAVBAR_ROUTES.find((r) => r.href === pathname) ?? NAVBAR_ROUTES[0];
  const focusedRoute =
    NAVBAR_ROUTES.find((r) => r.href === (hoveredHref ?? activeRoute.href)) ?? activeRoute;

  // Measure the active or hovered link inside the desktop Vernier track so the rail glides smoothly
  const syncVernierSlider = useCallback(
    (targetHref: string) => {
      if (!isDesktopRef.current) return;
      const el = itemRefs.current[targetHref];
      if (!el) return;
      setSliderBox({
        left: el.offsetLeft,
        width: el.offsetWidth,
        ready: true,
      });
    },
    [],
  );

  // Sync slider position whenever open state, active route, hovered item, or breakpoint changes
  useLayoutEffect(() => {
    if (!isDesktop) return;
    syncVernierSlider(hoveredHref ?? activeRoute.href);
  }, [activeRoute.href, hoveredHref, isDesktop, isOpen, syncVernierSlider]);

  // Cache fixed navbar geometry on mount, resize, and menu toggle so click/pointermove never reflows
  useEffect(() => {
    const refreshNavbarRects = () => {
      if (brandRef.current) {
        const bRect = brandRef.current.getBoundingClientRect();
        brandOriginCacheRef.current = {
          x: bRect.left + bRect.width * 0.42,
          y: bRect.top + bRect.height * 0.5,
        };
      }
      if (dialBtnRef.current) {
        const dRect = dialBtnRef.current.getBoundingClientRect();
        dialCenterCacheRef.current = {
          cx: dRect.left + dRect.width / 2,
          cy: dRect.top + dRect.height / 2,
        };
      }
      if (deckRef.current) {
        const kRect = deckRef.current.getBoundingClientRect();
        deckOriginCacheRef.current = { left: kRect.left, top: kRect.top };
      }
    };
    refreshNavbarRects();
    window.addEventListener("resize", refreshNavbarRects, { passive: true });
    return () => window.removeEventListener("resize", refreshNavbarRects);
  }, [isOpen, isDesktop]);

  // Measure pill dimensions via ResizeObserver so the SVG perimeter border matches its exact radius
  useEffect(() => {
    const el = brandRef.current;
    if (!el) return;
    const syncSize = () => {
      const rect = el.getBoundingClientRect();
      const width = Math.round(rect.width * 10) / 10;
      const height = Math.round(rect.height * 10) / 10;
      setPillSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    };
    syncSize();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", syncSize, { passive: true });
      return () => window.removeEventListener("resize", syncSize);
    }
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clearReadyTickTimer = useCallback(() => {
    if (readyTickTimerRef.current !== null) {
      window.clearTimeout(readyTickTimerRef.current);
      readyTickTimerRef.current = null;
    }
  }, []);

  // Anchor the pill in the navbar whenever downloading, showing tick confirmation, or armed for About Me
  useEffect(() => {
    if (isDownloading || isReadyTickVisible || isAboutArmed) {
      interrupt();
    }
  }, [interrupt, isAboutArmed, isDownloading, isReadyTickVisible]);

  // Run the same timed GPU countdown progress bar for "Go to About Me"
  const startCountdownBar = useCallback((durationS: number, onExpire: () => void) => {
    const progressFill = progressFillRef.current;
    const progressRail = progressRailRef.current;
    const progressBar = progressBarRef.current;
    const nodes = [progressFill, progressRail, progressBar].filter(
      (n): n is HTMLSpanElement => n !== null,
    );
    homePromptTlRef.current?.kill();
    homePromptTlRef.current = null;
    if (nodes.length > 0) gsap.killTweensOf(nodes);

    const reducedMotion = isReducedMotionPreferred();
    const fadeDuration = reducedMotion ? 0.001 : 0.22;

    const tl = gsap.timeline({
      onComplete: () => {
        homePromptTlRef.current = null;
        if (progressFill) gsap.set(progressFill, { scaleX: 0, opacity: 0 });
        if (progressBar) gsap.set(progressBar, { scaleX: 0, opacity: 0 });
        if (progressRail) gsap.set(progressRail, { opacity: 0 });
      },
    });

    if (progressRail) {
      tl.fromTo(
        progressRail,
        { opacity: 0 },
        { opacity: 1, duration: reducedMotion ? 0.001 : 0.16, ease: "power2.out" },
        0,
      );
    }
    if (progressFill) {
      tl.fromTo(
        progressFill,
        { scaleX: 0, opacity: 0.9 },
        { scaleX: 1, opacity: 1, duration: durationS, ease: "none" },
        0,
      );
    }
    if (progressBar) {
      tl.fromTo(
        progressBar,
        { scaleX: 0, opacity: 1 },
        { scaleX: 1, opacity: 1, duration: durationS, ease: "none" },
        0,
      );
    }

    tl.call(onExpire, undefined, durationS);

    if (progressFill) {
      tl.to(progressFill, { opacity: 0, duration: fadeDuration, ease: "power2.out" }, durationS);
    }
    if (progressBar) {
      tl.to(progressBar, { opacity: 0, duration: fadeDuration, ease: "power2.out" }, durationS);
    }
    if (progressRail) {
      tl.to(progressRail, { opacity: 0, duration: fadeDuration, ease: "power2.out" }, durationS);
    }

    homePromptTlRef.current = tl;
  }, []);

  const armAboutPrompt = useCallback(() => {
    isHomeArmedRef.current = false;
    setIsHomeArmed(false);
    isAboutArmedRef.current = true;
    setIsAboutArmed(true);
    startCountdownBar(ABOUT_PROMPT_DURATION_S, () => {
      isAboutArmedRef.current = false;
      setIsAboutArmed(false);
    });
  }, [startCountdownBar]);

  // Drive SVG perimeter progress stroke, completion SVG tick mark, and cross-page "Go to About Me" prompt
  useEffect(() => {
    const prevStatus = prevLokiStatusRef.current;
    prevLokiStatusRef.current = lokiStatus;

    if (lokiStatus === "downloading") {
      clearReadyTickTimer();
      setIsReadyTickVisible(false);
      setBorderCompletedGlow(false);
      if (isAboutArmedRef.current) {
        isAboutArmedRef.current = false;
        setIsAboutArmed(false);
      }
      setBorderVisible(true);
      setBorderProgress(Math.min(100, Math.max(0, lokiProgress)));
      return;
    }

    if (lokiStatus === "ready" && prevStatus === "downloading") {
      clearReadyTickTimer();
      setBorderVisible(true);
      setBorderProgress(100);
      setBorderCompletedGlow(true);
      setIsReadyTickVisible(true);

      const onAbout = isAboutRoute(pathnameRef.current);
      const holdMs = onAbout ? READY_TICK_ABOUT_MS : READY_TICK_OTHER_MS;

      readyTickTimerRef.current = window.setTimeout(() => {
        readyTickTimerRef.current = null;
        setIsReadyTickVisible(false);
        setBorderVisible(false);
        setBorderCompletedGlow(false);
        if (!isAboutRoute(pathnameRef.current) && !isHomeArmedRef.current) {
          armAboutPrompt();
        }
      }, holdMs);
      return;
    }

    if (lokiStatus === "idle" || lokiStatus === "error") {
      clearReadyTickTimer();
      setIsReadyTickVisible(false);
      setBorderCompletedGlow(false);
      setBorderVisible(false);
      setBorderProgress(0);
      if (isAboutArmedRef.current) {
        isAboutArmedRef.current = false;
        setIsAboutArmed(false);
        homePromptTlRef.current?.kill();
        homePromptTlRef.current = null;
        if (progressFillRef.current) gsap.set(progressFillRef.current, { scaleX: 0, opacity: 0 });
        if (progressRailRef.current) gsap.set(progressRailRef.current, { opacity: 0 });
        if (progressBarRef.current) gsap.set(progressBarRef.current, { scaleX: 0, opacity: 0 });
      }
    }
  }, [armAboutPrompt, clearReadyTickTimer, lokiProgress, lokiStatus]);

  // Track desktop vs mobile breakpoint with a single cached matchMedia listener
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      isDesktopRef.current = mq.matches;
      setIsDesktop(mq.matches);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const resetHomePromptImmediate = useCallback(() => {
    homePromptTlRef.current?.kill();
    homePromptTlRef.current = null;
    isHomeArmedRef.current = false;
    setIsHomeArmed(false);
    isAboutArmedRef.current = false;
    setIsAboutArmed(false);

    const nodes = [
      progressFillRef.current,
      progressRailRef.current,
      progressBarRef.current,
    ].filter((n): n is HTMLSpanElement => n !== null);
    if (nodes.length > 0) {
      gsap.killTweensOf(nodes);
    }
    if (progressFillRef.current) {
      gsap.set(progressFillRef.current, { scaleX: 0, opacity: 0 });
    }
    if (progressRailRef.current) {
      gsap.set(progressRailRef.current, { opacity: 0 });
    }
    if (progressBarRef.current) {
      gsap.set(progressBarRef.current, { scaleX: 0, opacity: 0 });
    }
  }, []);

  // Single authoritative GPU swap coordinator across all 5 locked-size pill label layers
  useEffect(() => {
    const layers: Array<{ key: typeof labelMode; el: HTMLSpanElement | null; exitY: number }> = [
      { key: "brand", el: brandLayerRef.current, exitY: -14 },
      { key: "home-prompt", el: homeLayerRef.current, exitY: 14 },
      { key: "about-prompt", el: aboutLayerRef.current, exitY: 14 },
      { key: "downloading", el: downloadingLayerRef.current, exitY: -12 },
      { key: "ready-tick", el: readyTickLayerRef.current, exitY: 10 },
    ];
    const reducedMotion = isReducedMotionPreferred();
    const duration = reducedMotion ? 0.001 : HOME_PROMPT_SWAP_S;

    for (const layer of layers) {
      if (!layer.el) continue;
      gsap.killTweensOf(layer.el);
      if (layer.key === labelMode) {
        gsap.to(layer.el, { y: 0, opacity: 1, duration, ease: "power2.out" });
      } else {
        gsap.to(layer.el, { y: layer.exitY, opacity: 0, duration, ease: "power2.out" });
      }
    }
  }, [labelMode]);

  const armHomePrompt = useCallback(() => {
    clearReadyTickTimer();
    setIsReadyTickVisible(false);
    isAboutArmedRef.current = false;
    setIsAboutArmed(false);
    isHomeArmedRef.current = true;
    setIsHomeArmed(true);
    startCountdownBar(HOME_PROMPT_DURATION_S, () => {
      isHomeArmedRef.current = false;
      setIsHomeArmed(false);
    });
  }, [clearReadyTickTimer, startCountdownBar]);

  // Close menu, clear hover preview, and reset armed prompts on route change
  useEffect(() => {
    setIsOpen(false);
    setHoveredHref(null);
    resetHomePromptImmediate();
    if (!isTransitioningRef.current) {
      interrupt();
    }
  }, [interrupt, pathname, resetHomePromptImmediate]);

  // Clean up active timelines and ready-tick timers on unmount
  useEffect(() => {
    return () => {
      clearReadyTickTimer();
      homePromptTlRef.current?.kill();
      homePromptTlRef.current = null;
    };
  }, [clearReadyTickTimer]);

  // Passive scroll listener: updates SVG scroll ring via direct DOM ref + evaluates auto-open/tuck
  useEffect(() => {
    scrollState.current = { lastY: window.scrollY, lastToggleAt: 0 };
    let rafPending = false;

    const updateScrollRing = () => {
      rafPending = false;
      const circle = ringProgressRef.current;
      if (!circle) return;
      const progress = computeScrollProgress(
        window.scrollY,
        document.documentElement.scrollHeight,
        window.innerHeight,
      );
      const offset = RING_CIRCUMFERENCE * (1 - progress);
      circle.style.strokeDashoffset = offset.toFixed(2);
    };

    updateScrollRing();

    const onScroll = () => {
      if (!rafPending) {
        rafPending = true;
        window.requestAnimationFrame(updateScrollRing);
      }

      const { action, nextState } = evaluateNavbarScroll(
        scrollState.current,
        window.scrollY,
        performance.now(),
        { allowAutoOpen: false },
      );
      scrollState.current = nextState;
      if (action === "close") setIsOpen(false);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", updateScrollRing, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", updateScrollRing);
    };
  }, [pathname]);

  // Keyboard craft: Cmd/Ctrl+K toggles deck anywhere; while open, keys 1-5 jump & Esc closes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        return;
      }

      if (!isOpen || inEditable) return;

      if (e.key === "Escape") {
        setIsOpen(false);
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const href = resolveShortcutRoute(e.key);
        if (href) {
          e.preventDefault();
          setIsOpen(false);
          if (href !== pathname) {
            navigate(href);
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, navigate, pathname]);

  // Click outside closes the unfolded Command Compass cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen]);

  // Direct DOM pointer spotlight inside desktop deck (uses cached deck origin — zero reflow)
  const handleDeckPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const deck = deckRef.current;
    if (!deck) return;
    let origin = deckOriginCacheRef.current;
    if (!origin) {
      const rect = deck.getBoundingClientRect();
      origin = { left: rect.left, top: rect.top };
      deckOriginCacheRef.current = origin;
    }
    deck.style.setProperty("--ui-mx", `${(e.clientX - origin.left).toFixed(1)}px`);
    deck.style.setProperty("--ui-my", `${(e.clientY - origin.top).toFixed(1)}px`);
  };

  // Tactile magnetic pull on desktop scroll-dial button (uses cached center — zero reflow)
  const handleDialPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDesktopRef.current || !dialBtnRef.current) return;
    let center = dialCenterCacheRef.current;
    if (!center) {
      const rect = dialBtnRef.current.getBoundingClientRect();
      center = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
      dialCenterCacheRef.current = center;
    }
    const { x, y } = computeMagneticOffset(
      e.clientX,
      e.clientY,
      center.cx,
      center.cy,
      5,
    );
    dialBtnRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  };

  const handleDialPointerLeave = () => {
    if (dialBtnRef.current) {
      dialBtnRef.current.style.transform = "translate3d(0, 0, 0)";
    }
  };

  // Unlock Web Audio tactile synthesizer on the first real user gesture so later desktop auto-presses play cleanly
  useEffect(() => {
    const onFirstGesture = () => {
      if (unlockTactileAudio()) {
        window.removeEventListener("pointerdown", onFirstGesture, true);
        window.removeEventListener("touchstart", onFirstGesture, true);
        window.removeEventListener("keydown", onFirstGesture, true);
      }
    };
    window.addEventListener("pointerdown", onFirstGesture, { capture: true, passive: true });
    window.addEventListener("touchstart", onFirstGesture, { capture: true, passive: true });
    window.addEventListener("keydown", onFirstGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerdown", onFirstGesture, true);
      window.removeEventListener("touchstart", onFirstGesture, true);
      window.removeEventListener("keydown", onFirstGesture, true);
    };
  }, []);

  // Sync subtle accent border/glow halo on the active pill with live tile-coloring milestones
  useEffect(() => {
    const halo = { v: 0 };
    const applyHalo = (el: HTMLElement | null) => {
      if (!el) return;
      const isNavbarPill = el === brandRef.current;
      if (halo.v <= 0.01) {
        el.style.borderColor = "";
        if (isNavbarPill && brandHaloRef.current) {
          brandHaloRef.current.style.opacity = "0";
        }
        return;
      }
      el.style.borderColor = `hsl(var(--ui-accent) / ${(0.28 + halo.v * 0.48).toFixed(3)})`;
      if (isNavbarPill && brandHaloRef.current) {
        brandHaloRef.current.style.opacity = Math.min(1, halo.v).toFixed(3);
      }
    };
    const clearAllHalos = () => {
      halo.v = 0;
      applyHalo(brandRef.current);
      applyHalo(roamCloneRef.current);
    };

    const onTransitionStart = () => {
      gsap.killTweensOf(halo);
      clearAllHalos();
      resetHomePromptImmediate();
      brandPulseRef.current?.kill();
      brandPulseRef.current = null;
      if (brandRef.current) {
        gsap.killTweensOf(brandRef.current);
        gsap.set(brandRef.current, { clearProps: "transform,borderColor" });
      }
    };
    window.addEventListener(PAGE_TRANSITION_START_EVENT, onTransitionStart);

    const unsub = subscribeWaveMilestones((ev) => {
      if (isTransitioningRef.current) return;
      const target = roamCloneRef.current ?? brandRef.current;
      if (!target) return;
      gsap.killTweensOf(halo);

      if (ev.cancelled) {
        gsap.to(halo, {
          v: 0,
          duration: 0.16,
          ease: "power2.out",
          onUpdate: () => {
            applyHalo(brandRef.current);
            applyHalo(roamCloneRef.current);
          },
          onComplete: clearAllHalos,
        });
        return;
      }

      if (ev.isComplete) {
        gsap.to(halo, {
          v: 1,
          duration: 0.08,
          ease: "power2.out",
          onUpdate: () => applyHalo(target),
          onComplete: () => {
            gsap.to(halo, {
              v: 0,
              duration: 0.32,
              ease: "power2.out",
              onUpdate: () => applyHalo(target),
              onComplete: clearAllHalos,
            });
          },
        });
        return;
      }

      const targetIntensity = Math.min(0.95, 0.24 + ev.fillRatio * 0.68);
      gsap.to(halo, {
        v: targetIntensity,
        duration: 0.09,
        ease: "power2.out",
        onUpdate: () => applyHalo(target),
      });
    });

    return () => {
      window.removeEventListener(PAGE_TRANSITION_START_EVENT, onTransitionStart);
      unsub();
      gsap.killTweensOf(halo);
      clearAllHalos();
      brandPulseRef.current?.kill();
    };
  }, [resetHomePromptImmediate, roamCloneRef]);

  const triggerManualWaveFeedback = useCallback(() => {
    unlockTactileAudio();
    const enabled = hapticsEnabledRef.current;
    const reducedMotion = isReducedMotionPreferred();
    triggerHaptic("colorWave", { enabled, reducedMotion });
    if (enabled && !reducedMotion) {
      playTactileTick(0, false, { enabled, reducedMotion });
      dispatchWaveMilestone({
        fillRatio: 0,
        isComplete: false,
        durationMs: WAVE_OPENING_PULSE_MS,
      });
    }
  }, []);

  const handleBrandClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();

    const action = resolveBrandPillClick({
      pathname,
      isArmed: isHomeArmedRef.current,
      isAboutArmed: isAboutArmedRef.current,
      isTransitioning: isTransitioningRef.current,
    });
    if (action === "ignore") return;

    if (action === "navigate-about") {
      triggerHaptic("nav");
      setIsOpen(false);
      clearReadyTickTimer();
      setIsReadyTickVisible(false);
      resetHomePromptImmediate();
      navigate("/about");
      return;
    }

    if (action === "navigate-home") {
      triggerHaptic("nav");
      setIsOpen(false);
      resetHomePromptImmediate();
      navigate("/");
      return;
    }

    triggerManualWaveFeedback();
    setIsOpen(false);
    onBrandActivated();
    if (action === "wave-and-arm") {
      armHomePrompt();
    }

    const target = brandRef.current ?? e.currentTarget;
    let origin = brandOriginCacheRef.current;
    if (!origin) {
      const rect = target.getBoundingClientRect();
      origin = {
        x: rect.left + rect.width * 0.42,
        y: rect.top + rect.height * 0.5,
      };
      brandOriginCacheRef.current = origin;
    }
    triggerOverlayWave({
      x: origin.x,
      y: origin.y,
      source: "manual",
    });

    // Tactile GSAP micro-press scale (0.96 -> 1.03 -> 1 over 0.3s); halo glow is driven synchronously by canvas milestones
    brandPulseRef.current?.kill();
    const tl = gsap.timeline({
      onComplete: () => {
        gsap.set(target, { clearProps: "transform" });
      },
    });
    tl.to(target, {
      scale: 0.96,
      duration: 0.08,
      ease: "power2.out",
    })
      .to(
        target,
        {
          scale: 1.03,
          duration: 0.11,
          ease: "power2.out",
        },
        0.08,
      )
      .to(
        target,
        {
          scale: 1,
          duration: 0.11,
          ease: "power2.inOut",
        },
        0.19,
      );
    brandPulseRef.current = tl;
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50">
      <div className="shell flex items-start justify-between pt-3.5 sm:pt-5">
        {/* Left Anchor: Clean single-line wordmark (Wave + 2-click Home on non-Home pages) + Theme Studio */}
        <div className="pointer-events-auto flex items-center gap-2">
          <a
            ref={brandRef}
            href="/"
            aria-label={getBrandPillAriaLabel(
              pathname,
              isHomeArmed,
              SITE.name,
              isDownloading,
              lokiProgress,
              isReadyTickVisible,
              isAboutArmed,
            )}
            data-cursor="highlight"
            data-testid="brand-wave-trigger"
            data-home-armed={isHomeArmed ? "true" : "false"}
            data-about-armed={isAboutArmed ? "true" : "false"}
            data-ready-tick={isReadyTickVisible ? "true" : "false"}
            data-label-mode={labelMode}
            data-download-status={lokiStatus}
            data-download-progress={Math.round(lokiProgress)}
            data-idle-move={idleMove}
            data-idle-inner={activeInnerPlay}
            data-idle-roaming={isRoaming ? "true" : "false"}
            onClick={handleBrandClick}
            style={isRoaming ? { borderStyle: "dashed" } : undefined}
            className={`glass-nav group relative flex h-11 cursor-pointer items-center rounded-full font-display text-base font-bold tracking-tight text-ink whitespace-nowrap shrink-0 sm:h-12 sm:text-lg ${
              isRoaming ? "pointer-events-none border-dashed opacity-25" : ""
            }`}
          >
            {/* Theme-matched SVG perimeter download progress border */}
            {pillSize.width > 0 && pillSize.height > 0 && (
              <span
                aria-hidden="true"
                data-testid="brand-download-border-wrap"
                style={{
                  position: "absolute",
                  inset: "-1px",
                  pointerEvents: "none",
                  opacity: borderVisible ? 1 : 0,
                  filter: borderCompletedGlow
                    ? "drop-shadow(0 0 6px hsl(var(--ui-accent) / 0.65))"
                    : undefined,
                  transition: "opacity 320ms ease-out, filter 280ms ease-out",
                }}
              >
                <svg
                  aria-hidden="true"
                  data-testid="brand-download-progress-svg"
                  width={pillSize.width}
                  height={pillSize.height}
                  viewBox={`0 0 ${pillSize.width} ${pillSize.height}`}
                  style={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100%",
                    pointerEvents: "none",
                    overflow: "visible",
                  }}
                >
                  <rect
                    x={1}
                    y={1}
                    width={Math.max(0, pillSize.width - 2)}
                    height={Math.max(0, pillSize.height - 2)}
                    rx={Math.max(0, (pillSize.height - 2) / 2)}
                    ry={Math.max(0, (pillSize.height - 2) / 2)}
                    fill="none"
                    stroke="hsl(var(--ui-line) / 0.45)"
                    strokeWidth={2}
                  />
                  <rect
                    data-testid="brand-download-progress-stroke"
                    x={1}
                    y={1}
                    width={Math.max(0, pillSize.width - 2)}
                    height={Math.max(0, pillSize.height - 2)}
                    rx={Math.max(0, (pillSize.height - 2) / 2)}
                    ry={Math.max(0, (pillSize.height - 2) / 2)}
                    fill="none"
                    stroke="hsl(var(--ui-accent))"
                    strokeWidth={2}
                    pathLength={100}
                    strokeDasharray={100}
                    strokeDashoffset={Math.max(0, Math.min(100, 100 - borderProgress))}
                    strokeLinecap="round"
                    style={{
                      transition: "stroke-dashoffset 220ms linear",
                    }}
                  />
                </svg>
              </span>
            )}
            <span
              ref={brandHaloRef}
              aria-hidden="true"
              style={{
                opacity: 0,
                boxShadow: "0 0 22px hsl(var(--ui-accent) / 0.38), 0 0 0 1px hsl(var(--ui-accent) / 0.45)",
              }}
              className="pointer-events-none absolute -inset-px rounded-full will-change-[opacity]"
            />
            {rippleBurst && rippleBurst.target === "navbar" && (
              <span
                key={rippleBurst.id}
                aria-hidden="true"
                data-testid="brand-idle-ripple"
                style={{
                  borderColor: rippleBurst.color,
                  boxShadow: `0 0 18px ${rippleBurst.color}55`,
                }}
                className="idle-pill-ripple pointer-events-none absolute inset-0 rounded-full border-2"
              />
            )}
            {/* Theme-matched timed Home-prompt progress sweep, clipped strictly inside pill borders */}
            <span
              aria-hidden="true"
              data-testid="brand-home-progress-layer"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
            >
              <span
                ref={progressFillRef}
                data-testid="brand-home-progress-fill"
                style={{
                  transformOrigin: "left center",
                  transform: "scaleX(0)",
                  opacity: 0,
                  background:
                    "linear-gradient(90deg, hsl(var(--ui-accent) / 0.10), hsl(var(--ui-accent) / 0.22) 60%, hsl(var(--ui-accent-2) / 0.26))",
                }}
                className="pointer-events-none absolute inset-0 will-change-[transform,opacity]"
              />
              <span
                ref={progressRailRef}
                style={{
                  opacity: 0,
                  backgroundColor: "hsl(var(--ui-accent) / 0.18)",
                }}
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] will-change-[opacity]"
              />
              <span
                ref={progressBarRef}
                data-testid="brand-home-progress-bar"
                style={{
                  transformOrigin: "left center",
                  transform: "scaleX(0)",
                  opacity: 0,
                  background:
                    "linear-gradient(90deg, hsl(var(--ui-accent)), hsl(var(--ui-accent-2)) 65%, hsl(var(--ui-accent-3)))",
                }}
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] will-change-[transform,opacity]"
              />
            </span>
            <PlayfulBrandWordmark
              dimmed={isRoaming}
              brandLayerRef={brandLayerRef}
              homePromptLayerRef={homeLayerRef}
              aboutPromptLayerRef={aboutLayerRef}
              downloadingLayerRef={downloadingLayerRef}
              readyTickLayerRef={readyTickLayerRef}
              downloadingLabel={getBrandPillDownloadLabel(pathname, lokiProgress)}
              readyTickLabel={DOWNLOADING_MODEL_LABEL}
              labelMode={labelMode}
              isHomeArmed={isHomeArmed}
            />
          </a>
          <ThemeStudio />
          <Tooltip
            content={
              mounted
                ? mode === "dark"
                  ? "Switch to light mode"
                  : "Switch to dark mode"
                : "Toggle color mode"
            }
            placement="bottom"
            delay={250}
            closeDelay={0}
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic("micro");
                toggleMode();
              }}
              data-testid="mode-toggle-btn"
              aria-label={
                mounted
                  ? mode === "dark"
                    ? "Switch to light mode"
                    : "Switch to dark mode"
                  : "Toggle color mode"
              }
              className="tactile-press glass-nav group flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink/85 transition-transform duration-150 hover:scale-[1.04] hover:text-ink sm:h-12 sm:w-12"
            >
              {mounted && mode === "light" ? (
                <Moon
                  aria-hidden="true"
                  className="h-[18px] w-[18px] transition-transform duration-200 group-hover:-rotate-12"
                />
              ) : (
                <Sun
                  aria-hidden="true"
                  className="h-[18px] w-[18px] transition-transform duration-200 group-hover:rotate-45"
                />
              )}
            </button>
          </Tooltip>
        </div>

        {/* Right Anchor: Kinetic Command Compass + Orbital Scroll-Dial Trigger */}
        <div
          ref={containerRef}
          className="pointer-events-auto relative flex items-start justify-end"
        >
          {isDesktop ? (
            /* DESKTOP: Split-Plane Kinetic Command Deck unfolding from the Orbital Dial */
            <nav
              ref={deckRef}
              aria-label="Primary navigation"
              aria-hidden={!isOpen}
              onPointerMove={handleDeckPointerMove}
              onPointerLeave={() => setHoveredHref(null)}
              style={{
                transformOrigin: "calc(100% - 26px) 26px",
                transform: isOpen
                  ? "translate3d(0, 0, 0) scale(1, 1)"
                  : "translate3d(10px, -4px, 0) scale(0.14, 0.44)",
                opacity: isOpen ? 1 : 0,
                visibility: isOpen ? "visible" : "hidden",
                transition: isOpen
                  ? "transform 280ms cubic-bezier(0.22, 1.12, 0.36, 1), opacity 170ms ease-out, visibility 0ms linear 0ms"
                  : "transform 180ms cubic-bezier(0.4, 0, 0.2, 1), opacity 130ms ease-in, visibility 0ms linear 185ms",
              }}
              className={`glass-nav glass-nav-panel nav-compass-deck absolute right-0 top-0 flex flex-col overflow-hidden rounded-[26px] ${
                isOpen ? "pointer-events-auto" : "pointer-events-none"
              }`}
            >
              {/* Top Refractive Hairline Beam */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent"
              />

              {/* Row 1: Vernier Sliding Rail + 5 Kinetic Slot-Roll Route Links */}
              <div className="relative flex h-[52px] items-center pl-2.5 pr-[62px]">
                <div className="relative flex items-center gap-0.5">
                  {/* Gliding Vernier Caliper Active/Hover Indicator */}
                  <div
                    aria-hidden="true"
                    style={{
                      transform: `translate3d(${sliderBox.left}px, 0, 0)`,
                      width: `${sliderBox.width}px`,
                      opacity: sliderBox.ready && isOpen ? 1 : 0,
                      transition:
                        "transform 240ms cubic-bezier(0.22, 1.08, 0.36, 1), width 240ms cubic-bezier(0.22, 1.08, 0.36, 1), opacity 160ms ease",
                    }}
                    className="pointer-events-none absolute inset-y-0 left-0 rounded-full border border-accent/25 bg-accent/12 dark:bg-accent/18"
                  >
                    <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-accent via-accent-2 to-accent-3" />
                  </div>

                  {NAVBAR_ROUTES.map((item, index) => {
                    const active = pathname === item.href;
                    const delayMs = isOpen ? (NAVBAR_ROUTES.length - 1 - index) * 20 : 0;
                    return (
                      <div
                        key={item.href}
                        ref={(node) => {
                          itemRefs.current[item.href] = node;
                        }}
                        style={{
                          transform: isOpen ? "translate3d(0, 0, 0)" : "translate3d(10px, 0, 0)",
                          opacity: isOpen ? 1 : 0,
                          transition: isOpen
                            ? `transform 230ms cubic-bezier(0.22, 1.1, 0.36, 1) ${delayMs}ms, opacity 150ms ease-out ${delayMs}ms`
                            : "transform 110ms ease-in 0ms, opacity 90ms ease-in 0ms",
                        }}
                      >
                        <TransitionLink
                          href={item.href}
                          tabIndex={isOpen ? 0 : -1}
                          aria-current={active ? "page" : undefined}
                          onMouseEnter={() => setHoveredHref(item.href)}
                          onFocus={() => setHoveredHref(item.href)}
                          onClick={() => setIsOpen(false)}
                          className={`tactile-press group relative z-10 flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                            active ? "text-ink font-semibold" : "text-ink/75 hover:text-ink"
                          }`}
                        >
                          <span
                            className={`font-mono text-[10px] tabular-nums transition-colors duration-150 ${
                              active
                                ? "text-accent font-semibold"
                                : "text-muted group-hover:text-accent"
                            }`}
                          >
                            {item.index}
                          </span>
                          <span className="nav-slot-label">
                            <span>{item.label}</span>
                            <span aria-hidden="true" className="text-accent font-semibold">
                              {item.label}
                            </span>
                          </span>
                        </TransitionLink>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Row 2: Live Architectural Route Preview & Keyboard Craft Strip */}
              <div className="flex items-center justify-between gap-6 border-t border-line/70 px-4 py-2 text-[11px]">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="font-mono font-semibold text-accent whitespace-nowrap shrink-0">
                    {focusedRoute.href}
                  </span>
                  <span aria-hidden="true" className="text-line">
                    /
                  </span>
                  <span className="truncate text-muted">{focusedRoute.preview}</span>
                </div>

                <div className="flex items-center gap-2 font-mono text-[10px] text-muted whitespace-nowrap shrink-0">
                  <span>1–5 jump</span>
                  <span aria-hidden="true">·</span>
                  <span>⌘K</span>
                  <span aria-hidden="true">·</span>
                  <span>Esc</span>
                </div>
              </div>
            </nav>
          ) : (
            /* MOBILE (< 768px): Tactile Architectural Index Sheet (manual tap ONLY) */
            <nav
              aria-label="Mobile navigation"
              aria-hidden={!isOpen}
              style={{
                transformOrigin: "calc(100% - 26px) 26px",
                transform: isOpen
                  ? "translate3d(0, 0, 0) scale(1)"
                  : "translate3d(6px, -6px, 0) scale(0.18)",
                opacity: isOpen ? 1 : 0,
                visibility: isOpen ? "visible" : "hidden",
                transition: isOpen
                  ? "transform 260ms cubic-bezier(0.22, 1.12, 0.36, 1), opacity 160ms ease-out, visibility 0ms linear 0ms"
                  : "transform 175ms cubic-bezier(0.4, 0, 0.2, 1), opacity 125ms ease-in, visibility 0ms linear 180ms",
              }}
              className={`glass-nav glass-nav-panel nav-compass-deck absolute right-0 top-0 flex w-[min(312px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[26px] p-2.5 pt-[60px] ${
                isOpen ? "pointer-events-auto" : "pointer-events-none"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between px-3 pb-1.5 border-b border-line/70">
                <span className="font-mono text-[10px] tracking-[0.14em] text-muted uppercase">
                  Directory
                </span>
                <span className="font-mono text-[10px] text-accent">
                  {activeRoute.index} / 05
                </span>
              </div>

              <div className="flex flex-col gap-1">
                {NAVBAR_ROUTES.map((item, index) => {
                  const active = pathname === item.href;
                  const delayMs = isOpen ? index * 24 : 0;
                  return (
                    <div
                      key={item.href}
                      style={{
                        transform: isOpen ? "translate3d(0, 0, 0)" : "translate3d(0, -6px, 0)",
                        opacity: isOpen ? 1 : 0,
                        transition: isOpen
                          ? `transform 220ms cubic-bezier(0.22, 1.1, 0.36, 1) ${delayMs}ms, opacity 145ms ease-out ${delayMs}ms`
                          : "transform 100ms ease-in 0ms, opacity 85ms ease-in 0ms",
                      }}
                    >
                      <TransitionLink
                        href={item.href}
                        tabIndex={isOpen ? 0 : -1}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setIsOpen(false)}
                        className={`tactile-press flex min-h-[50px] items-center justify-between gap-3 rounded-2xl px-3.5 py-2 transition-colors duration-150 ${
                          active
                            ? "bg-accent/14 text-ink ring-1 ring-accent/30"
                            : "text-ink/85 hover:bg-ink/5 hover:text-ink"
                        }`}
                      >
                        <div className="flex min-w-0 items-baseline gap-2.5">
                          <span
                            className={`font-mono text-[11px] tabular-nums shrink-0 ${
                              active ? "font-semibold text-accent" : "text-muted"
                            }`}
                          >
                            {item.index}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold leading-tight">
                              {item.label}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-muted">
                              {item.preview}
                            </div>
                          </div>
                        </div>
                        <ArrowUpRight
                          className={`h-4 w-4 shrink-0 transition-transform ${
                            active ? "text-accent" : "text-muted/60"
                          }`}
                        />
                      </TransitionLink>
                    </div>
                  );
                })}
              </div>
            </nav>
          )}

          {/* Orbital Scroll-Dial Trigger Button (anchored flush at right-0 top-0) */}
          <button
            ref={dialBtnRef}
            type="button"
            data-testid="nav-dial-trigger"
            onClick={() => {
              triggerHaptic("micro");
              setIsOpen((prev) => !prev);
            }}
            onPointerMove={handleDialPointerMove}
            onPointerLeave={handleDialPointerLeave}
            aria-label={isOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={isOpen}
            style={{
              transition: "transform 180ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
            className="tactile-press glass-nav relative z-20 flex h-[52px] w-[52px] cursor-pointer items-center justify-center rounded-full text-ink focus-visible:outline-none"
          >
            <span className="sr-only">{isOpen ? "Close menu" : "Open menu"}</span>

            {/* Live SVG Scroll-Progress Telemetry Ring (DOM-ref driven, zero React re-renders) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 52 52"
              className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
            >
              <defs>
                <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="hsl(var(--ui-accent))" />
                  <stop offset="55%" stopColor="hsl(var(--ui-accent-2))" />
                  <stop offset="100%" stopColor="hsl(var(--ui-accent-3))" />
                </linearGradient>
              </defs>
              {/* Subtle precision track */}
              <circle
                cx="26"
                cy="26"
                r={RING_RADIUS}
                fill="none"
                stroke="hsl(var(--ui-line) / 0.55)"
                strokeWidth="1.5"
              />
              {/* Active scroll-depth arc */}
              <circle
                ref={ringProgressRef}
                cx="26"
                cy="26"
                r={RING_RADIUS}
                fill="none"
                stroke={`url(#${ringGradId})`}
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={RING_CIRCUMFERENCE}
              />
            </svg>

            {/* Morphing Kinetic Aperture Icon */}
            <span className="relative flex h-5 w-5 items-center justify-center">
              <span
                style={{
                  transform: isOpen
                    ? "translate3d(0, 0, 0) rotate(45deg)"
                    : "translate3d(-2px, -5.5px, 0) rotate(0deg)",
                  transition: "transform 220ms cubic-bezier(0.22, 1.15, 0.36, 1)",
                }}
                className="absolute h-[2px] w-[18px] rounded-full bg-ink will-change-transform"
              />
              <span
                style={{
                  transform: isOpen ? "scaleX(0) rotate(90deg)" : "scaleX(1) rotate(0deg)",
                  opacity: isOpen ? 0 : 1,
                  transition: "transform 160ms ease, opacity 140ms ease",
                }}
                className="absolute h-[2px] w-[12px] translate-x-[2px] rounded-full bg-accent will-change-transform"
              />
              <span
                style={{
                  transform: isOpen
                    ? "translate3d(0, 0, 0) rotate(-45deg)"
                    : "translate3d(1px, 5.5px, 0) rotate(0deg)",
                  transition: "transform 220ms cubic-bezier(0.22, 1.15, 0.36, 1)",
                }}
                className="absolute h-[2px] w-[18px] rounded-full bg-ink will-change-transform"
              />
            </span>
          </button>
        </div>
      </div>

      {/* Full-screen overflow-hidden portal for roaming pill clone */}
      <IdleRoamPortal
        roamClone={roamClone}
        roamCloneRef={roamCloneRef}
        rippleBurst={rippleBurst}
        onCloneActivate={(origin) => {
          if (isTransitioningRef.current) return;
          triggerManualWaveFeedback();
          onBrandActivated();
          triggerOverlayWave({ ...origin, source: "manual" });
          if (shouldEnableHomePrompt(pathname) && !isHomeArmedRef.current) {
            armHomePrompt();
          }
        }}
      />
    </header>
  );
}
