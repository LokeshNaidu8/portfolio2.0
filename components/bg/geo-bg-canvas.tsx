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
  buildIdleIntensityMap,
  createIdleGlowSystem,
  IDLE_DELAY_MS,
  OVERLAY_IDLE_CONFIGS,
  stepIdleGlowSystem,
} from "@/lib/geo-idle-glow";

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
 * - DPR capped at 1.5
 * - Precomputed geometry rebuilt only on debounced resize (150ms) or preset switch
 * - Pointer & scroll velocity smoothed via gsap.quickTo()
 * - Layered alpha strokes instead of shadowBlur for sustained 60fps performance
 * - Pauses requestAnimationFrame when overlay === "none", tab is hidden, or reduced-motion
 */
export function GeoBgCanvas() {
  const { overlay, mode, studioThemeId, paletteRevision } = usePalette();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderState, setRenderState] = useState<"active" | "paused" | "static">("active");

  const overlayRef = useRef<GeoOverlayId>(overlay);
  overlayRef.current = overlay;

  const paletteRef = useRef<CanvasPalette>(readCanvasPalette(mode));

  // Sync canvas colors immediately whenever the active theme or mode changes
  useEffect(() => {
    paletteRef.current = readCanvasPalette(mode);
  }, [mode, paletteRevision]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    let gridGeo: GridGeometry = buildModularGrid(width, height);
    let isoGeo: IsoGeometry = buildIsometricMesh(width, height);
    let constellationGeo: ConstellationGeometry = buildConstellation(width, height);
    let radialGeo: RadialGeometry = buildRadialCrosshairs(width, height);

    const pointer = { x: width * 0.52, y: height * 0.42, active: 0 };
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

    type ActiveWaveEntry = { state: OverlayWaveState; timeline: gsap.core.Timeline };
    let activeWaves: ActiveWaveEntry[] = [];
    let waveSeq = 0;

    const getWaveStates = (): OverlayWaveState[] => activeWaves.map((entry) => entry.state);
    const syncWaveDataAttr = () => {
      canvas.dataset.activeWaves = String(activeWaves.length);
    };
    syncWaveDataAttr();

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
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
      if (isCoarsePointer || overlayRef.current === "none") return;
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

      // Subtle warm/accent radial pool under active pointer (no shadowBlur)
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

      // Pass 2: Cursor proximity + smooth idle tile glows + diagonal signature wave cascade
      const hasWaves = waves.length > 0;
      let maxIdleGlow = 0;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        let y = cell.y - driftY;
        if (y + cell.h < -cellSize) y += totalHeight;
        if (y > height + cellSize) continue;

        const cx = cell.x + cell.w * 0.5;
        const cy = y + cell.h * 0.5;

        let cursorEnergy = 0;
        let idleEnergy = 0;
        if (!isOneShot) {
          let target = 0;
          if (pointer.active > 0.01) {
            target = computeProximityFalloff(cx - pointer.x, cy - pointer.y, radius) * pointer.active;
          }
          cell.energy = stepCellEnergy(cell.energy, target, dt);
          cursorEnergy = cell.energy;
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

      // Pass 2: Highlighted isometric facets & edges near cursor + smooth idle glows + wave cascade
      let maxIdleGlow = 0;
      for (let i = 0; i < diamonds.length; i++) {
        const d = diamonds[i];
        let cy = d.cy - driftY;
        if (cy + d.halfH < -tileH) cy += totalHeight;
        if (cy - d.halfH > height + tileH) continue;

        const target =
          pointer.active > 0.01
            ? computeProximityFalloff(d.cx - pointer.x, cy - pointer.y, radius) * pointer.active
            : 0;
        d.energy = stepCellEnergy(d.energy, target, dt);

        const idleEnergy = idleMap.get(i)?.intensity ?? 0;
        if (idleEnergy > maxIdleGlow) maxIdleGlow = idleEnergy;

        const wave = hasWaves
          ? sampleActiveWaves(d.cx, cy, waves)
          : { fill: 0, crest: 0, oneShotAlpha: 0 };
        const ambientOrCursor = Math.max(d.energy, idleEnergy);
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

        if (d.hasSpine && Math.max(wave.fill, idleEnergy) > 0.14) {
          ctx.beginPath();
          ctx.moveTo(d.cx, cy - d.halfH);
          ctx.lineTo(d.cx, cy + d.halfH);
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = rgba(accent, Math.max(wave.fill, idleEnergy) * 0.52);
          ctx.stroke();
        }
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
      const visibleIndices: number[] = [];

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
        const target =
          pointer.active > 0.01
            ? computeProximityFalloff(n.x - pointer.x, n.y - pointer.y, radius) * pointer.active
            : 0;
        n.energy = stepCellEnergy(n.energy, target, dt);

        if (hasWaves) {
          const sample = sampleActiveWaves(n.x, n.y, waves);
          nodeWaveFill[i] = sample.fill;
          nodeWaveCrest[i] = sample.crest;
        }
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

      // Draw resting & wave/cursor/idle illuminated triangulation edges
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const aEnergy = Math.max(a.energy, nodeIdle[i], nodeWaveFill[i]);
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > linkSq) continue;

          const proxFactor = 1 - Math.sqrt(distSq) / linkDistance;
          const bEnergy = Math.max(b.energy, nodeIdle[j], nodeWaveFill[j]);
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

      // Draw vertices + idle/wave bloom rings + subtle cursor links
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const accent = pal.accents[n.accentIndex];
        const e = Math.max(n.energy, nodeIdle[i], nodeWaveFill[i]);
        const crest = nodeWaveCrest[i];

        if (n.energy > 0.12 && pointer.active > 0.05) {
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.lineWidth = 0.85;
          ctx.strokeStyle = rgba(accent, n.energy * (pal.isDark ? 0.28 : 0.2));
          ctx.stroke();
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
      const hasWaves = waves.length > 0;

      const ringCandidates = Array.from({ length: rings.length }, (_, idx) => idx);
      stepIdleGlowSystem(
        idleSystem,
        dt,
        isIdle && !prefersReducedMotion,
        ringCandidates,
        OVERLAY_IDLE_CONFIGS.radial,
      );
      const idleMap = buildIdleIntensityMap(idleSystem);

      // Subtle architectural crosshair axes
      ctx.beginPath();
      ctx.moveTo(0, centerY + 0.5);
      ctx.lineTo(width, centerY + 0.5);
      ctx.moveTo(centerX + 0.5, 0);
      ctx.lineTo(centerX + 0.5, height);
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(pal.isDark ? pal.ink : pal.line, pal.isDark ? 0.045 : 0.28);
      ctx.stroke();

      // Blueprint crosshair (+) lattice that pulses with an accent flare as the diagonal wave passes
      if (hasWaves) {
        const spacing = width < 640 ? 96 : 120;
        const arm = 7;
        for (let gy = spacing * 0.5; gy < height; gy += spacing) {
          for (let gx = spacing * 0.5; gx < width; gx += spacing) {
            const sample = sampleActiveWaves(gx, gy, waves);
            if (sample.fill < 0.03) continue;
            const accent = pal.accents[Math.abs(Math.round(gx + gy)) % 3];
            const flareArm = arm + sample.crest * 5;
            ctx.beginPath();
            ctx.moveTo(gx - flareArm, gy);
            ctx.lineTo(gx + flareArm, gy);
            ctx.moveTo(gx, gy - flareArm);
            ctx.lineTo(gx, gy + flareArm);
            ctx.lineWidth = 1.2 + sample.crest * 0.8;
            ctx.strokeStyle = rgba(
              accent,
              Math.min(0.78, sample.fill * (pal.isDark ? 0.58 : 0.48) + sample.crest * 0.22),
            );
            ctx.stroke();
          }
        }
      }

      let maxIdleGlow = 0;
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];
        const rotation =
          ring.arcOffset +
          scrollAngle * ring.speedFactor +
          (prefersReducedMotion ? 0 : elapsed * 0.03 * ring.speedFactor);
        const accent = pal.accents[ring.accentIndex];

        // Proximity glow when cursor hovers near this ring's radius
        const ringDelta = Math.abs(pointerDistFromCenter - ring.radius);
        const cursorRingEnergy =
          pointer.active > 0.02 ? Math.max(0, 1 - ringDelta / 92) * pointer.active : 0;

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
        if (cursorRingEnergy > 0.1) {
          ctx.beginPath();
          ctx.arc(centerX, centerY, ring.radius, pointerAngle - 0.24, pointerAngle + 0.24);
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = rgba(accent, cursorRingEnergy * 0.22);
          ctx.stroke();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = rgba(accent, cursorRingEnergy * 0.72);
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
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      // Decay scroll velocity smoothly back toward 0 when user stops scrolling
      if (Math.abs(scrollMotion.velocity) > 0.05 && now - lastScrollTime > 90) {
        scrollMotion.velocity *= 0.9;
      }

      // Page is considered static/idle once pointer & scroll have been still for IDLE_DELAY_MS
      const isIdle =
        now - lastActivityTime >= IDLE_DELAY_MS && Math.abs(scrollMotion.velocity) < 0.2;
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

      const timeline = gsap.timeline({
        onComplete: () => {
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
        { state: waveState, timeline },
        MAX_CONCURRENT_WAVES,
      );
      evicted.forEach((entry) => entry.timeline.kill());
      activeWaves = nextQueue;
      syncWaveDataAttr();
      syncLoopState();
    };

    registerOverlayWaveHandler(triggerWave);

    const onVisibilityChange = () => syncLoopState();

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", onWheel, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Expose hook so overlay changes from React immediately trigger syncLoopState
    const onOverlaySync = () => syncLoopState();
    window.addEventListener("geo-bg:sync", onOverlaySync);

    syncLoopState();

    return () => {
      registerOverlayWaveHandler(null);
      activeWaves.forEach((entry) => entry.timeline.kill());
      activeWaves = [];
      idleSystem.sparks.length = 0;
      stopLoop();
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", onWheel);
      document.removeEventListener("visibilitychange", onVisibilityChange);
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
