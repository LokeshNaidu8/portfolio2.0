"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { usePalette } from "@/components/theme/theme-context";
import {
  buildConstellation,
  buildIsometricMesh,
  buildModularGrid,
  buildRadialCrosshairs,
  computeProximityFalloff,
  hslTokenToRgb,
  rgba,
  stepCellEnergy,
  wrapOffset,
  type ConstellationGeometry,
  type GeoOverlayId,
  type GridGeometry,
  type IsoGeometry,
  type RadialGeometry,
  type RgbTuple,
} from "@/lib/geo-overlay";
import {
  createOverlayWave,
  enqueueWave,
  evaluateWaveInfluence,
  MAX_CONCURRENT_WAVES,
  sampleActiveWaves,
  WAVE_END_PADDING,
  WAVE_FADE_DURATION,
  WAVE_HOLD_DURATION,
  WAVE_SWEEP_DURATION,
  type OverlayWaveOrigin,
  type OverlayWaveState,
} from "@/lib/geo-wave";
import { registerOverlayWaveHandler } from "@/lib/geo-wave-bus";
import {
  createWaveHapticTracker,
  evaluateWaveHapticStep,
  fireWaveMilestoneFeedback,
  stopWaveHapticFeedback,
  type WaveHapticTracker,
} from "@/lib/wave-haptics";
import {
  buildIdleIntensityMap,
  createIdleGlowSystem,
  IDLE_DELAY_MS,
  OVERLAY_IDLE_CONFIGS,
  stepIdleGlowSystem,
} from "@/lib/geo-idle-glow";
import {
  computeTouchSpotlightRadius,
  createTouchSpotlightState,
  handleTouchEnd,
  handleTouchMove,
  handleTouchStart,
  resetTouchSpotlight,
  sampleTouchSpotlightEnergy,
  stepTouchSpotlight,
} from "@/lib/geo-touch";

interface CanvasPalette {
  accents: [RgbTuple, RgbTuple, RgbTuple];
  line: RgbTuple;
  ink: RgbTuple;
  isDark: boolean;
}

function readCanvasPalette(mode: "light" | "dark"): CanvasPalette {
  if (typeof window === "undefined") {
    return {
      accents: [
        { r: 34, g: 211, b: 238 },
        { r: 245, g: 158, b: 11 },
        { r: 217, g: 70, b: 239 },
      ],
      line: { r: 64, g: 72, b: 92 },
      ink: { r: 242, g: 245, b: 249 },
      isDark: mode === "dark",
    };
  }
  const styles = getComputedStyle(document.documentElement);
  return {
    accents: [
      hslTokenToRgb(styles.getPropertyValue("--accent"), { r: 34, g: 211, b: 238 }),
      hslTokenToRgb(styles.getPropertyValue("--accent-2"), { r: 245, g: 158, b: 11 }),
      hslTokenToRgb(styles.getPropertyValue("--accent-3"), { r: 217, g: 70, b: 239 }),
    ],
    line: hslTokenToRgb(styles.getPropertyValue("--line"), { r: 64, g: 72, b: 92 }),
    ink: hslTokenToRgb(styles.getPropertyValue("--ink"), { r: 242, g: 245, b: 249 }),
    isDark: mode === "dark",
  };
}

/**
 * Single persistent full-viewport interactive geometric background canvas.
 *
 * Mounted outside the page-transition container so it stays alive across every
 * Barba/route transition with zero re-initialization:
 * - DPR capped at 2
 * - Precomputed geometry rebuilt only on debounced resize (150ms) or preset switch
 * - Pointer & scroll velocity smoothed via gsap.quickTo()
 * - Passive mobile touch spotlight + 8-point swipe trail + 0.72s ease-out fade in refs
 * - Layered alpha strokes instead of shadowBlur for sustained 60fps performance
 * - Pauses requestAnimationFrame when overlay === "none", tab is hidden, or reduced-motion
 */
export function GeoBgCanvas() {
  const { overlay, mode, studioThemeId, paletteRevision, hapticsEnabled } = usePalette();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderState, setRenderState] = useState<"active" | "paused" | "static">("active");

  const overlayRef = useRef<GeoOverlayId>(overlay);
  overlayRef.current = overlay;

  const hapticsEnabledRef = useRef<boolean>(hapticsEnabled);
  hapticsEnabledRef.current = hapticsEnabled;

  const cancelWaveHapticsRef = useRef<((onlyNonOneShot?: boolean) => void) | null>(null);

  const paletteRef = useRef<CanvasPalette>(readCanvasPalette(mode));

  // Sync canvas colors immediately whenever the active theme or mode changes
  useEffect(() => {
    paletteRef.current = readCanvasPalette(mode);
  }, [mode, paletteRevision]);

  // Immediately stop hardware vibration if user disables haptics mid-wave
  useEffect(() => {
    if (!hapticsEnabled) {
      cancelWaveHapticsRef.current?.(false);
    }
  }, [hapticsEnabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let gridGeo: GridGeometry = buildModularGrid(width, height);
    let isoGeo: IsoGeometry = buildIsometricMesh(width, height);
    let constellationGeo: ConstellationGeometry = buildConstellation(width, height);
    let radialGeo: RadialGeometry = buildRadialCrosshairs(width, height);

    const pointer = { x: width * 0.52, y: height * 0.42, active: 0 };
    const touchState = createTouchSpotlightState();
    let touchRadius = computeTouchSpotlightRadius(width);
    const scrollMotion = { y: window.scrollY, velocity: 0 };
    const idleSystem = createIdleGlowSystem();
    let lastActivityTime = performance.now();
    let lastRawPointerX = -9999;
    let lastRawPointerY = -9999;
    let wasIdle = false;
    let lastIdleOverlay: GeoOverlayId = overlayRef.current;

    let lastIdleStateAttr = "";
    let lastIdleSparksAttr = "";
    let lastIdlePeakAttr = "";
    const syncIdleDataAttrs = (isIdle: boolean, sparkCount: number, maxGlow: number) => {
      const nextState = isIdle ? "idle" : "active";
      const nextCount = String(sparkCount);
      const nextPeak = maxGlow.toFixed(2);
      if (nextState !== lastIdleStateAttr) {
        canvas.dataset.idleState = nextState;
        lastIdleStateAttr = nextState;
      }
      if (nextCount !== lastIdleSparksAttr) {
        canvas.dataset.idleSparks = nextCount;
        lastIdleSparksAttr = nextCount;
      }
      if (nextPeak !== lastIdlePeakAttr) {
        canvas.dataset.idleGlowPeak = nextPeak;
        lastIdlePeakAttr = nextPeak;
      }
    };
    syncIdleDataAttrs(false, 0, 0);

    let lastTouchActiveAttr = "";
    let lastTouchGlowAttr = "";
    let lastTouchTrailAttr = "";
    let lastTouchRadiusAttr = "";
    const syncTouchDataAttrs = () => {
      const nextActive = touchState.active ? "true" : "false";
      const nextGlow = (touchState.active ? touchState.opacity * touchState.boost : 0).toFixed(2);
      const nextTrail = String(touchState.trail.length);
      const nextRadius = String(touchRadius);
      if (nextActive !== lastTouchActiveAttr) {
        canvas.dataset.touchActive = nextActive;
        lastTouchActiveAttr = nextActive;
      }
      if (nextGlow !== lastTouchGlowAttr) {
        canvas.dataset.touchGlow = nextGlow;
        lastTouchGlowAttr = nextGlow;
      }
      if (nextTrail !== lastTouchTrailAttr) {
        canvas.dataset.touchTrail = nextTrail;
        lastTouchTrailAttr = nextTrail;
      }
      if (nextRadius !== lastTouchRadiusAttr) {
        canvas.dataset.touchRadius = nextRadius;
        lastTouchRadiusAttr = nextRadius;
      }
    };
    syncTouchDataAttrs();

    type ActiveWaveEntry = {
      state: OverlayWaveState;
      timeline: gsap.core.Timeline;
      haptics: WaveHapticTracker;
    };
    let activeWaves: ActiveWaveEntry[] = [];
    let waveSeq = 0;

    const getWaveStates = (): OverlayWaveState[] => activeWaves.map((entry) => entry.state);
    let lastWaveCountAttr = "";
    let lastWaveTotalAttr = "";
    let lastWaveColoredAttr = "";
    let lastWaveRatioAttr = "";
    let lastWaveFinishedAttr = "";

    const syncWaveDataAttr = () => {
      const nextCount = String(activeWaves.length);
      if (nextCount !== lastWaveCountAttr) {
        canvas.dataset.activeWaves = nextCount;
        lastWaveCountAttr = nextCount;
      }
      const latest = activeWaves.length > 0 ? activeWaves[activeWaves.length - 1] : null;
      const nextTotal = String(latest ? latest.haptics.totalVisibleTiles : 0);
      const nextColored = String(latest ? latest.haptics.coloredTileCount : 0);
      const nextRatio = (latest ? latest.haptics.fillRatio : 0).toFixed(3);
      const nextFinished = latest ? (latest.haptics.hapticsFinished ? "true" : "false") : "true";

      if (nextTotal !== lastWaveTotalAttr) {
        canvas.dataset.waveTotalTiles = nextTotal;
        lastWaveTotalAttr = nextTotal;
      }
      if (nextColored !== lastWaveColoredAttr) {
        canvas.dataset.waveColoredTiles = nextColored;
        lastWaveColoredAttr = nextColored;
      }
      if (nextRatio !== lastWaveRatioAttr) {
        canvas.dataset.waveFillRatio = nextRatio;
        lastWaveRatioAttr = nextRatio;
      }
      if (nextFinished !== lastWaveFinishedAttr) {
        canvas.dataset.waveHapticsFinished = nextFinished;
        lastWaveFinishedAttr = nextFinished;
      }
    };
    syncWaveDataAttr();

    const findLatestFillingWave = (): ActiveWaveEntry | null => {
      for (let i = activeWaves.length - 1; i >= 0; i--) {
        if (!activeWaves[i].haptics.hapticsFinished) {
          return activeWaves[i];
        }
      }
      return null;
    };

    const reportWaveTileProgress = (
      entry: ActiveWaveEntry | null,
      totalVisible: number,
      coloredTiles: number,
    ) => {
      if (!entry || entry.haptics.hapticsFinished) return;
      const step = evaluateWaveHapticStep(
        entry.haptics,
        totalVisible,
        coloredTiles,
        performance.now(),
      );
      syncWaveDataAttr();
      if (step.shouldPulse && hapticsEnabledRef.current && !prefersReducedMotion) {
        fireWaveMilestoneFeedback({
          durationMs: step.durationMs,
          fillRatio: step.fillRatio,
          isComplete: step.isComplete,
          source: entry.state.source,
          enabled: hapticsEnabledRef.current,
          reducedMotion: prefersReducedMotion,
        });
      }
    };

    cancelWaveHapticsRef.current = (onlyNonOneShot = false) => {
      const trackers: WaveHapticTracker[] = [];
      for (let i = 0; i < activeWaves.length; i++) {
        if (!onlyNonOneShot || !activeWaves[i].state.oneShotGrid) {
          trackers.push(activeWaves[i].haptics);
        }
      }
      if (trackers.length > 0) {
        stopWaveHapticFeedback(trackers);
        syncWaveDataAttr();
      } else if (!onlyNonOneShot) {
        stopWaveHapticFeedback();
      }
    };

    // Smooth pointer & scroll tracking via gsap.quickTo (zero React re-renders)
    const setPointerX = gsap.quickTo(pointer, "x", { duration: 0.34, ease: "power3.out" });
    const setPointerY = gsap.quickTo(pointer, "y", { duration: 0.34, ease: "power3.out" });
    const setPointerActive = gsap.quickTo(pointer, "active", { duration: 0.52, ease: "power2.out" });
    const setScrollY = gsap.quickTo(scrollMotion, "y", { duration: 0.48, ease: "power2.out" });
    const setScrollVel = gsap.quickTo(scrollMotion, "velocity", {
      duration: 0.55,
      ease: "power3.out",
    });

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      touchRadius = computeTouchSpotlightRadius(width);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      gridGeo = buildModularGrid(width, height);
      isoGeo = buildIsometricMesh(width, height);
      constellationGeo = buildConstellation(width, height);
      radialGeo = buildRadialCrosshairs(width, height);
      idleSystem.sparks.length = 0;
      syncTouchDataAttrs();
    };

    resizeCanvas();

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeCanvas();
        if (prefersReducedMotion && overlayRef.current !== "none") {
          drawFrame(0.016, 0, false);
        }
      }, 150);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || isCoarsePointer || overlayRef.current === "none") return;
      const moved = Math.hypot(e.clientX - lastRawPointerX, e.clientY - lastRawPointerY);
      if (moved < 1.5 && lastRawPointerX > -9000) return;
      lastRawPointerX = e.clientX;
      lastRawPointerY = e.clientY;
      lastActivityTime = performance.now();
      setPointerX(e.clientX);
      setPointerY(e.clientY);
      setPointerActive(1);
    };

    const onPointerLeave = () => {
      setPointerActive(0);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (overlayRef.current === "none" || prefersReducedMotion) return;
      const touch = e.touches[0];
      if (!touch) return;
      lastActivityTime = performance.now();
      setPointerActive(0);
      handleTouchStart(touchState, touch.clientX, touch.clientY);
      syncTouchDataAttrs();
    };

    const onTouchMove = (e: TouchEvent) => {
      if (overlayRef.current === "none" || prefersReducedMotion) return;
      const touch = e.touches[0];
      if (!touch) return;
      lastActivityTime = performance.now();
      handleTouchMove(touchState, touch.clientX, touch.clientY);
      syncTouchDataAttrs();
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (overlayRef.current === "none" || prefersReducedMotion) return;
      if (e.touches.length === 0) {
        lastActivityTime = performance.now();
        handleTouchEnd(touchState);
      } else {
        const remaining = e.touches[0];
        handleTouchMove(touchState, remaining.clientX, remaining.clientY);
      }
      syncTouchDataAttrs();
    };

    const onTouchCancel = () => {
      if (overlayRef.current === "none" || prefersReducedMotion) return;
      handleTouchEnd(touchState);
      syncTouchDataAttrs();
    };

    let lastRawScrollY = window.scrollY;
    let lastScrollTime = performance.now();
    const onScroll = () => {
      if (overlayRef.current === "none") return;
      const now = performance.now();
      const currentY = window.scrollY;
      const dt = Math.max(12, now - lastScrollTime);
      const rawVel = Math.max(-45, Math.min(45, ((currentY - lastRawScrollY) / dt) * 16));
      if (Math.abs(currentY - lastRawScrollY) >= 1) {
        lastActivityTime = now;
      }
      lastRawScrollY = currentY;
      lastScrollTime = now;

      setScrollY(currentY);
      setScrollVel(rawVel);
    };

    const onWheel = () => {
      if (overlayRef.current === "none") return;
      lastActivityTime = performance.now();
    };

    // --- Preset Renderers (Zero shadowBlur, layered alpha strokes for 60fps) ---

    const drawModularGrid = (
      dt: number,
      isIdle: boolean,
      waves: readonly OverlayWaveState[],
      oneShotAlpha?: number,
    ) => {
      const pal = paletteRef.current;
      const { cells, cellSize, totalHeight } = gridGeo;
      const isOneShot = oneShotAlpha !== undefined;
      const driftY = isOneShot
        ? 0
        : wrapOffset(scrollMotion.y * 0.14 + scrollMotion.velocity * 0.4, cellSize * 2);
      const radius = Math.min(285, Math.max(200, width * 0.19));

      // Collect visible cell indices for smooth ambient idle glow spawning
      const visibleIndices: number[] = [];
      if (!isOneShot) {
        for (let i = 0; i < cells.length; i++) {
          const cell = cells[i];
          let y = cell.y - driftY;
          if (y + cell.h < -cellSize) y += totalHeight;
          if (y + cell.h >= 12 && y <= height - 12 && cell.x + cell.w >= 12 && cell.x <= width - 12) {
            visibleIndices.push(i);
          }
        }
        stepIdleGlowSystem(
          idleSystem,
          dt,
          isIdle && !prefersReducedMotion,
          visibleIndices,
          OVERLAY_IDLE_CONFIGS.grid,
        );
      }
      const idleMap = isOneShot ? null : buildIdleIntensityMap(idleSystem);

      // Subtle warm/accent radial pool under active pointer or fingertip (no shadowBlur)
      if (!isOneShot && pointer.active > 0.02) {
        const glowGrad = ctx.createRadialGradient(
          pointer.x,
          pointer.y,
          8,
          pointer.x,
          pointer.y,
          radius * 1.15,
        );
        const haloAlpha = (pal.isDark ? 0.11 : 0.065) * pointer.active;
        glowGrad.addColorStop(0, rgba(pal.accents[1], haloAlpha));
        glowGrad.addColorStop(0.45, rgba(pal.accents[0], haloAlpha * 0.55));
        glowGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glowGrad;
        ctx.fillRect(
          pointer.x - radius * 1.2,
          pointer.y - radius * 1.2,
          radius * 2.4,
          radius * 2.4,
        );
      }

      if (!isOneShot && touchState.active && touchState.opacity > 0.02) {
        const touchStrength = touchState.opacity * touchState.boost;
        const touchGrad = ctx.createRadialGradient(
          touchState.x,
          touchState.y,
          6,
          touchState.x,
          touchState.y,
          touchRadius * 1.15,
        );
        const haloAlpha = (pal.isDark ? 0.135 : 0.082) * touchStrength;
        touchGrad.addColorStop(0, rgba(pal.accents[1], haloAlpha));
        touchGrad.addColorStop(0.48, rgba(pal.accents[0], haloAlpha * 0.58));
        touchGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = touchGrad;
        ctx.fillRect(
          touchState.x - touchRadius * 1.2,
          touchState.y - touchRadius * 1.2,
          touchRadius * 2.4,
          touchRadius * 2.4,
        );
      }

      // Pass 1: Batched resting architectural grid hairlines (0.05–0.07 dark / subtle light)
      const baseLineScale = isOneShot ? oneShotAlpha : 1;
      if (baseLineScale > 0.005) {
        ctx.beginPath();
        for (let i = 0; i < cells.length; i++) {
          const cell = cells[i];
          let y = cell.y - driftY;
          if (y + cell.h < -cellSize) y += totalHeight;
          if (y > height + cellSize) continue;
          ctx.rect(cell.x + 0.5, y + 0.5, cell.w, cell.h);
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle = rgba(
          pal.isDark ? pal.ink : pal.line,
          (pal.isDark ? 0.055 : 0.42) * baseLineScale,
        );
        ctx.stroke();
      }

      // Pass 2: Cursor / Touch proximity + smooth idle tile glows + diagonal signature wave cascade
      const hasWaves = waves.length > 0;
      const hasTouch = !isOneShot && touchState.active;
      const fillingEntry = hasWaves ? findLatestFillingWave() : null;
      let waveVisibleTotal = 0;
      let waveColoredCount = 0;
      let maxIdleGlow = 0;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        let y = cell.y - driftY;
        if (y + cell.h < -cellSize) y += totalHeight;
        if (y > height + cellSize) continue;

        const cx = cell.x + cell.w * 0.5;
        const cy = y + cell.h * 0.5;

        if (
          fillingEntry &&
          y + cell.h > 0 &&
          y < height &&
          cell.x + cell.w > 0 &&
          cell.x < width
        ) {
          waveVisibleTotal += 1;
          if (evaluateWaveInfluence(cx, cy, fillingEntry.state).fill >= 0.08) {
            waveColoredCount += 1;
          }
        }

        let cursorEnergy = 0;
        let idleEnergy = 0;
        if (!isOneShot) {
          let pointerTarget = 0;
          if (pointer.active > 0.01) {
            pointerTarget =
              computeProximityFalloff(cx - pointer.x, cy - pointer.y, radius) * pointer.active;
          }
          const touchEnergy = hasTouch
            ? sampleTouchSpotlightEnergy(touchState, cx, cy, touchRadius)
            : 0;
          const target = Math.max(pointerTarget, Math.min(1, touchEnergy));
          cell.energy = stepCellEnergy(cell.energy, target, dt);
          const touchFloor = touchEnergy * (touchState.boost > 1.02 ? 0.92 : 0.72);
          cursorEnergy = Math.min(1.15, Math.max(cell.energy, touchFloor));
          idleEnergy = idleMap?.get(i)?.intensity ?? 0;
          if (idleEnergy > maxIdleGlow) maxIdleGlow = idleEnergy;
        }

        const wave = hasWaves
          ? sampleActiveWaves(cx, cy, waves)
          : { fill: 0, crest: 0, oneShotAlpha: 0 };

        const ambientOrCursor = Math.max(cursorEnergy, idleEnergy);
        const e = Math.max(ambientOrCursor, wave.fill);
        if (e < 0.01 && wave.crest < 0.01) continue;

        const accent = pal.accents[cell.accentIndex];
        const crestAccent = pal.accents[(cell.accentIndex + 1) % 3];

        // Lush translucent interior fill
        const hoverFill = ambientOrCursor * (pal.isDark ? 0.21 : 0.135);
        const waveFill =
          wave.fill * (pal.isDark ? 0.185 : 0.145) + wave.crest * (pal.isDark ? 0.045 : 0.035);
        const fillAlpha = Math.min(0.26, Math.max(hoverFill, waveFill));
        ctx.fillStyle = rgba(accent, fillAlpha);
        ctx.fillRect(cell.x + 1, y + 1, cell.w - 1, cell.h - 1);

        // Soft inner backlit bloom for idle glowing tiles
        if (idleEnergy > 0.08) {
          const bloomR = Math.max(cell.w, cell.h) * 0.75;
          const cellGlow = ctx.createRadialGradient(cx, cy, 2, cx, cy, bloomR);
          cellGlow.addColorStop(0, rgba(accent, idleEnergy * (pal.isDark ? 0.22 : 0.14)));
          cellGlow.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = cellGlow;
          ctx.fillRect(cell.x + 1, y + 1, cell.w - 1, cell.h - 1);
        }

        // Soft outer luminous halo stroke (layered alpha — zero shadowBlur cost)
        ctx.lineWidth = 3.8 + wave.crest * 1.4;
        ctx.strokeStyle = rgba(
          wave.crest > 0.35 ? crestAccent : accent,
          Math.min(0.32, e * (pal.isDark ? 0.24 : 0.16) + wave.crest * 0.1),
        );
        ctx.strokeRect(cell.x + 0.5, y + 0.5, cell.w, cell.h);

        // Crisp illuminated architectural border
        const borderAlpha = Math.min(
          0.84,
          0.1 + e * (pal.isDark ? 0.72 : 0.58) + wave.crest * 0.16,
        );
        ctx.lineWidth = 1.25 + wave.crest * 0.45;
        ctx.strokeStyle = rgba(accent, borderAlpha);
        ctx.strokeRect(cell.x + 0.5, y + 0.5, cell.w, cell.h);

        // Subtle vertex highlight ticks on strongly illuminated cells
        if (e > 0.38) {
          const tick = 5.5;
          const tickAlpha = Math.min(0.92, (e - 0.38) * 1.2 + wave.crest * 0.25);
          ctx.fillStyle = rgba(accent, tickAlpha);
          ctx.fillRect(cell.x - 0.5, y - 0.5, tick, 1.5);
          ctx.fillRect(cell.x - 0.5, y - 0.5, 1.5, tick);
        }
      }

      if (fillingEntry) {
        reportWaveTileProgress(fillingEntry, waveVisibleTotal, waveColoredCount);
      }

      if (!isOneShot) {
        syncIdleDataAttrs(isIdle, idleSystem.sparks.length, maxIdleGlow);
      }
    };

    const drawIsometricMesh = (dt: number, isIdle: boolean, waves: readonly OverlayWaveState[]) => {
      const pal = paletteRef.current;
      const { diamonds, tileH, totalHeight } = isoGeo;
      const driftY = wrapOffset(scrollMotion.y * 0.16 + scrollMotion.velocity * 0.5, tileH);
      const radius = Math.min(265, Math.max(185, width * 0.18));
      const hasWaves = waves.length > 0;

      const visibleIndices: number[] = [];
      for (let i = 0; i < diamonds.length; i++) {
        const d = diamonds[i];
        let cy = d.cy - driftY;
        if (cy + d.halfH < -tileH) cy += totalHeight;
        if (cy + d.halfH >= 12 && cy - d.halfH <= height - 12 && d.cx >= 0 && d.cx <= width) {
          visibleIndices.push(i);
        }
      }
      stepIdleGlowSystem(
        idleSystem,
        dt,
        isIdle && !prefersReducedMotion,
        visibleIndices,
        OVERLAY_IDLE_CONFIGS.isometric,
      );
      const idleMap = buildIdleIntensityMap(idleSystem);

      if (touchState.active && touchState.opacity > 0.02) {
        const touchStrength = touchState.opacity * touchState.boost;
        const touchGrad = ctx.createRadialGradient(
          touchState.x,
          touchState.y,
          6,
          touchState.x,
          touchState.y,
          touchRadius * 1.12,
        );
        const haloAlpha = (pal.isDark ? 0.125 : 0.075) * touchStrength;
        touchGrad.addColorStop(0, rgba(pal.accents[0], haloAlpha));
        touchGrad.addColorStop(0.5, rgba(pal.accents[2], haloAlpha * 0.55));
        touchGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = touchGrad;
        ctx.fillRect(
          touchState.x - touchRadius * 1.15,
          touchState.y - touchRadius * 1.15,
          touchRadius * 2.3,
          touchRadius * 2.3,
        );
      }

      // Pass 1: Resting isometric wireframe hairlines
      ctx.beginPath();
      for (let i = 0; i < diamonds.length; i++) {
        const d = diamonds[i];
        let cy = d.cy - driftY;
        if (cy + d.halfH < -tileH) cy += totalHeight;
        if (cy - d.halfH > height + tileH) continue;

        ctx.moveTo(d.cx, cy - d.halfH);
        ctx.lineTo(d.cx + d.halfW, cy);
        ctx.lineTo(d.cx, cy + d.halfH);
        ctx.lineTo(d.cx - d.halfW, cy);
        ctx.closePath();

        if (d.hasSpine) {
          ctx.moveTo(d.cx, cy - d.halfH);
          ctx.lineTo(d.cx, cy + d.halfH);
        }
      }
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(pal.isDark ? pal.ink : pal.line, pal.isDark ? 0.055 : 0.36);
      ctx.stroke();

      // Pass 2: Highlighted isometric facets & edges near cursor / touch + smooth idle glows + wave cascade
      let maxIdleGlow = 0;
      const hasTouch = touchState.active;
      const fillingEntry = hasWaves ? findLatestFillingWave() : null;
      let waveVisibleTotal = 0;
      let waveColoredCount = 0;
      for (let i = 0; i < diamonds.length; i++) {
        const d = diamonds[i];
        let cy = d.cy - driftY;
        if (cy + d.halfH < -tileH) cy += totalHeight;
        if (cy - d.halfH > height + tileH) continue;

        if (
          fillingEntry &&
          cy >= 0 &&
          cy <= height &&
          d.cx >= 0 &&
          d.cx <= width
        ) {
          waveVisibleTotal += 1;
          if (evaluateWaveInfluence(d.cx, cy, fillingEntry.state).fill >= 0.08) {
            waveColoredCount += 1;
          }
        }

        const pointerTarget =
          pointer.active > 0.01
            ? computeProximityFalloff(d.cx - pointer.x, cy - pointer.y, radius) * pointer.active
            : 0;
        const touchEnergy = hasTouch
          ? sampleTouchSpotlightEnergy(touchState, d.cx, cy, touchRadius)
          : 0;
        const target = Math.max(pointerTarget, Math.min(1, touchEnergy));
        d.energy = stepCellEnergy(d.energy, target, dt);

        const activeDiamondEnergy = Math.min(
          1.15,
          Math.max(d.energy, touchEnergy * (touchState.boost > 1.02 ? 0.92 : 0.72)),
        );

        const idleEnergy = idleMap.get(i)?.intensity ?? 0;
        if (idleEnergy > maxIdleGlow) maxIdleGlow = idleEnergy;

        const wave = hasWaves
          ? sampleActiveWaves(d.cx, cy, waves)
          : { fill: 0, crest: 0, oneShotAlpha: 0 };
        const ambientOrCursor = Math.max(activeDiamondEnergy, idleEnergy);
        const e = Math.max(ambientOrCursor, wave.fill);
        if (e < 0.012 && wave.crest < 0.012) continue;

        const accent = pal.accents[d.accentIndex];

        ctx.beginPath();
        ctx.moveTo(d.cx, cy - d.halfH);
        ctx.lineTo(d.cx + d.halfW, cy);
        ctx.lineTo(d.cx, cy + d.halfH);
        ctx.lineTo(d.cx - d.halfW, cy);
        ctx.closePath();

        const fillAlpha = Math.min(
          0.25,
          Math.max(
            ambientOrCursor * (pal.isDark ? 0.195 : 0.125),
            wave.fill * (pal.isDark ? 0.175 : 0.135) + wave.crest * 0.04,
          ),
        );
        ctx.fillStyle = rgba(accent, fillAlpha);
        ctx.fill();

        ctx.lineWidth = 3.6 + wave.crest * 1.2;
        ctx.strokeStyle = rgba(accent, Math.min(0.3, e * (pal.isDark ? 0.22 : 0.15) + wave.crest * 0.08));
        ctx.stroke();

        ctx.lineWidth = 1.25 + wave.crest * 0.4;
        ctx.strokeStyle = rgba(
          accent,
          Math.min(0.82, 0.1 + e * (pal.isDark ? 0.7 : 0.56) + wave.crest * 0.15),
        );
        ctx.stroke();

        if (d.hasSpine && Math.max(wave.fill, idleEnergy, activeDiamondEnergy * 0.7) > 0.14) {
          ctx.beginPath();
          ctx.moveTo(d.cx, cy - d.halfH);
          ctx.lineTo(d.cx, cy + d.halfH);
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = rgba(
            accent,
            Math.min(0.65, Math.max(wave.fill, idleEnergy, activeDiamondEnergy * 0.7) * 0.52),
          );
          ctx.stroke();
        }
      }

      if (fillingEntry) {
        reportWaveTileProgress(fillingEntry, waveVisibleTotal, waveColoredCount);
      }

      syncIdleDataAttrs(isIdle, idleSystem.sparks.length, maxIdleGlow);
    };

    const drawConstellation = (dt: number, isIdle: boolean, waves: readonly OverlayWaveState[]) => {
      const pal = paletteRef.current;
      const { nodes, linkDistance } = constellationGeo;
      const linkSq = linkDistance * linkDistance;
      const radius = Math.min(280, Math.max(200, width * 0.2));
      const scrollShiftY = scrollMotion.velocity * 0.12;
      const hasWaves = waves.length > 0;

      const nodeWaveFill = new Float32Array(nodes.length);
      const nodeWaveCrest = new Float32Array(nodes.length);
      const nodeTouchFloor = new Float32Array(nodes.length);
      const visibleIndices: number[] = [];
      const hasTouch = touchState.active;

      if (hasTouch && touchState.opacity > 0.02) {
        const touchGrad = ctx.createRadialGradient(
          touchState.x,
          touchState.y,
          6,
          touchState.x,
          touchState.y,
          touchRadius * 1.05,
        );
        const haloAlpha = (pal.isDark ? 0.11 : 0.065) * touchState.opacity * touchState.boost;
        touchGrad.addColorStop(0, rgba(pal.accents[0], haloAlpha));
        touchGrad.addColorStop(0.55, rgba(pal.accents[1], haloAlpha * 0.5));
        touchGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = touchGrad;
        ctx.fillRect(
          touchState.x - touchRadius * 1.1,
          touchState.y - touchRadius * 1.1,
          touchRadius * 2.2,
          touchRadius * 2.2,
        );
      }

      const fillingEntry = hasWaves ? findLatestFillingWave() : null;
      let waveVisibleTotal = 0;
      let waveColoredCount = 0;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!prefersReducedMotion) {
          n.x += n.vx * (dt * 60);
          n.y += (n.vy - scrollShiftY * 0.05) * (dt * 60);
          if (n.x < -20) n.x = width + 20;
          if (n.x > width + 20) n.x = -20;
          if (n.y < -20) n.y = height + 20;
          if (n.y > height + 20) n.y = -20;
        }
        if (n.x >= 20 && n.x <= width - 20 && n.y >= 20 && n.y <= height - 20) {
          visibleIndices.push(i);
        }
        if (fillingEntry && n.x >= 0 && n.x <= width && n.y >= 0 && n.y <= height) {
          waveVisibleTotal += 1;
          if (evaluateWaveInfluence(n.x, n.y, fillingEntry.state).fill >= 0.08) {
            waveColoredCount += 1;
          }
        }
        const pointerTarget =
          pointer.active > 0.01
            ? computeProximityFalloff(n.x - pointer.x, n.y - pointer.y, radius) * pointer.active
            : 0;
        const touchEnergy = hasTouch
          ? sampleTouchSpotlightEnergy(touchState, n.x, n.y, touchRadius)
          : 0;
        const target = Math.max(pointerTarget, Math.min(1, touchEnergy));
        n.energy = stepCellEnergy(n.energy, target, dt);
        nodeTouchFloor[i] = Math.min(
          1.15,
          Math.max(n.energy, touchEnergy * (touchState.boost > 1.02 ? 0.92 : 0.72)),
        );

        if (hasWaves) {
          const sample = sampleActiveWaves(n.x, n.y, waves);
          nodeWaveFill[i] = sample.fill;
          nodeWaveCrest[i] = sample.crest;
        }
      }

      if (fillingEntry) {
        reportWaveTileProgress(fillingEntry, waveVisibleTotal, waveColoredCount);
      }

      stepIdleGlowSystem(
        idleSystem,
        dt,
        isIdle && !prefersReducedMotion,
        visibleIndices,
        OVERLAY_IDLE_CONFIGS.constellation,
      );
      const idleMap = buildIdleIntensityMap(idleSystem);

      let maxIdleGlow = 0;
      const nodeIdle = new Float32Array(nodes.length);
      for (let i = 0; i < nodes.length; i++) {
        const glow = idleMap.get(i)?.intensity ?? 0;
        nodeIdle[i] = glow;
        if (glow > maxIdleGlow) maxIdleGlow = glow;
      }

      // Draw resting & wave/cursor/touch/idle illuminated triangulation edges
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const aEnergy = Math.max(nodeTouchFloor[i], nodeIdle[i], nodeWaveFill[i]);
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > linkSq) continue;

          const proxFactor = 1 - Math.sqrt(distSq) / linkDistance;
          const bEnergy = Math.max(nodeTouchFloor[j], nodeIdle[j], nodeWaveFill[j]);
          const pairEnergy = Math.max(aEnergy, bEnergy);
          const pairCrest = Math.max(nodeWaveCrest[i], nodeWaveCrest[j]);

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);

          if (pairEnergy > 0.04) {
            const accent = pal.accents[aEnergy >= bEnergy ? a.accentIndex : b.accentIndex];
            ctx.lineWidth = 1.15 + pairCrest * 0.7;
            ctx.strokeStyle = rgba(
              accent,
              Math.min(
                0.76,
                proxFactor * (0.1 + pairEnergy * (pal.isDark ? 0.62 : 0.48) + pairCrest * 0.2),
              ),
            );
          } else {
            ctx.lineWidth = 0.9;
            ctx.strokeStyle = rgba(
              pal.isDark ? pal.ink : pal.line,
              proxFactor * (pal.isDark ? 0.065 : 0.28),
            );
          }
          ctx.stroke();
        }
      }

      // Draw vertices + idle/wave bloom rings + subtle cursor/touch vector links
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const accent = pal.accents[n.accentIndex];
        const touchNodeEnergy = nodeTouchFloor[i];
        const e = Math.max(touchNodeEnergy, nodeIdle[i], nodeWaveFill[i]);
        const crest = nodeWaveCrest[i];

        if (n.energy > 0.12 && pointer.active > 0.05) {
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.lineWidth = 0.85;
          ctx.strokeStyle = rgba(accent, n.energy * (pal.isDark ? 0.28 : 0.2));
          ctx.stroke();
        }

        if (hasTouch && touchState.opacity > 0.05 && touchNodeEnergy > 0.14) {
          const distTouch = Math.hypot(n.x - touchState.x, n.y - touchState.y);
          if (distTouch <= touchRadius) {
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(touchState.x, touchState.y);
            ctx.lineWidth = 0.95;
            ctx.strokeStyle = rgba(
              accent,
              Math.min(0.42, touchNodeEnergy * touchState.opacity * (pal.isDark ? 0.34 : 0.24)),
            );
            ctx.stroke();
          }
        }

        if (e > 0.04) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 9.5 * e + crest * 4, 0, Math.PI * 2);
          ctx.fillStyle = rgba(accent, Math.min(0.32, e * 0.24 + crest * 0.12));
          ctx.fill();

          if (nodeIdle[i] > 0.12) {
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.radius + 4.5 * nodeIdle[i], 0, Math.PI * 2);
            ctx.strokeStyle = rgba(accent, Math.min(0.72, nodeIdle[i] * 0.62));
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + e * 2.0 + crest * 0.9, 0, Math.PI * 2);
        ctx.fillStyle =
          e > 0.04
            ? rgba(accent, Math.min(0.98, 0.34 + e * 0.66))
            : rgba(pal.isDark ? pal.ink : pal.line, pal.isDark ? 0.14 : 0.42);
        ctx.fill();
      }

      syncIdleDataAttrs(isIdle, idleSystem.sparks.length, maxIdleGlow);
    };

    const drawRadialCrosshairs = (
      dt: number,
      elapsed: number,
      isIdle: boolean,
      waves: readonly OverlayWaveState[],
    ) => {
      const pal = paletteRef.current;
      const { centerX, centerY, rings } = radialGeo;
      const scrollAngle = scrollMotion.y * 0.00055 + scrollMotion.velocity * 0.0025;
      const pointerDistFromCenter = Math.hypot(pointer.x - centerX, pointer.y - centerY);
      const pointerAngle = Math.atan2(pointer.y - centerY, pointer.x - centerX);
      const hasTouch = touchState.active && (touchState.opacity > 0.01 || touchState.trail.length > 0);
      const touchDistFromCenter = hasTouch
        ? Math.hypot(touchState.x - centerX, touchState.y - centerY)
        : 0;
      const touchAngle = hasTouch ? Math.atan2(touchState.y - centerY, touchState.x - centerX) : 0;
      const hasWaves = waves.length > 0;
      const pointerRadialPool = Math.min(260, Math.max(180, width * 0.18));

      const ringCandidates = Array.from({ length: rings.length }, (_, idx) => idx);
      stepIdleGlowSystem(
        idleSystem,
        dt,
        isIdle && !prefersReducedMotion,
        ringCandidates,
        OVERLAY_IDLE_CONFIGS.radial,
      );
      const idleMap = buildIdleIntensityMap(idleSystem);

      if (hasTouch && touchState.opacity > 0.02) {
        const touchGrad = ctx.createRadialGradient(
          touchState.x,
          touchState.y,
          6,
          touchState.x,
          touchState.y,
          touchRadius * 1.1,
        );
        const haloAlpha = (pal.isDark ? 0.115 : 0.065) * touchState.opacity * touchState.boost;
        touchGrad.addColorStop(0, rgba(pal.accents[0], haloAlpha));
        touchGrad.addColorStop(0.55, rgba(pal.accents[1], haloAlpha * 0.5));
        touchGrad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = touchGrad;
        ctx.fillRect(
          touchState.x - touchRadius * 1.15,
          touchState.y - touchRadius * 1.15,
          touchRadius * 2.3,
          touchRadius * 2.3,
        );
      }

      // Subtle architectural crosshair axes
      ctx.beginPath();
      ctx.moveTo(0, centerY + 0.5);
      ctx.lineTo(width, centerY + 0.5);
      ctx.moveTo(centerX + 0.5, 0);
      ctx.lineTo(centerX + 0.5, height);
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(pal.isDark ? pal.ink : pal.line, pal.isDark ? 0.045 : 0.28);
      ctx.stroke();

      // Blueprint crosshair (+) lattice that pulses with diagonal waves, mouse hover, or touch swipe
      const fillingEntry = hasWaves ? findLatestFillingWave() : null;
      let waveVisibleTotal = 0;
      let waveColoredCount = 0;
      if (hasWaves || pointer.active > 0.02 || hasTouch) {
        const spacing = width < 640 ? 92 : 120;
        const arm = 7;
        for (let gy = spacing * 0.5; gy < height; gy += spacing) {
          for (let gx = spacing * 0.5; gx < width; gx += spacing) {
            if (fillingEntry) {
              waveVisibleTotal += 1;
              if (evaluateWaveInfluence(gx, gy, fillingEntry.state).fill >= 0.08) {
                waveColoredCount += 1;
              }
            }
            const waveSample = hasWaves
              ? sampleActiveWaves(gx, gy, waves)
              : { fill: 0, crest: 0, oneShotAlpha: 0 };
            const pointerGlow =
              pointer.active > 0.02
                ? computeProximityFalloff(gx - pointer.x, gy - pointer.y, pointerRadialPool) *
                  pointer.active
                : 0;
            const touchGlow = hasTouch
              ? sampleTouchSpotlightEnergy(touchState, gx, gy, touchRadius)
              : 0;
            const localFill = Math.max(waveSample.fill, pointerGlow * 0.85, Math.min(1, touchGlow));
            if (localFill < 0.03) continue;

            const accent = pal.accents[Math.abs(Math.round(gx + gy)) % 3];
            const flareArm = arm + waveSample.crest * 5 + Math.max(pointerGlow, touchGlow) * 3.5;
            ctx.beginPath();
            ctx.moveTo(gx - flareArm, gy);
            ctx.lineTo(gx + flareArm, gy);
            ctx.moveTo(gx, gy - flareArm);
            ctx.lineTo(gx, gy + flareArm);
            ctx.lineWidth = 1.2 + waveSample.crest * 0.8 + Math.min(0.6, touchGlow * 0.45);
            ctx.strokeStyle = rgba(
              accent,
              Math.min(
                0.82,
                localFill * (pal.isDark ? 0.62 : 0.5) + waveSample.crest * 0.22,
              ),
            );
            ctx.stroke();
          }
        }
      }
      if (fillingEntry) {
        reportWaveTileProgress(fillingEntry, waveVisibleTotal, waveColoredCount);
      }

      let maxIdleGlow = 0;
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];
        const rotation =
          ring.arcOffset +
          scrollAngle * ring.speedFactor +
          (prefersReducedMotion ? 0 : elapsed * 0.03 * ring.speedFactor);
        const accent = pal.accents[ring.accentIndex];

        // Proximity glow when cursor or fingertip + trail hovers near this ring's radius
        const ringDelta = Math.abs(pointerDistFromCenter - ring.radius);
        const pointerRingEnergy =
          pointer.active > 0.02 ? Math.max(0, 1 - ringDelta / 92) * pointer.active : 0;

        let touchRingEnergy = 0;
        if (hasTouch) {
          if (touchState.opacity > 0.01) {
            const touchRingDelta = Math.abs(touchDistFromCenter - ring.radius);
            touchRingEnergy = Math.max(
              touchRingEnergy,
              Math.max(0, 1 - touchRingDelta / 115) * touchState.opacity * touchState.boost,
            );
          }
          const fadeScale = touchState.touching ? 1 : Math.max(0.25, touchState.opacity);
          for (let tIdx = 0; tIdx < touchState.trail.length; tIdx++) {
            const pt = touchState.trail[tIdx];
            const rem = Math.max(0, 1 - pt.age / pt.life);
            const ptDist = Math.hypot(pt.x - centerX, pt.y - centerY);
            const ptDelta = Math.abs(ptDist - ring.radius);
            const wake = Math.max(0, 1 - ptDelta / 98) * rem * rem * 0.72 * fadeScale;
            if (wake > touchRingEnergy) touchRingEnergy = wake;
          }
        }
        const cursorRingEnergy = Math.min(1.1, Math.max(pointerRingEnergy, touchRingEnergy));

        // Smooth ambient idle glow when static
        const idleSpark = idleMap.get(i);
        const idleRingEnergy = idleSpark?.intensity ?? 0;
        if (idleRingEnergy > maxIdleGlow) maxIdleGlow = idleRingEnergy;

        // Sample wave along ring's upper-left-to-lower-right diagonal chord
        let waveRingFill = 0;
        let waveRingCrest = 0;
        if (hasWaves) {
          const topSample = sampleActiveWaves(
            centerX - ring.radius * 0.707,
            centerY - ring.radius * 0.707,
            waves,
          );
          const botSample = sampleActiveWaves(
            centerX + ring.radius * 0.707,
            centerY + ring.radius * 0.707,
            waves,
          );
          waveRingFill = Math.max(topSample.fill, botSample.fill);
          waveRingCrest = Math.max(topSample.crest, botSample.crest);
        }
        const ringEnergy = Math.max(cursorRingEnergy, idleRingEnergy, waveRingFill);

        // Full base hairline ring
        ctx.save();
        ctx.setLineDash(ring.dash);
        ctx.beginPath();
        ctx.arc(centerX, centerY, ring.radius, 0, Math.PI * 2);
        ctx.lineWidth = 1 + waveRingCrest * 0.8 + idleRingEnergy * 0.45;
        ctx.strokeStyle =
          ringEnergy > 0.04
            ? rgba(
                accent,
                Math.min(0.72, 0.08 + ringEnergy * (pal.isDark ? 0.52 : 0.4) + waveRingCrest * 0.15),
              )
            : rgba(pal.isDark ? pal.ink : pal.line, pal.isDark ? 0.055 : 0.32);
        ctx.stroke();
        ctx.restore();

        // Rotating accent arc segment
        ctx.beginPath();
        ctx.arc(centerX, centerY, ring.radius, rotation, rotation + ring.arcSpan);
        ctx.lineWidth = ringEnergy > 0.1 ? 2.4 : 1.2;
        ctx.strokeStyle = rgba(
          accent,
          Math.min(0.82, (pal.isDark ? 0.14 : 0.18) + ringEnergy * (pal.isDark ? 0.56 : 0.42)),
        );
        ctx.stroke();

        // Coordinate degree ticks
        ctx.beginPath();
        for (let t = 0; t < ring.tickCount; t++) {
          const theta = rotation + (t / ring.tickCount) * Math.PI * 2;
          const isMajor = t % 6 === 0;
          const inner = ring.radius - (isMajor ? 6 : 3);
          const outer = ring.radius + (isMajor ? 2 : 0);
          ctx.moveTo(centerX + Math.cos(theta) * inner, centerY + Math.sin(theta) * inner);
          ctx.lineTo(centerX + Math.cos(theta) * outer, centerY + Math.sin(theta) * outer);
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle =
          ringEnergy > 0.1
            ? rgba(accent, Math.min(0.75, 0.16 + ringEnergy * 0.52))
            : rgba(pal.isDark ? pal.ink : pal.line, pal.isDark ? 0.05 : 0.24);
        ctx.stroke();

        // Smooth ambient idle orbital arc + crosshair flare on glowing radial rings
        if (idleSpark && idleRingEnergy > 0.02) {
          const sweepAngle = idleSpark.angle + elapsed * 0.16 * ring.speedFactor;
          const halfSpan = 0.34 + idleRingEnergy * 0.44;

          ctx.beginPath();
          ctx.arc(centerX, centerY, ring.radius, sweepAngle - halfSpan, sweepAngle + halfSpan);
          ctx.lineWidth = 6.0;
          ctx.strokeStyle = rgba(accent, idleRingEnergy * (pal.isDark ? 0.26 : 0.18));
          ctx.stroke();
          ctx.lineWidth = 2.0;
          ctx.strokeStyle = rgba(accent, idleRingEnergy * (pal.isDark ? 0.86 : 0.68));
          ctx.stroke();

          // Focal crosshair (+) node & soft circular bloom riding the illuminated arc
          const fx = centerX + Math.cos(sweepAngle) * ring.radius;
          const fy = centerY + Math.sin(sweepAngle) * ring.radius;
          ctx.beginPath();
          ctx.arc(fx, fy, 4 + idleRingEnergy * 9, 0, Math.PI * 2);
          ctx.fillStyle = rgba(accent, idleRingEnergy * (pal.isDark ? 0.28 : 0.2));
          ctx.fill();

          const arm = 6 + idleRingEnergy * 5;
          ctx.beginPath();
          ctx.moveTo(fx - arm, fy);
          ctx.lineTo(fx + arm, fy);
          ctx.moveTo(fx, fy - arm);
          ctx.lineTo(fx, fy + arm);
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = rgba(accent, idleRingEnergy * (pal.isDark ? 0.92 : 0.72));
          ctx.stroke();
        }

        // Cursor-aligned glowing arc indicator
        if (pointerRingEnergy > 0.1) {
          ctx.beginPath();
          ctx.arc(centerX, centerY, ring.radius, pointerAngle - 0.24, pointerAngle + 0.24);
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = rgba(accent, pointerRingEnergy * 0.22);
          ctx.stroke();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = rgba(accent, pointerRingEnergy * 0.72);
          ctx.stroke();
        }

        // Touch-aligned glowing arc indicator
        if (touchRingEnergy > 0.08 && touchState.opacity > 0.02) {
          ctx.beginPath();
          ctx.arc(centerX, centerY, ring.radius, touchAngle - 0.28, touchAngle + 0.28);
          ctx.lineWidth = 4.2;
          ctx.strokeStyle = rgba(accent, Math.min(0.28, touchRingEnergy * 0.24));
          ctx.stroke();
          ctx.lineWidth = 1.65;
          ctx.strokeStyle = rgba(accent, Math.min(0.84, touchRingEnergy * 0.78));
          ctx.stroke();
        }
      }

      syncIdleDataAttrs(isIdle, idleSystem.sparks.length, maxIdleGlow);
    };

    const drawFrame = (dt: number, elapsed: number, isIdle: boolean) => {
      ctx.clearRect(0, 0, width, height);
      const activeOverlay = overlayRef.current;
      const waves = getWaveStates();

      if (activeOverlay !== lastIdleOverlay) {
        idleSystem.sparks.length = 0;
        lastIdleOverlay = activeOverlay;
      }

      if (activeOverlay === "none") {
        resetTouchSpotlight(touchState);
        syncTouchDataAttrs();
        syncIdleDataAttrs(false, 0, 0);
        if (waves.length === 0) return;
        let maxOneShotAlpha = 0;
        for (let i = 0; i < waves.length; i++) {
          if (waves[i].intensity > maxOneShotAlpha) {
            maxOneShotAlpha = waves[i].intensity;
          }
        }
        if (maxOneShotAlpha <= 0.002) return;
        drawModularGrid(dt, false, waves, maxOneShotAlpha);
        return;
      }

      if (activeOverlay === "grid") {
        drawModularGrid(dt, isIdle, waves);
      } else if (activeOverlay === "isometric") {
        drawIsometricMesh(dt, isIdle, waves);
      } else if (activeOverlay === "constellation") {
        drawConstellation(dt, isIdle, waves);
      } else if (activeOverlay === "radial") {
        drawRadialCrosshairs(dt, elapsed, isIdle, waves);
      }
    };

    // --- Visibility & Resource-Aware RAF Loop ---
    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      const hasWaves = activeWaves.length > 0;
      if (
        document.hidden ||
        (overlayRef.current === "none" && !hasWaves) ||
        (prefersReducedMotion && !hasWaves)
      ) {
        rafId = 0;
        if (overlayRef.current === "none" && !hasWaves) {
          resetTouchSpotlight(touchState);
          syncTouchDataAttrs();
          ctx.clearRect(0, 0, width, height);
          setRenderState("paused");
        } else if (prefersReducedMotion && !hasWaves) {
          drawFrame(0.016, 0, false);
          setRenderState("static");
        } else {
          setRenderState("paused");
        }
        return;
      }
      const rawDt = Math.max(0.001, (now - lastTime) / 1000);
      const dt = Math.min(0.05, rawDt);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      // Advance mobile touch spotlight, 8-point swipe trail, and ease-out post-lift fade in refs
      stepTouchSpotlight(touchState, Math.min(0.1, rawDt));
      syncTouchDataAttrs();

      // Decay scroll velocity smoothly back toward 0 when user stops scrolling
      if (Math.abs(scrollMotion.velocity) > 0.05 && now - lastScrollTime > 90) {
        scrollMotion.velocity *= 0.9;
      }

      // Page is considered static/idle once pointer/touch & scroll have been still for IDLE_DELAY_MS
      const isIdle =
        !touchState.touching &&
        now - lastActivityTime >= IDLE_DELAY_MS &&
        Math.abs(scrollMotion.velocity) < 0.2;
      if (isIdle && !wasIdle) {
        wasIdle = true;
        // Gently soften the stationary cursor halo so ambient random glows take center stage
        setPointerActive(0);
      } else if (!isIdle && wasIdle) {
        wasIdle = false;
      }

      drawFrame(dt, elapsed, isIdle);
      rafId = window.requestAnimationFrame(tick);
    };

    const syncLoopState = () => {
      const hasWaves = activeWaves.length > 0;
      if (document.hidden) {
        stopLoop();
        setRenderState("paused");
        return;
      }
      if (overlayRef.current === "none" && !hasWaves) {
        stopLoop();
        resetTouchSpotlight(touchState);
        syncTouchDataAttrs();
        ctx.clearRect(0, 0, width, height);
        setRenderState("paused");
        return;
      }
      if (prefersReducedMotion && !hasWaves) {
        stopLoop();
        drawFrame(0.016, 0, false);
        setRenderState("static");
        return;
      }
      if (!rafId) {
        lastTime = performance.now();
        setRenderState("active");
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const triggerWave = (origin: OverlayWaveOrigin) => {
      waveSeq += 1;
      const oneShotGrid = overlayRef.current === "none";
      const waveState = createOverlayWave(waveSeq, origin, width, height, oneShotGrid);

      // Supersede haptic output of older concurrent waves so only the newest wave drives tactile rhythm
      for (let i = 0; i < activeWaves.length; i++) {
        activeWaves[i].haptics.hapticsFinished = true;
      }

      const hapticsTracker = createWaveHapticTracker(
        waveState.source,
        performance.now(),
        waveState.source === "manual",
      );

      // Auto-press waves check userActivation safely and fire no synchronous click tick;
      // manual clicks fire a synchronous 4ms opening tick in the handler so audio/visual listeners also pulse cleanly.
      const timeline = gsap.timeline({
        onComplete: () => {
          hapticsTracker.hapticsFinished = true;
          activeWaves = activeWaves.filter((entry) => entry.state.id !== waveState.id);
          syncWaveDataAttr();
          syncLoopState();
        },
      });

      // Stage 1: Diagonal sweep from top-left origin to bottom-right corner (1.45s, power2.inOut)
      // Stage 2: Hold full-screen illumination (~0.25s), then fade smoothly back to baseline (0.85s, power2.out)
      timeline
        .to(waveState, {
          progress: waveState.span + WAVE_END_PADDING,
          duration: WAVE_SWEEP_DURATION,
          ease: "power2.inOut",
        })
        .to(
          waveState,
          {
            intensity: 0,
            duration: WAVE_FADE_DURATION,
            ease: "power2.out",
          },
          `+=${WAVE_HOLD_DURATION}`,
        );

      const { nextQueue, evicted } = enqueueWave(
        activeWaves,
        { state: waveState, timeline, haptics: hapticsTracker },
        MAX_CONCURRENT_WAVES,
      );
      evicted.forEach((entry) => {
        entry.haptics.hapticsFinished = true;
        entry.timeline.kill();
      });
      activeWaves = nextQueue;
      syncWaveDataAttr();
      syncLoopState();
    };

    registerOverlayWaveHandler(triggerWave);

    const onVisibilityChange = () => {
      if (document.hidden) {
        cancelWaveHapticsRef.current?.(false);
      }
      syncLoopState();
    };
    const onBeforeLeave = () => {
      cancelWaveHapticsRef.current?.(false);
    };

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchCancel, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("barba:beforeLeave", onBeforeLeave);

    // Expose hook so overlay changes from React immediately trigger syncLoopState
    const onOverlaySync = () => {
      if (overlayRef.current === "none") {
        cancelWaveHapticsRef.current?.(true);
      }
      syncLoopState();
    };
    window.addEventListener("geo-bg:sync", onOverlaySync);

    syncLoopState();

    return () => {
      registerOverlayWaveHandler(null);
      cancelWaveHapticsRef.current?.(false);
      cancelWaveHapticsRef.current = null;
      activeWaves.forEach((entry) => {
        entry.haptics.hapticsFinished = true;
        entry.timeline.kill();
      });
      activeWaves = [];
      idleSystem.sparks.length = 0;
      resetTouchSpotlight(touchState);
      stopLoop();
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchCancel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("barba:beforeLeave", onBeforeLeave);
      window.removeEventListener("geo-bg:sync", onOverlaySync);
      gsap.killTweensOf(pointer);
      gsap.killTweensOf(scrollMotion);
    };
  }, []);

  // Trigger immediate sync when overlay or theme changes without tearing down the persistent canvas
  useEffect(() => {
    window.dispatchEvent(new Event("geo-bg:sync"));
  }, [overlay, paletteRevision]);

  return (
    <canvas
      ref={canvasRef}
      id="geo-bg-canvas"
      data-testid="geo-bg-canvas"
      data-overlay={overlay}
      data-theme={studioThemeId ?? "custom"}
      data-rendering={renderState}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
