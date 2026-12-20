"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { triggerHaptic } from "@/lib/haptics";

export type LokiBotMascotMode = "idle" | "downloading" | "thinking" | "ready";
type PokeReaction = "hop" | "arc-smile" | "wiggle" | "spin";

const POKE_REACTIONS: readonly PokeReaction[] = ["hop", "arc-smile", "wiggle", "spin"];

const WITTY_TOOLTIPS = [
  "All systems caffeinated.",
  "Running 100% on your device.",
  "Ask me about Lokesh's stack.",
  "Zero servers harmed.",
] as const;

export interface LokiBotMascotProps {
  mode?: LokiBotMascotMode;
  progress?: number;
  inputFocused?: boolean;
  lastReplyAt?: number;
  size?: "lg" | "sm";
  interactive?: boolean;
  className?: string;
}

export function LokiBotMascot({
  mode = "idle",
  progress = 0,
  inputFocused = false,
  lastReplyAt = 0,
  size = "lg",
  interactive = size === "lg",
  className = "",
}: LokiBotMascotProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [isBlinking, setIsBlinking] = useState(false);
  const [reaction, setReaction] = useState<PokeReaction | null>(null);
  const [reactionKey, setReactionKey] = useState(0);
  const [rippleKey, setRippleKey] = useState(0);
  const [tooltipIndex, setTooltipIndex] = useState<number | null>(null);
  const [isPetting, setIsPetting] = useState(false);
  const [petLean, setPetLean] = useState({ x: 0, y: 0, rotate: 0 });
  const [showNod, setShowNod] = useState(false);

  const reactionIdxRef = useRef(0);
  const tooltipIdxRef = useRef(0);
  const reactionTimerRef = useRef<number | null>(null);
  const tooltipTimerRef = useRef<number | null>(null);
  const petTimerRef = useRef<number | null>(null);
  const pointerDownRef = useRef(false);
  const didPetDragRef = useRef(false);
  const prevReplyAtRef = useRef(lastReplyAt);

  useEffect(() => {
    if (!interactive) return;
    if (lastReplyAt > 0 && lastReplyAt !== prevReplyAtRef.current) {
      prevReplyAtRef.current = lastReplyAt;
      setShowNod(true);
      const t = window.setTimeout(() => setShowNod(false), 620);
      return () => window.clearTimeout(t);
    }
    prevReplyAtRef.current = lastReplyAt;
  }, [interactive, lastReplyAt]);

  useEffect(() => {
    if (size === "sm") return;
    let alive = true;
    let timeoutId: number | null = null;
    let innerId: number | null = null;
    let innerId2: number | null = null;

    const scheduleBlink = () => {
      const delay = 3000 + Math.random() * 2000;
      timeoutId = window.setTimeout(() => {
        if (!alive) return;
        setIsBlinking(true);
        innerId = window.setTimeout(() => {
          if (!alive) return;
          setIsBlinking(false);
          if (Math.random() > 0.45) {
            innerId2 = window.setTimeout(() => {
              if (!alive) return;
              setIsBlinking(true);
              window.setTimeout(() => alive && setIsBlinking(false), 110);
            }, 130);
          }
          scheduleBlink();
        }, 120);
      }, delay);
    };

    scheduleBlink();
    return () => {
      alive = false;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (innerId !== null) window.clearTimeout(innerId);
      if (innerId2 !== null) window.clearTimeout(innerId2);
    };
  }, [size]);

  useEffect(() => {
    if (!interactive) return;
    if (typeof window === "undefined") return;
    const isFinePointer =
      typeof window.matchMedia === "function" && window.matchMedia("(pointer: fine)").matches;
    if (!isFinePointer) return;

    let rafId = 0;
    let pendingEvent: PointerEvent | null = null;

    const onMove = (e: PointerEvent) => {
      pendingEvent = e;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const ev = pendingEvent;
        const el = containerRef.current;
        if (!ev || !el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = ev.clientX - cx;
        const dy = ev.clientY - cy;
        const maxDist = 260;
        const nx = Math.max(-1, Math.min(1, dx / maxDist));
        const ny = Math.max(-1, Math.min(1, dy / maxDist));
        setEyeOffset({ x: nx * 2.5, y: ny * 2.2 });
      });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [interactive]);

  useEffect(() => {
    return () => {
      if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
      if (tooltipTimerRef.current !== null) window.clearTimeout(tooltipTimerRef.current);
      if (petTimerRef.current !== null) window.clearTimeout(petTimerRef.current);
    };
  }, []);

  const triggerPokeReaction = useCallback(() => {
    if (!interactive) return;
    triggerHaptic("select");

    const nextReaction = POKE_REACTIONS[reactionIdxRef.current % POKE_REACTIONS.length];
    reactionIdxRef.current += 1;
    setReaction(nextReaction);
    setReactionKey((k) => k + 1);
    setRippleKey((k) => k + 1);

    if (reactionTimerRef.current !== null) window.clearTimeout(reactionTimerRef.current);
    reactionTimerRef.current = window.setTimeout(() => {
      setReaction(null);
    }, nextReaction === "spin" ? 720 : 850);

    const nextTip = tooltipIdxRef.current % WITTY_TOOLTIPS.length;
    tooltipIdxRef.current += 1;
    setTooltipIndex(nextTip);
    if (tooltipTimerRef.current !== null) window.clearTimeout(tooltipTimerRef.current);
    tooltipTimerRef.current = window.setTimeout(() => {
      setTooltipIndex(null);
    }, 1850);
  }, [interactive]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    pointerDownRef.current = true;
    didPetDragRef.current = false;
    e.currentTarget.setPointerCapture?.(e.pointerId);

    if (petTimerRef.current !== null) window.clearTimeout(petTimerRef.current);
    petTimerRef.current = window.setTimeout(() => {
      if (pointerDownRef.current) {
        setIsPetting(true);
        didPetDragRef.current = true;
      }
    }, 140);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || !pointerDownRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(-1, Math.min(1, (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)));
    const ny = Math.max(-1, Math.min(1, (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)));
    if (Math.abs(nx) > 0.12 || Math.abs(ny) > 0.12) {
      setIsPetting(true);
      didPetDragRef.current = true;
    }
    setPetLean({ x: nx * 3.5, y: ny * 2.5, rotate: nx * 10 });
  };

  const handlePointerUp = () => {
    if (!interactive) return;
    if (petTimerRef.current !== null) {
      window.clearTimeout(petTimerRef.current);
      petTimerRef.current = null;
    }
    pointerDownRef.current = false;
    setIsPetting(false);
    setPetLean({ x: 0, y: 0, rotate: 0 });
  };

  const handleClick = () => {
    if (didPetDragRef.current) {
      didPetDragRef.current = false;
      return;
    }
    triggerPokeReaction();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      triggerPokeReaction();
    }
  };

  const safeProgress = Math.min(100, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const arcCircumference = 2 * Math.PI * 24;
  const arcDashOffset = arcCircumference * (1 - safeProgress / 100);

  const resolvedEyeX =
    mode === "downloading" ? 0 : isPetting ? petLean.x * 0.45 : eyeOffset.x;
  const resolvedEyeY =
    inputFocused ? 2.4 : isPetting ? -0.5 : eyeOffset.y;

  const isHappyEyes = isPetting || reaction === "arc-smile";

  if (size === "sm") {
    return (
      <div
        aria-hidden="true"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface ${className}`}
      >
        <svg viewBox="0 0 36 36" className="h-5 w-5" fill="none">
          <line x1="18" y1="5" x2="18" y2="10" stroke="hsl(var(--ui-accent))" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="18" cy="4.2" r="2.2" fill="hsl(var(--ui-accent-2))" />
          <rect x="6.5" y="10.5" width="23" height="19" rx="6.5" fill="hsl(var(--ui-bg))" stroke="hsl(var(--ui-accent))" strokeWidth="2" />
          <rect x="10.5" y="15" width="15" height="9.5" rx="3.5" fill="hsl(var(--ui-accent) / 0.16)" />
          {mode === "thinking" ? (
            <>
              <circle cx="14.5" cy="19.7" r="2" fill="hsl(var(--ui-accent))" className="animate-pulse" />
              <circle cx="21.5" cy="19.7" r="2" fill="hsl(var(--ui-accent-2))" className="animate-pulse" />
            </>
          ) : (
            <>
              <rect x="13" y="17.8" width="3.2" height="3.8" rx="1.4" fill="hsl(var(--ui-accent))" />
              <rect x="19.8" y="17.8" width="3.2" height="3.8" rx="1.4" fill="hsl(var(--ui-accent))" />
            </>
          )}
        </svg>
      </div>
    );
  }

  const reactionAnimate =
    reaction === "hop"
      ? { y: [0, -10, 0, -4, 0], scaleX: [1, 0.92, 1.12, 0.96, 1], scaleY: [1, 1.12, 0.86, 1.04, 1] }
      : reaction === "wiggle"
        ? { rotate: [0, -14, 14, -9, 9, 0] }
        : reaction === "spin"
          ? { rotate: [0, 360] }
          : showNod
            ? { y: [0, 3, -1, 0], rotate: [0, 3, 0] }
            : isPetting
              ? { x: petLean.x, y: petLean.y, rotate: petLean.rotate, scale: 1.04 }
              : mode === "thinking"
                ? { rotate: [-5, 5, -5], y: [0, -2, 0] }
                : mode === "downloading"
                  ? { y: [0, -2.5, 0] }
                  : { y: [0, -2.5, 0, 2.5, 0] };

  const reactionTransition =
    reaction === "hop"
      ? { duration: 0.58, ease: "easeOut" as const }
      : reaction === "wiggle"
        ? { duration: 0.65, ease: "easeInOut" as const }
        : reaction === "spin"
          ? { duration: 0.62, ease: "easeInOut" as const }
          : showNod
            ? { duration: 0.45, ease: "easeOut" as const }
            : isPetting
              ? { type: "spring" as const, stiffness: 320, damping: 20 }
              : mode === "thinking"
                ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" as const }
                : { duration: 3.4, repeat: Infinity, ease: "easeInOut" as const };

  return (
    <div ref={containerRef} className={`relative shrink-0 ${className}`}>
      <AnimatePresence>
        {tooltipIndex !== null && (
          <motion.div
            key={`tip-${reactionKey}`}
            role="status"
            data-testid="lokibot-mascot-tooltip"
            initial={{ opacity: 0, x: -6, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -4, scale: 0.96 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="pointer-events-none absolute left-full top-1/2 z-30 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-full border border-accent/35 bg-surface/95 px-3 py-1.5 text-[11px] font-medium text-ink shadow-lg backdrop-blur-md sm:block"
          >
            {WITTY_TOOLTIPS[tooltipIndex]}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {rippleKey > 0 && (
          <motion.span
            key={rippleKey}
            aria-hidden="true"
            initial={{ opacity: 0.75, scale: 0.8 }}
            animate={{ opacity: 0, scale: 1.55 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-accent"
          />
        )}
      </AnimatePresence>

      <div
        role="button"
        tabIndex={interactive ? 0 : -1}
        aria-label="Interact with Tesseract mascot"
        data-testid="lokibot-mascot"
        data-mode={mode}
        data-input-focused={inputFocused ? "true" : "false"}
        data-reaction={reaction ?? "none"}
        data-petting={isPetting ? "true" : "false"}
        style={{ touchAction: "manipulation" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onTouchStart={() => {
          if (!interactive) return;
          setRippleKey((k) => k + 1);
        }}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={`group relative flex h-[52px] w-[52px] cursor-pointer select-none items-center justify-center rounded-2xl border bg-surface/90 shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          isPetting || mode === "downloading"
            ? "border-accent/60 shadow-accent/30"
            : "border-line shadow-accent/15 hover:border-accent/45"
        }`}
      >
        <motion.span
          aria-hidden="true"
          animate={{
            opacity: isPetting ? 0.45 : mode === "downloading" ? [0.16, 0.34, 0.16] : 0.12,
            scale: isPetting ? 1.1 : 1,
          }}
          transition={
            mode === "downloading"
              ? { duration: 1.6, repeat: Infinity, ease: "easeInOut" }
              : { duration: 0.25 }
          }
          className="pointer-events-none absolute inset-1 rounded-xl bg-gradient-to-br from-accent via-accent-2 to-accent-3 blur-md"
        />

        {mode === "downloading" && (
          <svg
            aria-hidden="true"
            viewBox="0 0 56 56"
            className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)]"
            fill="none"
          >
            <circle cx="28" cy="28" r="24" stroke="hsl(var(--ui-accent) / 0.18)" strokeWidth="2" strokeDasharray="4 4" />
            <motion.circle
              cx="28"
              cy="28"
              r="24"
              stroke="hsl(var(--ui-accent))"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={arcCircumference}
              strokeDashoffset={arcDashOffset}
              style={{ transformOrigin: "28px 28px" }}
              animate={{ rotate: [0, 360] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: "linear" }}
            />
          </svg>
        )}

        <motion.svg
          viewBox="0 0 48 48"
          className="relative z-10 h-10 w-10 overflow-visible will-change-transform"
          fill="none"
          animate={reactionAnimate}
          transition={reactionTransition}
          style={{ transformOrigin: "24px 26px" }}
        >
          <motion.g
            animate={
              reaction === "wiggle"
                ? { rotate: [0, -18, 18, -12, 12, 0] }
                : mode === "downloading"
                  ? { y: [0, -2, 0] }
                  : { rotate: [0, 2.5, 0, -2.5, 0] }
            }
            transition={
              reaction === "wiggle"
                ? { duration: 0.6, ease: "easeInOut" }
                : mode === "downloading"
                  ? { duration: 0.75, repeat: Infinity, ease: "easeInOut" }
                  : { duration: 4.2, repeat: Infinity, ease: "easeInOut" }
            }
            style={{ transformOrigin: "24px 13px" }}
          >
            <line x1="24" y1="5.5" x2="24" y2="13" stroke="hsl(var(--ui-accent))" strokeWidth="2.3" strokeLinecap="round" />
            <motion.circle
              cx="24"
              cy="4.8"
              r="3"
              fill="hsl(var(--ui-accent-2))"
              animate={{
                opacity: mode === "downloading" || mode === "thinking" ? [0.55, 1, 0.55] : [0.75, 1, 0.75],
                scale: mode === "downloading" || isPetting ? [0.9, 1.25, 0.9] : [0.95, 1.08, 0.95],
              }}
              transition={{ duration: mode === "downloading" ? 0.9 : 2.4, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "24px 4.8px" }}
            />
          </motion.g>

          <rect x="4.5" y="21" width="3.6" height="11" rx="1.8" fill="hsl(var(--ui-accent) / 0.35)" stroke="hsl(var(--ui-accent))" strokeWidth="1.2" />
          <rect x="39.9" y="21" width="3.6" height="11" rx="1.8" fill="hsl(var(--ui-accent) / 0.35)" stroke="hsl(var(--ui-accent))" strokeWidth="1.2" />
          <rect x="8" y="13" width="32" height="27" rx="10" fill="hsl(var(--ui-bg))" stroke="hsl(var(--ui-accent))" strokeWidth="2.2" />
          <rect x="12" y="18" width="24" height="15" rx="5.5" fill="hsl(var(--ui-accent) / 0.12)" stroke="hsl(var(--ui-accent) / 0.32)" strokeWidth="1" />
          <rect x="19.5" y="35.6" width="9" height="1.9" rx="0.95" fill="hsl(var(--ui-accent-2) / 0.55)" />

          <motion.g
            animate={
              mode === "downloading"
                ? { x: [-3.2, 3.2, -3.2], y: 0 }
                : { x: resolvedEyeX, y: resolvedEyeY }
            }
            transition={
              mode === "downloading"
                ? { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
                : { type: "spring", stiffness: 260, damping: 22 }
            }
          >
            {isHappyEyes ? (
              <>
                <path d="M15.6 26.2C16.7 23.4 19.3 23.4 20.4 26.2" stroke="hsl(var(--ui-accent))" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <path d="M27.6 26.2C28.7 23.4 31.3 23.4 32.4 26.2" stroke="hsl(var(--ui-accent-2))" strokeWidth="2.4" strokeLinecap="round" fill="none" />
              </>
            ) : (
              <>
                <motion.rect
                  x="15.8" y="22.4" width="4.4" height="6" rx="2.1" fill="hsl(var(--ui-accent))"
                  style={{ transformOrigin: "18px 25.4px" }}
                  animate={{ scaleY: isBlinking ? 0.12 : mode === "thinking" ? [1, 0.72, 1] : 1 }}
                  transition={mode === "thinking" ? { duration: 1.1, repeat: Infinity, ease: "easeInOut" } : { duration: 0.08 }}
                />
                <motion.rect
                  x="27.8" y="22.4" width="4.4" height="6" rx="2.1" fill="hsl(var(--ui-accent-2))"
                  style={{ transformOrigin: "30px 25.4px" }}
                  animate={{ scaleY: isBlinking ? 0.12 : mode === "thinking" ? [1, 0.72, 1] : 1 }}
                  transition={mode === "thinking" ? { duration: 1.1, repeat: Infinity, delay: 0.12, ease: "easeInOut" } : { duration: 0.08 }}
                />
                {!isBlinking && (
                  <>
                    <circle cx="17.1" cy="24" r="0.95" fill="white" fillOpacity="0.9" />
                    <circle cx="29.1" cy="24" r="0.95" fill="white" fillOpacity="0.9" />
                  </>
                )}
              </>
            )}
          </motion.g>
        </motion.svg>
      </div>
    </div>
  );
}
