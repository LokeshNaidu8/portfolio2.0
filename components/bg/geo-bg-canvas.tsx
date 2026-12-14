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
    const setPointerActive = gsap.quickTo(pointer, "active", { duration: 0.42, ease: "power2.out" });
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
    };

    resizeCanvas();

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        resizeCanvas();
        if (prefersReducedMotion && overlayRef.current !== "none") {
          drawFrame(0.016, 0);
        }
      }, 150);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isCoarsePointer || overlayRef.current === "none") return;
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
      lastRawScrollY = currentY;
      lastScrollTime = now;

      setScrollY(currentY);
      setScrollVel(rawVel);
    };

    // --- Preset Renderers (Zero shadowBlur, layered alpha strokes for 60fps) ---

    const drawModularGrid = (
      dt: number,
      elapsed: number,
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

      // Pass 2: Cursor proximity highlight + diagonal signature wave cascade
      const hasWaves = waves.length > 0;
      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        let y = cell.y - driftY;
        if (y + cell.h < -cellSize) y += totalHeight;
        if (y > height + cellSize) continue;

        const cx = cell.x + cell.w * 0.5;
        const cy = y + cell.h * 0.5;

        let cursorEnergy = 0;
        if (!isOneShot) {
          let target = 0;
          if (pointer.active > 0.01) {
            target = computeProximityFalloff(cx - pointer.x, cy - pointer.y, radius) * pointer.active;
          }

          // Ultra-faint ambient architectural shimmer on ~12% of cells so the grid breathes subtly
          const ambientPulse =
            Math.sin(elapsed * 0.45 + cell.phase) > 0.92
              ? (Math.sin(elapsed * 0.45 + cell.phase) - 0.92) * 1.35
              : 0;

          cell.energy = stepCellEnergy(cell.energy, Math.max(target, ambientPulse * 0.35), dt);
          cursorEnergy = cell.energy;
        }

        const wave = hasWaves
          ? sampleActiveWaves(cx, cy, waves)
          : { fill: 0, crest: 0, oneShotAlpha: 0 };

        const e = Math.max(cursorEnergy, wave.fill);
        if (e < 0.01 && wave.crest < 0.01) continue;

        const accent = pal.accents[cell.accentIndex];
        const crestAccent = pal.accents[(cell.accentIndex + 1) % 3];

        // Lush translucent interior fill (0.14–0.22 on wave pass; subtle on hover)
        const hoverFill = cursorEnergy * (pal.isDark ? 0.165 : 0.095);
        const waveFill =
          wave.fill * (pal.isDark ? 0.185 : 0.145) + wave.crest * (pal.isDark ? 0.045 : 0.035);
        const fillAlpha = Math.min(0.23, Math.max(hoverFill, waveFill));
        ctx.fillStyle = rgba(accent, fillAlpha);
        ctx.fillRect(cell.x + 1, y + 1, cell.w - 1, cell.h - 1);

        // Soft outer luminous halo stroke (layered alpha — zero shadowBlur cost)
        ctx.lineWidth = 3.2 + wave.crest * 1.4;
        ctx.strokeStyle = rgba(
          wave.crest > 0.35 ? crestAccent : accent,
          Math.min(0.28, e * (pal.isDark ? 0.18 : 0.12) + wave.crest * 0.1),
        );
        ctx.strokeRect(cell.x + 0.5, y + 0.5, cell.w, cell.h);

        // Crisp illuminated architectural border (boosted to 0.55–0.75 on wave sweep)
        const borderAlpha = Math.min(
          0.78,
          0.08 + e * (pal.isDark ? 0.66 : 0.54) + wave.crest * 0.16,
        );
        ctx.lineWidth = 1.15 + wave.crest * 0.45;
        ctx.strokeStyle = rgba(accent, borderAlpha);
        ctx.strokeRect(cell.x + 0.5, y + 0.5, cell.w, cell.h);

        // Subtle vertex highlight ticks on strongly illuminated cells
        if (e > 0.45) {
          const tick = 5;
          const tickAlpha = Math.min(0.88, (e - 0.45) * 1.2 + wave.crest * 0.25);
          ctx.fillStyle = rgba(accent, tickAlpha);
          ctx.fillRect(cell.x - 0.5, y - 0.5, tick, 1.5);
          ctx.fillRect(cell.x - 0.5, y - 0.5, 1.5, tick);
        }
      }
    };

    const drawIsometricMesh = (dt: number, waves: readonly OverlayWaveState[]) => {
      const pal = paletteRef.current;
      const { diamonds, tileH, totalHeight } = isoGeo;
      const driftY = wrapOffset(scrollMotion.y * 0.16 + scrollMotion.velocity * 0.5, tileH);
      const radius = Math.min(265, Math.max(185, width * 0.18));
      const hasWaves = waves.length > 0;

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

      // Pass 2: Highlighted isometric facets & edges near cursor + diagonal wave cascade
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

        const wave = hasWaves
          ? sampleActiveWaves(d.cx, cy, waves)
          : { fill: 0, crest: 0, oneShotAlpha: 0 };
        const e = Math.max(d.energy, wave.fill);
        if (e < 0.012 && wave.crest < 0.012) continue;

        const accent = pal.accents[d.accentIndex];

        ctx.beginPath();
        ctx.moveTo(d.cx, cy - d.halfH);
        ctx.lineTo(d.cx + d.halfW, cy);
        ctx.lineTo(d.cx, cy + d.halfH);
        ctx.lineTo(d.cx - d.halfW, cy);
        ctx.closePath();

        const fillAlpha = Math.min(
          0.22,
          Math.max(
            d.energy * (pal.isDark ? 0.14 : 0.08),
            wave.fill * (pal.isDark ? 0.175 : 0.135) + wave.crest * 0.04,
          ),
        );
        ctx.fillStyle = rgba(accent, fillAlpha);
        ctx.fill();

        ctx.lineWidth = 3 + wave.crest * 1.2;
        ctx.strokeStyle = rgba(accent, Math.min(0.24, e * 0.15 + wave.crest * 0.08));
        ctx.stroke();

        ctx.lineWidth = 1.15 + wave.crest * 0.4;
        ctx.strokeStyle = rgba(
          accent,
          Math.min(0.76, 0.08 + e * (pal.isDark ? 0.64 : 0.52) + wave.crest * 0.15),
        );
        ctx.stroke();

        if (d.hasSpine && wave.fill > 0.18) {
          ctx.beginPath();
          ctx.moveTo(d.cx, cy - d.halfH);
          ctx.lineTo(d.cx, cy + d.halfH);
          ctx.lineWidth = 1;
          ctx.strokeStyle = rgba(accent, wave.fill * 0.42);
          ctx.stroke();
        }
      }
    };

    const drawConstellation = (dt: number, waves: readonly OverlayWaveState[]) => {
      const pal = paletteRef.current;
      const { nodes, linkDistance } = constellationGeo;
      const linkSq = linkDistance * linkDistance;
      const radius = Math.min(280, Math.max(200, width * 0.2));
      const scrollShiftY = scrollMotion.velocity * 0.12;
      const hasWaves = waves.length > 0;

      const nodeWaveFill = new Float32Array(nodes.length);
      const nodeWaveCrest = new Float32Array(nodes.length);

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

      // Draw resting & wave/cursor illuminated triangulation edges
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const aEnergy = Math.max(a.energy, nodeWaveFill[i]);
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > linkSq) continue;

          const proxFactor = 1 - Math.sqrt(distSq) / linkDistance;
          const bEnergy = Math.max(b.energy, nodeWaveFill[j]);
          const pairEnergy = Math.max(aEnergy, bEnergy);
          const pairCrest = Math.max(nodeWaveCrest[i], nodeWaveCrest[j]);

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);

          if (pairEnergy > 0.04) {
            const accent = pal.accents[a.accentIndex];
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

      // Draw vertices + wave bloom rings + subtle cursor links
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const accent = pal.accents[n.accentIndex];
        const e = Math.max(n.energy, nodeWaveFill[i]);
        const crest = nodeWaveCrest[i];

        if (n.energy > 0.12 && pointer.active > 0.05) {
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(pointer.x, pointer.y);
          ctx.lineWidth = 0.85;
          ctx.strokeStyle = rgba(accent, n.energy * (pal.isDark ? 0.28 : 0.2));
          ctx.stroke();
        }

        if (e > 0.06) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 5 * e + crest * 4, 0, Math.PI * 2);
          ctx.fillStyle = rgba(accent, Math.min(0.28, e * 0.2 + crest * 0.12));
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius + e * 1.4 + crest * 0.9, 0, Math.PI * 2);
        ctx.fillStyle =
          e > 0.04
            ? rgba(accent, Math.min(0.95, 0.28 + e * 0.68))
            : rgba(pal.isDark ? pal.ink : pal.line, pal.isDark ? 0.14 : 0.42);
        ctx.fill();
      }
    };

    const drawRadialCrosshairs = (elapsed: number, waves: readonly OverlayWaveState[]) => {
      const pal = paletteRef.current;
      const { centerX, centerY, rings } = radialGeo;
      const scrollAngle = scrollMotion.y * 0.00055 + scrollMotion.velocity * 0.0025;
      const pointerDistFromCenter = Math.hypot(pointer.x - centerX, pointer.y - centerY);
      const pointerAngle = Math.atan2(pointer.y - centerY, pointer.x - centerX);
      const hasWaves = waves.length > 0;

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
        const ringEnergy = Math.max(cursorRingEnergy, waveRingFill);

        // Full base hairline ring
        ctx.save();
        ctx.setLineDash(ring.dash);
        ctx.beginPath();
        ctx.arc(centerX, centerY, ring.radius, 0, Math.PI * 2);
        ctx.lineWidth = 1 + waveRingCrest * 0.8;
        ctx.strokeStyle =
          ringEnergy > 0.06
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
          ringEnergy > 0.12
            ? rgba(accent, Math.min(0.75, 0.16 + ringEnergy * 0.52))
            : rgba(pal.isDark ? pal.ink : pal.line, pal.isDark ? 0.05 : 0.24);
        ctx.stroke();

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
    };

    const drawFrame = (dt: number, elapsed: number) => {
      ctx.clearRect(0, 0, width, height);
      const activeOverlay = overlayRef.current;
      const waves = getWaveStates();

      if (activeOverlay === "none") {
        if (waves.length === 0) return;
        let maxOneShotAlpha = 0;
        for (let i = 0; i < waves.length; i++) {
          if (waves[i].intensity > maxOneShotAlpha) {
            maxOneShotAlpha = waves[i].intensity;
          }
        }
        if (maxOneShotAlpha <= 0.002) return;
        drawModularGrid(dt, elapsed, waves, maxOneShotAlpha);
        return;
      }

      if (activeOverlay === "grid") {
        drawModularGrid(dt, elapsed, waves);
      } else if (activeOverlay === "isometric") {
        drawIsometricMesh(dt, waves);
      } else if (activeOverlay === "constellation") {
        drawConstellation(dt, waves);
      } else if (activeOverlay === "radial") {
        drawRadialCrosshairs(elapsed, waves);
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
          drawFrame(0.016, 0);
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

      drawFrame(dt, elapsed);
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
        drawFrame(0.016, 0);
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
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Expose hook so overlay changes from React immediately trigger syncLoopState
    const onOverlaySync = () => syncLoopState();
    window.addEventListener("geo-bg:sync", onOverlaySync);

    syncLoopState();

    return () => {
      registerOverlayWaveHandler(null);
      activeWaves.forEach((entry) => entry.timeline.kill());
      activeWaves = [];
      stopLoop();
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("scroll", onScroll);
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
