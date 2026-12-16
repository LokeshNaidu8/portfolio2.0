"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { usePalette } from "@/components/theme/theme-context";
import {
  computeVelocityStretch,
  getHighlightRotationSpeed,
  getRingTargetScale,
  isTextInputElement,
  nearestSymmetryAngle,
  resolveCursorShape,
  resolveCursorTarget,
  shouldRotateOnHighlight,
  type CursorMode,
  type CursorShape,
} from "@/lib/cursor-engine";
import { subscribeWaveMilestones } from "@/lib/wave-haptics";

const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], [role="tab"], [role="switch"], select, summary';
const HIGHLIGHT_SELECTOR = '.interactive-card, [data-cursor="highlight"]';

/**
 * Dual-Layer Theme- & Overlay-Adaptive Glassmorphic Custom Cursor powered by GSAP quickTo.
 *
 * - Mounted once at root layout level (z-index: 9999, pointer-events: none)
 * - Shape syncs seamlessly with the active background overlay:
 *   - Radial / Off -> Circle
 *   - Nodes (constellation) -> Centroid-centered Equilateral Triangle
 *   - Isometric & Grid -> Architectural Square
 * - Triangle & Square rotate smoothly alongside resizing when hovering highlighted areas
 * - Inner Core (7px–10px): near-instant tracking (0.12s power3.out)
 * - Outer Glass Aura: smooth trailing aura (0.38s power3.out)
 * - Zero React setState on mousemove or hover: all transforms & labels update directly on refs
 */
export function CustomCursor() {
  const { customCursorEnabled, overlay } = usePalette();
  const [eligible, setEligible] = useState(false);

  const shape: CursorShape = resolveCursorShape(overlay);
  const shapeRef = useRef<CursorShape>(shape);
  const resetSpinRef = useRef<(() => void) | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringPosRef = useRef<HTMLDivElement>(null);
  const ringSurfaceRef = useRef<HTMLDivElement>(null);
  const labelWrapRef = useRef<HTMLDivElement>(null);
  const labelTextRef = useRef<HTMLSpanElement>(null);

  // Sync active shape live without tearing down the GSAP loop or losing cursor coordinates
  useEffect(() => {
    const prev = shapeRef.current;
    shapeRef.current = shape;
    if (prev !== shape) {
      resetSpinRef.current?.();
    }
  }, [shape]);

  // Check fine pointer + reduced motion capability and listen for live changes
  useEffect(() => {
    const pointerMq = window.matchMedia("(pointer: fine)");
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");

    const evaluate = () => {
      setEligible(pointerMq.matches && !motionMq.matches);
    };
    evaluate();

    pointerMq.addEventListener("change", evaluate);
    motionMq.addEventListener("change", evaluate);
    return () => {
      pointerMq.removeEventListener("change", evaluate);
      motionMq.removeEventListener("change", evaluate);
    };
  }, []);

  const active = eligible && customCursorEnabled;

  useEffect(() => {
    if (!active) {
      document.documentElement.classList.remove("custom-cursor");
      return;
    }

    const rootEl = rootRef.current;
    const dotEl = dotRef.current;
    const ringPosEl = ringPosRef.current;
    const ringSurfaceEl = ringSurfaceRef.current;
    const labelWrapEl = labelWrapRef.current;
    const labelTextEl = labelTextRef.current;
    if (!rootEl || !dotEl || !ringPosEl || !ringSurfaceEl || !labelWrapEl || !labelTextEl) {
      return;
    }

    // Initialize imperative state attributes once on mount (not in JSX so overlay switches never overwrite them)
    rootEl.setAttribute("data-mode", "default");
    rootEl.setAttribute("data-rotating", "false");
    rootEl.setAttribute("data-visible", "false");
    ringSurfaceEl.setAttribute("data-mode", "default");

    // Center all cursor layers on the pointer coordinate
    gsap.set([dotEl, ringPosEl, labelWrapEl], {
      xPercent: -50,
      yPercent: -50,
      force3D: true,
    });
    gsap.set(rootEl, { opacity: 0 });
    gsap.set(labelWrapEl, { opacity: 0, scale: 0.72 });

    // Dual-layer GSAP quickTo trackers (zero React re-renders)
    const dotX = gsap.quickTo(dotEl, "x", { duration: 0.12, ease: "power3.out" });
    const dotY = gsap.quickTo(dotEl, "y", { duration: 0.12, ease: "power3.out" });
    const dotRot = gsap.quickTo(dotEl, "rotation", { duration: 0.28, ease: "power2.out" });
    const ringX = gsap.quickTo(ringPosEl, "x", { duration: 0.38, ease: "power3.out" });
    const ringY = gsap.quickTo(ringPosEl, "y", { duration: 0.38, ease: "power3.out" });
    const labelX = gsap.quickTo(labelWrapEl, "x", { duration: 0.38, ease: "power3.out" });
    const labelY = gsap.quickTo(labelWrapEl, "y", { duration: 0.38, ease: "power3.out" });

    // Smooth scale & rotation quickTo setters on the outer ring shape (sole controller of ringSurfaceEl transforms)
    const setRingScaleX = gsap.quickTo(ringSurfaceEl, "scaleX", {
      duration: 0.24,
      ease: "power3.out",
    });
    const setRingScaleY = gsap.quickTo(ringSurfaceEl, "scaleY", {
      duration: 0.24,
      ease: "power3.out",
    });
    const setRingRot = gsap.quickTo(ringSurfaceEl, "rotation", {
      duration: 0.26,
      ease: "power2.out",
    });

    const pressState = { scale: 1 };
    const waveRipple = { scaleBump: 0, glow: 0 };
    const syncCursorWaveGlow = () => {
      if (waveRipple.glow <= 0.02) {
        ringSurfaceEl.style.boxShadow = "";
        return;
      }
      const spread = (8 + waveRipple.glow * 12).toFixed(1);
      ringSurfaceEl.style.boxShadow = `0 0 ${spread}px hsl(var(--accent) / ${(waveRipple.glow * 0.34).toFixed(3)})`;
    };
    const unsubWave = subscribeWaveMilestones((ev) => {
      gsap.killTweensOf(waveRipple);
      if (ev.cancelled) {
        gsap.to(waveRipple, {
          scaleBump: 0,
          glow: 0,
          duration: 0.16,
          ease: "power2.out",
          onUpdate: syncCursorWaveGlow,
        });
        return;
      }
      if (ev.isComplete) {
        gsap.to(waveRipple, {
          scaleBump: 0.18,
          glow: 0.85,
          duration: 0.09,
          ease: "power2.out",
          onUpdate: syncCursorWaveGlow,
          onComplete: () => {
            gsap.to(waveRipple, {
              scaleBump: 0,
              glow: 0,
              duration: 0.28,
              ease: "power2.out",
              onUpdate: syncCursorWaveGlow,
            });
          },
        });
        return;
      }
      const bump = 0.06 + ev.fillRatio * 0.12;
      const glowLevel = 0.25 + ev.fillRatio * 0.55;
      gsap.to(waveRipple, {
        scaleBump: bump,
        glow: glowLevel,
        duration: 0.07,
        ease: "power2.out",
        onUpdate: syncCursorWaveGlow,
        onComplete: () => {
          gsap.to(waveRipple, {
            scaleBump: bump * 0.35,
            glow: glowLevel * 0.45,
            duration: 0.14,
            ease: "sine.out",
            onUpdate: syncCursorWaveGlow,
          });
        },
      });
    });
    let visible = false;
    let currentMode: CursorMode = "default";
    let currentLabel = "";
    let currentIsHighlight = false;
    let lastClientX = 0;
    let lastClientY = 0;
    let hasLastPos = false;
    let rawVx = 0;
    let rawVy = 0;
    let lastMoveTime = 0;
    let breathTime = 0;
    let spinAngle = 0;
    let wasRotating = false;

    resetSpinRef.current = () => {
      spinAngle = 0;
      wasRotating = false;
      setRingRot(0);
      dotRot(0);
    };

    const applyModeVisuals = (mode: CursorMode, label: string, isHighlight: boolean) => {
      currentMode = mode;
      currentLabel = label;
      currentIsHighlight = isHighlight;

      rootEl.setAttribute("data-mode", mode);
      rootEl.setAttribute("data-rotating", shouldRotateOnHighlight(shapeRef.current, mode, isHighlight) ? "true" : "false");
      ringSurfaceEl.setAttribute("data-mode", mode);

      if (mode === "text") {
        gsap.to(dotEl, { opacity: 0, scale: 0.4, duration: 0.16, ease: "power2.out" });
        gsap.to(ringPosEl, { opacity: 0.22, duration: 0.18, ease: "power2.out" });
        gsap.to(labelWrapEl, { opacity: 0, scale: 0.72, duration: 0.15, ease: "power2.out" });
        return;
      }

      gsap.to(ringPosEl, { opacity: 1, duration: 0.2, ease: "power2.out" });

      if (mode === "label") {
        labelTextEl.textContent = label;
        gsap.to(dotEl, { opacity: 0, scale: 0.2, duration: 0.18, ease: "power2.out" });
        gsap.to(labelWrapEl, { opacity: 1, scale: 1, duration: 0.24, ease: "power3.out" });
      } else if (mode === "highlight") {
        gsap.to(dotEl, { opacity: 0.55, scale: 0.68, duration: 0.2, ease: "power2.out" });
        gsap.to(labelWrapEl, { opacity: 0, scale: 0.72, duration: 0.15, ease: "power2.out" });
      } else if (mode === "interactive") {
        gsap.to(dotEl, { opacity: 0.45, scale: 0.55, duration: 0.2, ease: "power2.out" });
        gsap.to(labelWrapEl, { opacity: 0, scale: 0.72, duration: 0.15, ease: "power2.out" });
      } else {
        gsap.to(dotEl, { opacity: 1, scale: 1, duration: 0.2, ease: "power2.out" });
        gsap.to(labelWrapEl, { opacity: 0, scale: 0.72, duration: 0.15, ease: "power2.out" });
      }
    };

    const classifyElement = (target: EventTarget | null) => {
      const el = target instanceof Element ? target : null;
      if (!el) {
        if (currentMode !== "default" || currentIsHighlight) {
          applyModeVisuals("default", "", false);
        }
        return;
      }

      const editableAncestor = el.closest('input, textarea, [contenteditable="true"]');
      const isTextEditable =
        isTextInputElement(el) || Boolean(editableAncestor && isTextInputElement(editableAncestor));

      const labelHost = el.closest("[data-cursor-text]");
      const labelText = labelHost?.getAttribute("data-cursor-text") ?? null;
      const isHighlightZone = Boolean(el.closest(HIGHLIGHT_SELECTOR));
      const isInteractive = Boolean(el.closest(INTERACTIVE_SELECTOR));

      const resolved = resolveCursorTarget({
        isTextEditable,
        labelText,
        isHighlightZone,
        isInteractive,
      });

      if (
        resolved.mode !== currentMode ||
        resolved.label !== currentLabel ||
        resolved.isHighlight !== currentIsHighlight
      ) {
        applyModeVisuals(resolved.mode, resolved.label, resolved.isHighlight);
      }
    };

    const showCursor = () => {
      if (visible) return;
      visible = true;
      document.documentElement.classList.add("custom-cursor");
      rootEl.setAttribute("data-visible", "true");
      gsap.to(rootEl, { opacity: 1, duration: 0.22, ease: "power2.out" });
    };

    const hideCursor = () => {
      if (!visible) return;
      visible = false;
      hasLastPos = false;
      wasRotating = false;
      gsap.killTweensOf(pressState);
      pressState.scale = 1;
      document.documentElement.classList.remove("custom-cursor");
      rootEl.setAttribute("data-visible", "false");
      gsap.to(rootEl, { opacity: 0, duration: 0.18, ease: "power2.out" });
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") {
        hideCursor();
        return;
      }

      if (!visible) {
        gsap.set([dotEl, ringPosEl, labelWrapEl], { x: e.clientX, y: e.clientY });
        showCursor();
      }

      if (hasLastPos) {
        rawVx = e.clientX - lastClientX;
        rawVy = e.clientY - lastClientY;
      }
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      hasLastPos = true;
      lastMoveTime = performance.now();

      dotX(e.clientX);
      dotY(e.clientY);
      ringX(e.clientX);
      ringY(e.clientY);
      labelX(e.clientX);
      labelY(e.clientY);
    };

    const onMouseOver = (e: MouseEvent) => {
      if (!visible) return;
      classifyElement(e.target);
    };

    const onMouseOut = (e: MouseEvent) => {
      if (!visible) return;
      if (!e.relatedTarget) {
        hideCursor();
      } else {
        classifyElement(e.relatedTarget);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!visible || e.button !== 0) return;
      gsap.to(pressState, {
        scale: 0.82,
        duration: 0.15,
        ease: "power2.out",
        overwrite: true,
      });
      gsap.to(dotEl, {
        scale: currentMode === "default" ? 0.78 : 0.4,
        duration: 0.14,
        ease: "power2.out",
      });
    };

    const onMouseUp = () => {
      if (!visible) return;
      gsap.to(pressState, {
        scale: 1,
        duration: 0.34,
        ease: "back.out(2.2)",
        overwrite: true,
      });
      gsap.to(dotEl, {
        scale: currentMode === "default" ? 1 : currentMode === "highlight" ? 0.68 : 0.5,
        duration: 0.22,
        ease: "power3.out",
      });
    };

    const onNonMousePointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") hideCursor();
    };

    const onBeforeLeave = () => {
      applyModeVisuals("default", "", false);
    };

    // Velocity stretch + geometric highlight rotation + subtle breathing loop synced to GSAP ticker
    const tick = (_time: number, deltaTime: number) => {
      if (!visible) return;

      const dtSec = Math.min(0.05, deltaTime / 1000);
      const now = performance.now();

      if (now - lastMoveTime > 42) {
        rawVx *= 0.76;
        rawVy *= 0.76;
        if (Math.abs(rawVx) < 0.08) rawVx = 0;
        if (Math.abs(rawVy) < 0.08) rawVy = 0;
      }

      const activeShape = shapeRef.current;

      breathTime += dtSec * 2.4;
      const breathFactor =
        currentMode === "highlight" || currentMode === "label" ? Math.sin(breathTime) : 0;

      const baseScale =
        getRingTargetScale(currentMode, false, breathFactor, activeShape) *
        pressState.scale *
        (1 + waveRipple.scaleBump);

      const rotating = shouldRotateOnHighlight(activeShape, currentMode, currentIsHighlight);
      rootEl.setAttribute("data-rotating", rotating ? "true" : "false");

      if (rotating) {
        // Immediate kinetic turn on highlight entrance + smooth continuous geometric rotation
        if (!wasRotating) {
          spinAngle += activeShape === "square" ? 45 : 60;
          wasRotating = true;
        }
        spinAngle += getHighlightRotationSpeed(activeShape) * dtSec;

        setRingScaleX(baseScale);
        setRingScaleY(baseScale);
        setRingRot(spinAngle);
        dotRot(-spinAngle * 0.55);
        return;
      }

      if (wasRotating) {
        // Settle cleanly to the nearest symmetrical upright face (90° for square, 120° for triangle)
        spinAngle = nearestSymmetryAngle(spinAngle, activeShape);
        wasRotating = false;
      }

      if (activeShape === "circle") {
        dotRot(0);
        if (currentMode === "label" || currentMode === "text") {
          setRingScaleX(baseScale);
          setRingScaleY(baseScale);
          setRingRot(0);
        } else {
          const stretch = computeVelocityStretch(rawVx, rawVy);
          setRingScaleX(baseScale * stretch.scaleX);
          setRingScaleY(baseScale * stretch.scaleY);
          if (stretch.speed >= 0.75) {
            setRingRot(stretch.angleDeg);
          }
        }
      } else {
        // Keep square & triangle crisp and upright at rest with subtle velocity banking
        if (currentMode === "label" || currentMode === "text") {
          setRingScaleX(baseScale);
          setRingScaleY(baseScale);
          setRingRot(spinAngle);
          dotRot(0);
        } else {
          const stretch = computeVelocityStretch(rawVx, rawVy);
          const bankDeg = Math.max(-12, Math.min(12, rawVx * 0.32));
          setRingScaleX(baseScale * (1 + (stretch.scaleX - 1) * 0.55));
          setRingScaleY(baseScale * (1 + (stretch.scaleY - 1) * 0.55));
          setRingRot(spinAngle + bankDeg);
          dotRot(bankDeg * 0.6);
        }
      }
    };

    gsap.ticker.add(tick);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onNonMousePointerDown, { capture: true, passive: true });
    window.addEventListener("touchstart", hideCursor, { capture: true, passive: true });
    document.addEventListener("mouseover", onMouseOver, { passive: true });
    document.addEventListener("mouseout", onMouseOut, { passive: true });
    document.addEventListener("mouseleave", hideCursor, { passive: true });
    window.addEventListener("mousedown", onMouseDown, { passive: true });
    window.addEventListener("mouseup", onMouseUp, { passive: true });
    window.addEventListener("barba:beforeLeave", onBeforeLeave);

    return () => {
      resetSpinRef.current = null;
      unsubWave();
      ringSurfaceEl.style.boxShadow = "";
      gsap.ticker.remove(tick);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onNonMousePointerDown, true);
      window.removeEventListener("touchstart", hideCursor, true);
      document.removeEventListener("mouseover", onMouseOver);
      document.removeEventListener("mouseout", onMouseOut);
      document.removeEventListener("mouseleave", hideCursor);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("barba:beforeLeave", onBeforeLeave);
      document.documentElement.classList.remove("custom-cursor");
      gsap.killTweensOf(pressState);
      gsap.killTweensOf(waveRipple);
      gsap.killTweensOf([rootEl, dotEl, ringPosEl, ringSurfaceEl, labelWrapEl]);
    };
  }, [active]);

  if (!active) return null;

  return (
    <div
      ref={rootRef}
      id="custom-cursor"
      data-testid="custom-cursor"
      data-shape={shape}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-[9999] opacity-0"
    >
      {/* Layer 1: Trailing Outer Glass Aura (Circle / Triangle / Square) */}
      <div
        ref={ringPosRef}
        className="pointer-events-none fixed top-0 left-0 will-change-transform"
      >
        <div
          ref={ringSurfaceRef}
          data-testid="custom-cursor-ring"
          data-shape={shape}
          className="cursor-ring-surface will-change-transform"
        >
          {shape === "triangle" && (
            <>
              <div className="cursor-triangle-fill pointer-events-none absolute inset-0" />
              <svg
                viewBox="0 0 100 100"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                aria-hidden="true"
              >
                <polygon
                  points="50,4 89.84,73 10.16,73"
                  fill="none"
                  strokeWidth={3.1}
                  strokeLinejoin="round"
                  className="cursor-triangle-stroke"
                />
              </svg>
            </>
          )}
        </div>
      </div>

      {/* Layer 2: Crisp Un-rotated Contextual Micro-Label Slot (for data-cursor-text) */}
      <div
        ref={labelWrapRef}
        className="pointer-events-none fixed top-0 left-0 flex h-[74px] w-[74px] items-center justify-center will-change-transform"
      >
        <span
          ref={labelTextRef}
          className="max-w-[60px] truncate text-center font-mono text-[9.5px] font-semibold uppercase tracking-[0.11em] text-ink"
        />
      </div>

      {/* Layer 3: Precision Inner Core matching active overlay geometry */}
      <div
        ref={dotRef}
        data-testid="custom-cursor-dot"
        data-shape={shape}
        className="pointer-events-none fixed top-0 left-0 flex items-center justify-center will-change-transform"
      >
        {shape === "triangle" ? (
          <svg
            viewBox="0 0 100 100"
            className="h-[10px] w-[10px] overflow-visible"
            style={{ filter: "drop-shadow(0 0 5px hsl(var(--accent) / 0.65))" }}
            aria-hidden="true"
          >
            <polygon
              points="50,4 89.84,73 10.16,73"
              style={{ fill: "hsl(var(--accent))" }}
            />
          </svg>
        ) : (
          <div
            className={shape === "square" ? "h-[7px] w-[7px] rounded-[1.5px]" : "h-[7px] w-[7px] rounded-full"}
            style={{
              backgroundColor: "hsl(var(--accent))",
              boxShadow: "0 0 10px 1px hsl(var(--accent) / 0.55)",
            }}
          />
        )}
      </div>
    </div>
  );
}
