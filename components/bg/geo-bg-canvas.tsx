"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { usePalette } from "@/components/theme/theme-context";
import { THEME_SYNC_EVENT } from "@/lib/theme-transition";
import { useStyleProtection } from "@/components/StyleProtectionProvider";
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
  ALPHA_BUCKET_COUNT,
  buildPaletteColorTable,
  createLinkedBucketPool,
  createWaveDistanceCache,
  ensureLinkedBucketCapacity,
  HALO_BUCKET_COUNT,
  prepareStaticWaveDistances,
  pushToBucket,
  quantizeBucket,
  resetLinkedBucketPool,
  RESTING_EDGE_BUCKETS,
  sampleWavesFromCache,
  TICK_BUCKET_COUNT,
  type PaletteColorTable,
} from "@/lib/geo-batch";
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
  createWaveHapticTracker,
  evaluateWaveHapticStep,
  fireWaveMilestoneFeedback,
  stopWaveHapticFeedback,
  type WaveHapticTracker,
} from "@/lib/wave-haptics";
import {
  createIdleGlowSystem,
  fillIdleIntensityArray,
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
import { readAdaptiveCanvasPixelRatio } from "@/lib/perf-profile";

interface CanvasPalette {
  accents: [RgbTuple, RgbTuple, RgbTuple];
  line: RgbTuple;
  ink: RgbTuple;
  isDark: boolean;
  table: PaletteColorTable;
}

function readCanvasPalette(mode: "light" | "dark"): CanvasPalette {
  if (typeof window === "undefined") {
    const accents: [RgbTuple, RgbTuple, RgbTuple] = [
      { r: 34, g: 211, b: 238 },
      { r: 245, g: 158, b: 11 },
      { r: 217, g: 70, b: 239 },
    ];
    const line = { r: 64, g: 72, b: 92 };
    const ink = { r: 242, g: 245, b: 249 };
    const isDark = mode === "dark";
    return {
      accents,
      line,
      ink,
      isDark,
      table: buildPaletteColorTable(accents, ink, line, isDark),
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const accents: [RgbTuple, RgbTuple, RgbTuple] = [
    hslTokenToRgb(styles.getPropertyValue("--ui-accent"), { r: 34, g: 211, b: 238 }),
    hslTokenToRgb(styles.getPropertyValue("--ui-accent-2"), { r: 245, g: 158, b: 11 }),
    hslTokenToRgb(styles.getPropertyValue("--ui-accent-3"), { r: 217, g: 70, b: 239 }),
  ];
  const line = hslTokenToRgb(styles.getPropertyValue("--ui-line"), { r: 64, g: 72, b: 92 });
  const ink = hslTokenToRgb(styles.getPropertyValue("--ui-ink"), { r: 242, g: 245, b: 249 });
  const isDark = mode === "dark";
  return {
    accents,
    line,
    ink,
    isDark,
    table: buildPaletteColorTable(accents, ink, line, isDark),
  };
}

function createHaloSprite(
  primary: RgbTuple,
  secondary: RgbTuple,
  size = 256,
): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext("2d");
  if (!sctx) return sprite;
  const half = size * 0.5;
  const grad = sctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, rgba(primary, 1));
  grad.addColorStop(0.46, rgba(secondary, 0.56));
  grad.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, size, size);
  return sprite;
}

function createSingleBloomSprite(accent: RgbTuple, size = 96): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext("2d");
  if (!sctx) return sprite;
  const half = size * 0.5;
  const grad = sctx.createRadialGradient(half, half, 2, half, half, half);
  grad.addColorStop(0, rgba(accent, 1));
  grad.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, size, size);
  return sprite;
}

/**
 * Single persistent full-viewport interactive geometric background canvas.
 * Skips mounting for headless/automated browser sessions detected by StyleProtectionProvider.
 */
export function GeoBgCanvas() {
  const { isAutomated, ready } = useStyleProtection();
  if (!ready || isAutomated) return null;
  return <GeoBgCanvasEngine />;
}

function GeoBgCanvasEngine() {
  const { overlay, mode, studioThemeId, paletteRevision, hapticsEnabled } = usePalette();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderState, setRenderState] = useState<"active" | "paused" | "static">("active");

  const overlayRef = useRef<GeoOverlayId>(overlay);
  overlayRef.current = overlay;

  const hapticsEnabledRef = useRef<boolean>(hapticsEnabled);
  hapticsEnabledRef.current = hapticsEnabled;

  const cancelWaveHapticsRef = useRef<((onlyNonOneShot?: boolean) => void) | null>(null);
  const rebuildSpritesAndCacheRef = useRef<(() => void) | null>(null);

  const paletteRef = useRef<CanvasPalette>(readCanvasPalette(mode));

  // Sync canvas colors and pre-baked offscreen caches immediately whenever theme/mode changes
  useEffect(() => {
    paletteRef.current = readCanvasPalette(mode);
    rebuildSpritesAndCacheRef.current?.();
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
    let dpr = readAdaptiveCanvasPixelRatio(false);
    let geometryEpoch = 1;

    let gridGeo: GridGeometry = buildModularGrid(width, height);
    let isoGeo: IsoGeometry = buildIsometricMesh(width, height);
    let constellationGeo: ConstellationGeometry = buildConstellation(width, height);
    let radialGeo: RadialGeometry = buildRadialCrosshairs(width, height);

    // Pre-allocated offscreen static resting canvases (rebuilt only on resize or theme change)
    const restingGridCanvas = document.createElement("canvas");
    const restingIsoCanvas = document.createElement("canvas");
    const restingRadialCanvas = document.createElement("canvas");
    let restingGridSpanH = Math.max(1, height);
    let restingIsoSpanH = Math.max(1, height);

    // Pre-rendered spotlight & idle-bloom sprites (eliminates per-frame createRadialGradient)
    let pointerHaloSprite: HTMLCanvasElement = createHaloSprite(
      paletteRef.current.accents[1],
      paletteRef.current.accents[0],
    );
    let touchHaloSprite: HTMLCanvasElement = createHaloSprite(
      paletteRef.current.accents[0],
      paletteRef.current.accents[1],
    );
    let idleBloomSprites: [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement] = [
      createSingleBloomSprite(paletteRef.current.accents[0]),
      createSingleBloomSprite(paletteRef.current.accents[1]),
      createSingleBloomSprite(paletteRef.current.accents[2]),
    ];

    const rebuildRestingGridCache = () => {
      const pal = paletteRef.current;
      const wPx = Math.max(1, Math.floor(width * dpr));
      const spanH = Math.max(height, gridGeo.totalHeight);
      const hPx = Math.max(1, Math.floor(spanH * dpr));
      restingGridSpanH = spanH;
      if (restingGridCanvas.width !== wPx) restingGridCanvas.width = wPx;
      if (restingGridCanvas.height !== hPx) restingGridCanvas.height = hPx;
      const rctx = restingGridCanvas.getContext("2d");
      if (!rctx) return;
      rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rctx.clearRect(0, 0, width, spanH);
      rctx.beginPath();
      const cells = gridGeo.cells;
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        rctx.rect((c.x | 0) + 0.5, (c.y | 0) + 0.5, c.w | 0, c.h | 0);
      }
      rctx.lineWidth = 1;
      rctx.strokeStyle = pal.table.baseGridStroke;
      rctx.stroke();
    };

    const rebuildRestingIsoCache = () => {
      const pal = paletteRef.current;
      const wPx = Math.max(1, Math.floor(width * dpr));
      const spanH = Math.max(height + isoGeo.tileH, isoGeo.totalHeight);
      const hPx = Math.max(1, Math.floor(spanH * dpr));
      restingIsoSpanH = spanH;
      if (restingIsoCanvas.width !== wPx) restingIsoCanvas.width = wPx;
      if (restingIsoCanvas.height !== hPx) restingIsoCanvas.height = hPx;
      const rctx = restingIsoCanvas.getContext("2d");
      if (!rctx) return;
      rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rctx.clearRect(0, 0, width, spanH);
      rctx.beginPath();
      const diamonds = isoGeo.diamonds;
      for (let i = 0; i < diamonds.length; i++) {
        const d = diamonds[i];
        const cy = d.cy;
        rctx.moveTo(d.cx, cy - d.halfH);
        rctx.lineTo(d.cx + d.halfW, cy);
        rctx.lineTo(d.cx, cy + d.halfH);
        rctx.lineTo(d.cx - d.halfW, cy);
        rctx.closePath();
        if (d.hasSpine) {
          rctx.moveTo(d.cx, cy - d.halfH);
          rctx.lineTo(d.cx, cy + d.halfH);
        }
      }
      rctx.lineWidth = 1;
      rctx.strokeStyle = pal.table.baseIsoStroke;
      rctx.stroke();
    };

    const rebuildRestingRadialCache = () => {
      const pal = paletteRef.current;
      const wPx = Math.max(1, Math.floor(width * dpr));
      const hPx = Math.max(1, Math.floor(height * dpr));
      if (restingRadialCanvas.width !== wPx) restingRadialCanvas.width = wPx;
      if (restingRadialCanvas.height !== hPx) restingRadialCanvas.height = hPx;
      const rctx = restingRadialCanvas.getContext("2d");
      if (!rctx) return;
      rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rctx.clearRect(0, 0, width, height);
      rctx.beginPath();
      rctx.moveTo(0, Math.round(radialGeo.centerY) + 0.5);
      rctx.lineTo(width, Math.round(radialGeo.centerY) + 0.5);
      rctx.moveTo(Math.round(radialGeo.centerX) + 0.5, 0);
      rctx.lineTo(Math.round(radialGeo.centerX) + 0.5, height);
      rctx.lineWidth = 1;
      rctx.strokeStyle = pal.table.baseCrosshairStroke;
      rctx.stroke();
    };

    const rebuildAllCaches = () => {
      const pal = paletteRef.current;
      pointerHaloSprite = createHaloSprite(pal.accents[1], pal.accents[0]);
      touchHaloSprite = createHaloSprite(pal.accents[0], pal.accents[1]);
      idleBloomSprites = [
        createSingleBloomSprite(pal.accents[0]),
        createSingleBloomSprite(pal.accents[1]),
        createSingleBloomSprite(pal.accents[2]),
      ];
      rebuildRestingGridCache();
      rebuildRestingIsoCache();
      rebuildRestingRadialCache();
    };

    rebuildSpritesAndCacheRef.current = rebuildAllCaches;

    // Pre-allocated typed scratch buffers & linked-bucket pools (zero per-frame heap allocations)
    const fillPool = createLinkedBucketPool(3 * ALPHA_BUCKET_COUNT, 512);
    const borderPool = createLinkedBucketPool(3 * ALPHA_BUCKET_COUNT, 512);
    const haloPool = createLinkedBucketPool(3 * HALO_BUCKET_COUNT, 512);
    const tickPool = createLinkedBucketPool(3 * TICK_BUCKET_COUNT, 512);
    const spinePool = createLinkedBucketPool(3 * ALPHA_BUCKET_COUNT, 512);
    const idleBloomPool = createLinkedBucketPool(3 * ALPHA_BUCKET_COUNT, 512);

    // Constellation pools (max 72 nodes -> up to 2556 candidate node pairs)
    const maxConstellationEdges = 2800;
    const restingEdgePool = createLinkedBucketPool(RESTING_EDGE_BUCKETS, maxConstellationEdges);
    const activeEdgePool = createLinkedBucketPool(3 * ALPHA_BUCKET_COUNT, maxConstellationEdges);
    const edgeStartX = new Float32Array(maxConstellationEdges);
    const edgeStartY = new Float32Array(maxConstellationEdges);
    const edgeEndX = new Float32Array(maxConstellationEdges);
    const edgeEndY = new Float32Array(maxConstellationEdges);
    const edgeCrest = new Float32Array(maxConstellationEdges);
    const nodeGlowPool = createLinkedBucketPool(3 * HALO_BUCKET_COUNT, 128);
    const nodeCorePool = createLinkedBucketPool(3 * ALPHA_BUCKET_COUNT, 128);

    // Crosshair (+) pool for Radial preset
    const maxCrosshairPts = 600;
    const crosshairX = new Float32Array(maxCrosshairPts);
    const crosshairY = new Float32Array(maxCrosshairPts);
    const crosshairFlareArm = new Float32Array(maxCrosshairPts);
    const crosshairLineW = new Float32Array(maxCrosshairPts);
    const crosshairPool = createLinkedBucketPool(3 * ALPHA_BUCKET_COUNT, maxCrosshairPts);
    let crosshairCount = 0;

    // Reusable per-element coordinate & intensity scratch arrays
    let visibleIndicesBuf = new Int32Array(512);
    let visibleCount = 0;
    let wrappedYBuf = new Float32Array(512);
    let idleIntensityBuf = new Float32Array(512);
    let idleAngleBuf = new Float32Array(512);
    let tileFillAlphaBuf = new Float32Array(512);
    let nodeWaveFillBuf = new Float32Array(128);
    let nodeWaveCrestBuf = new Float32Array(128);
    let nodeTouchFloorBuf = new Float32Array(128);

    const waveDistanceCache = createWaveDistanceCache(512);

    const ensureScratchCapacity = (count: number) => {
      ensureLinkedBucketCapacity(fillPool, count);
      ensureLinkedBucketCapacity(borderPool, count);
      ensureLinkedBucketCapacity(haloPool, count);
      ensureLinkedBucketCapacity(tickPool, count);
      ensureLinkedBucketCapacity(spinePool, count);
      ensureLinkedBucketCapacity(idleBloomPool, count);

      if (visibleIndicesBuf.length < count) {
        const nextLen = Math.max(count, visibleIndicesBuf.length * 2);
        visibleIndicesBuf = new Int32Array(nextLen);
        wrappedYBuf = new Float32Array(nextLen);
        idleIntensityBuf = new Float32Array(nextLen);
        idleAngleBuf = new Float32Array(nextLen);
        tileFillAlphaBuf = new Float32Array(nextLen);
      }
    };

    const rebuildCrosshairPoints = () => {
      const spacing = width < 640 ? 92 : 120;
      let idx = 0;
      for (let gy = spacing * 0.5; gy < height && idx < maxCrosshairPts; gy += spacing) {
        for (let gx = spacing * 0.5; gx < width && idx < maxCrosshairPts; gx += spacing) {
          crosshairX[idx] = Math.round(gx) + 0.5;
          crosshairY[idx] = Math.round(gy) + 0.5;
          idx += 1;
        }
      }
      crosshairCount = idx;
    };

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

    // Reusable wave-state array to avoid `.map()` allocation on every frame
    const waveStatesScratch: OverlayWaveState[] = [];
    const getWaveStates = (): readonly OverlayWaveState[] => {
      waveStatesScratch.length = activeWaves.length;
      for (let i = 0; i < activeWaves.length; i++) {
        waveStatesScratch[i] = activeWaves[i].state;
      }
      return waveStatesScratch;
    };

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

    // Smooth pointer & scroll tracking via gsap.quickTo (synced cleanly to unified GSAP ticker)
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
      dpr = readAdaptiveCanvasPixelRatio(false);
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
      geometryEpoch += 1;

      const maxStaticCount = Math.max(
        gridGeo.cells.length,
        isoGeo.diamonds.length,
        constellationGeo.nodes.length,
        radialGeo.rings.length,
      );
      ensureScratchCapacity(maxStaticCount);
      rebuildCrosshairPoints();
      rebuildAllCaches();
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

    const blitWrappedOffscreen = (
      offscreen: HTMLCanvasElement,
      spanH: number,
      driftY: number,
      alpha = 1,
    ) => {
      if (alpha <= 0.005) return;
      const prevAlpha = ctx.globalAlpha;
      if (alpha < 0.999) ctx.globalAlpha = alpha;

      const offsetPx = Math.round(wrapOffset(driftY, spanH));
      if (offsetPx === 0) {
        const drawH = Math.min(height, spanH);
        ctx.drawImage(
          offscreen,
          0,
          0,
          width * dpr,
          drawH * dpr,
          0,
          0,
          width,
          drawH,
        );
      } else {
        const firstSliceH = Math.min(height, spanH - offsetPx);
        if (firstSliceH > 0) {
          ctx.drawImage(
            offscreen,
            0,
            offsetPx * dpr,
            width * dpr,
            firstSliceH * dpr,
            0,
            0,
            width,
            firstSliceH,
          );
        }
        const remainingH = height - firstSliceH;
        if (remainingH > 0) {
          ctx.drawImage(
            offscreen,
            0,
            0,
            width * dpr,
            remainingH * dpr,
            0,
            firstSliceH,
            width,
            remainingH,
          );
        }
      }

      if (alpha < 0.999) ctx.globalAlpha = prevAlpha;
    };

    const blitSpotlightSprite = (
      sprite: HTMLCanvasElement,
      cx: number,
      cy: number,
      radiusPx: number,
      alpha: number,
    ) => {
      if (alpha <= 0.003) return;
      const size = Math.round(radiusPx * 2);
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, Math.round(cx - radiusPx), Math.round(cy - radiusPx), size, size);
      ctx.globalAlpha = prevAlpha;
    };

    // --- Batched Preset Renderers (Offscreen static caches + Int32Array bucket batching) ---

    const drawModularGrid = (
      dt: number,
      isIdle: boolean,
      waves: readonly OverlayWaveState[],
      oneShotAlpha?: number,
    ) => {
      const pal = paletteRef.current;
      const { table } = pal;
      const { cells, cellSize, totalHeight } = gridGeo;
      const cellCount = cells.length;
      const isOneShot = oneShotAlpha !== undefined;
      const driftY = isOneShot
        ? 0
        : wrapOffset(scrollMotion.y * 0.14 + scrollMotion.velocity * 0.4, cellSize * 2);
      const radius = Math.min(285, Math.max(200, width * 0.19));

      ensureScratchCapacity(cellCount);

      // Compute wrapped coordinates once & collect visible indices without allocating arrays
      visibleCount = 0;
      for (let i = 0; i < cellCount; i++) {
        const cell = cells[i];
        let y = cell.y - driftY;
        if (y + cell.h < -cellSize) y += totalHeight;
        wrappedYBuf[i] = y;
        if (
          !isOneShot &&
          y + cell.h >= 12 &&
          y <= height - 12 &&
          cell.x + cell.w >= 12 &&
          cell.x <= width - 12
        ) {
          visibleIndicesBuf[visibleCount++] = i;
        }
      }

      let maxIdleGlow = 0;
      if (!isOneShot) {
        stepIdleGlowSystem(
          idleSystem,
          dt,
          isIdle && !prefersReducedMotion,
          visibleIndicesBuf.subarray(0, visibleCount),
          OVERLAY_IDLE_CONFIGS.grid,
        );
        maxIdleGlow = fillIdleIntensityArray(idleSystem, idleIntensityBuf);
      } else {
        idleIntensityBuf.fill(0, 0, cellCount);
      }

      // Spotlight pools via pre-rendered offscreen sprite (zero createRadialGradient per frame)
      if (!isOneShot && pointer.active > 0.02) {
        const haloAlpha = (pal.isDark ? 0.11 : 0.065) * pointer.active;
        blitSpotlightSprite(pointerHaloSprite, pointer.x, pointer.y, radius * 1.15, haloAlpha);
      }

      if (!isOneShot && touchState.active && touchState.opacity > 0.02) {
        const haloAlpha = (pal.isDark ? 0.135 : 0.082) * touchState.opacity * touchState.boost;
        blitSpotlightSprite(touchHaloSprite, touchState.x, touchState.y, touchRadius * 1.15, haloAlpha);
      }

      // Pass 1: Blit pre-rendered offscreen resting grid in 1–2 drawImage() calls
      blitWrappedOffscreen(restingGridCanvas, restingGridSpanH, driftY, isOneShot ? oneShotAlpha : 1);

      // Pass 2: Precompute wave distances into reusable Float32Array buffers & bucket active tiles
      const hasWaves = waves.length > 0;
      const hasTouch = !isOneShot && touchState.active;
      const fillingEntry = hasWaves ? findLatestFillingWave() : null;
      const fillingWaveId = fillingEntry ? fillingEntry.state.id : -1;

      if (hasWaves) {
        prepareStaticWaveDistances(
          waveDistanceCache,
          waves,
          cellCount,
          geometryEpoch * 10 + 1,
          driftY,
          (i) => cells[i].cx,
          (i) => wrappedYBuf[i] + cells[i].h * 0.5,
        );
      }

      resetLinkedBucketPool(fillPool);
      resetLinkedBucketPool(haloPool);
      resetLinkedBucketPool(borderPool);
      resetLinkedBucketPool(tickPool);
      resetLinkedBucketPool(idleBloomPool);

      let waveVisibleTotal = 0;
      let waveColoredCount = 0;

      for (let i = 0; i < cellCount; i++) {
        const cell = cells[i];
        const y = wrappedYBuf[i];
        if (y > height + cellSize) continue;

        const cy = y + cell.h * 0.5;
        let waveFill = 0;
        let waveCrest = 0;

        if (hasWaves) {
          const sampled = sampleWavesFromCache(waveDistanceCache, waves, i, fillingWaveId);
          waveFill = sampled.fill;
          waveCrest = sampled.crest;
          if (
            fillingEntry &&
            y + cell.h > 0 &&
            y < height &&
            cell.x + cell.w > 0 &&
            cell.x < width
          ) {
            waveVisibleTotal += 1;
            if (sampled.latestFillingReached) {
              waveColoredCount += 1;
            }
          }
        }

        let cursorEnergy = 0;
        let idleEnergy = 0;
        if (!isOneShot) {
          const pointerTarget =
            pointer.active > 0.01
              ? computeProximityFalloff(cell.cx - pointer.x, cy - pointer.y, radius) * pointer.active
              : 0;
          const touchEnergy = hasTouch
            ? sampleTouchSpotlightEnergy(touchState, cell.cx, cy, touchRadius)
            : 0;
          const target = Math.max(pointerTarget, Math.min(1, touchEnergy));
          cell.energy = stepCellEnergy(cell.energy, target, dt);
          const touchFloor = touchEnergy * (touchState.boost > 1.02 ? 0.92 : 0.72);
          cursorEnergy = Math.min(1.15, Math.max(cell.energy, touchFloor));
          idleEnergy = idleIntensityBuf[i];
        }

        const ambientOrCursor = Math.max(cursorEnergy, idleEnergy);
        const e = Math.max(ambientOrCursor, waveFill);
        if (e < 0.01 && waveCrest < 0.01) continue;

        const cIdx = cell.accentIndex;
        const hoverFill = ambientOrCursor * (pal.isDark ? 0.21 : 0.135);
        const waveTileFill =
          waveFill * (pal.isDark ? 0.185 : 0.145) + waveCrest * (pal.isDark ? 0.045 : 0.035);
        const fillAlpha = Math.min(0.26, Math.max(hoverFill, waveTileFill));
        const fillBucket = quantizeBucket(fillAlpha, 0.26, ALPHA_BUCKET_COUNT);
        pushToBucket(fillPool, cIdx * ALPHA_BUCKET_COUNT + fillBucket, i);

        if (idleEnergy > 0.08) {
          tileFillAlphaBuf[i] = idleEnergy * (pal.isDark ? 0.22 : 0.14);
          const bloomBucket = quantizeBucket(idleEnergy, 1, ALPHA_BUCKET_COUNT);
          pushToBucket(idleBloomPool, cIdx * ALPHA_BUCKET_COUNT + bloomBucket, i);
        }

        const haloAlpha = Math.min(0.32, e * (pal.isDark ? 0.24 : 0.16) + waveCrest * 0.1);
        const haloAccentIdx = waveCrest > 0.35 ? (cIdx + 1) % 3 : cIdx;
        const haloBucket = quantizeBucket(haloAlpha, 0.32, HALO_BUCKET_COUNT);
        pushToBucket(haloPool, haloAccentIdx * HALO_BUCKET_COUNT + haloBucket, i);

        const borderAlpha = Math.min(
          0.84,
          0.1 + e * (pal.isDark ? 0.72 : 0.58) + waveCrest * 0.16,
        );
        const borderBucket = quantizeBucket(borderAlpha - 0.1, 0.74, ALPHA_BUCKET_COUNT);
        pushToBucket(borderPool, cIdx * ALPHA_BUCKET_COUNT + borderBucket, i);

        if (e > 0.38) {
          const tickAlpha = Math.min(0.92, (e - 0.38) * 1.2 + waveCrest * 0.25);
          const tickBucket = quantizeBucket(tickAlpha - 0.12, 0.8, TICK_BUCKET_COUNT);
          pushToBucket(tickPool, cIdx * TICK_BUCKET_COUNT + tickBucket, i);
        }
      }

      // Batched Interior Fills (at most 30 fill() calls across all tiles)
      for (let b = 0; b < fillPool.bucketCount; b++) {
        let idx = fillPool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          const cell = cells[idx];
          const rx = cell.x | 0;
          const ry = Math.round(wrappedYBuf[idx]);
          ctx.rect(rx + 1, ry + 1, (cell.w | 0) - 1, (cell.h | 0) - 1);
          idx = fillPool.next[idx];
        }
        ctx.fillStyle = table.fill[b];
        ctx.fill();
      }

      // Idle glowing tile inner blooms using pre-rendered sprites
      for (let b = 0; b < idleBloomPool.bucketCount; b++) {
        let idx = idleBloomPool.heads[b];
        if (idx === -1) continue;
        const cIdx = (b / ALPHA_BUCKET_COUNT) | 0;
        const sprite = idleBloomSprites[cIdx];
        while (idx !== -1) {
          const cell = cells[idx];
          const ry = Math.round(wrappedYBuf[idx]);
          const prevAlpha = ctx.globalAlpha;
          ctx.globalAlpha = tileFillAlphaBuf[idx];
          ctx.drawImage(sprite, (cell.x | 0) + 1, ry + 1, (cell.w | 0) - 1, (cell.h | 0) - 1);
          ctx.globalAlpha = prevAlpha;
          idx = idleBloomPool.next[idx];
        }
      }

      // Batched Outer Halo Strokes (zero shadowBlur, at most 18 stroke() calls)
      for (let b = 0; b < haloPool.bucketCount; b++) {
        let idx = haloPool.heads[b];
        if (idx === -1) continue;
        const bucketIdx = b % HALO_BUCKET_COUNT;
        ctx.beginPath();
        while (idx !== -1) {
          const cell = cells[idx];
          const rx = cell.x | 0;
          const ry = Math.round(wrappedYBuf[idx]);
          ctx.rect(rx + 0.5, ry + 0.5, cell.w | 0, cell.h | 0);
          idx = haloPool.next[idx];
        }
        ctx.lineWidth = table.haloLineWidths[bucketIdx];
        ctx.strokeStyle = table.halo[b];
        ctx.stroke();
      }

      // Batched Crisp Illuminated Borders
      ctx.lineWidth = 1.4;
      for (let b = 0; b < borderPool.bucketCount; b++) {
        let idx = borderPool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          const cell = cells[idx];
          const rx = cell.x | 0;
          const ry = Math.round(wrappedYBuf[idx]);
          ctx.rect(rx + 0.5, ry + 0.5, cell.w | 0, cell.h | 0);
          idx = borderPool.next[idx];
        }
        ctx.strokeStyle = table.border[b];
        ctx.stroke();
      }

      // Batched Corner Vertex Ticks
      for (let b = 0; b < tickPool.bucketCount; b++) {
        let idx = tickPool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          const cell = cells[idx];
          const rx = cell.x | 0;
          const ry = Math.round(wrappedYBuf[idx]);
          ctx.rect(rx, ry, 5, 2);
          ctx.rect(rx, ry, 2, 5);
          idx = tickPool.next[idx];
        }
        ctx.fillStyle = table.tick[b];
        ctx.fill();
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
      const { table } = pal;
      const { diamonds, tileH, totalHeight } = isoGeo;
      const diamondCount = diamonds.length;
      const driftY = wrapOffset(scrollMotion.y * 0.16 + scrollMotion.velocity * 0.5, tileH);
      const radius = Math.min(265, Math.max(185, width * 0.18));
      const hasWaves = waves.length > 0;

      ensureScratchCapacity(diamondCount);

      visibleCount = 0;
      for (let i = 0; i < diamondCount; i++) {
        const d = diamonds[i];
        let cy = d.cy - driftY;
        if (cy + d.halfH < -tileH) cy += totalHeight;
        wrappedYBuf[i] = cy;
        if (cy + d.halfH >= 12 && cy - d.halfH <= height - 12 && d.cx >= 0 && d.cx <= width) {
          visibleIndicesBuf[visibleCount++] = i;
        }
      }

      stepIdleGlowSystem(
        idleSystem,
        dt,
        isIdle && !prefersReducedMotion,
        visibleIndicesBuf.subarray(0, visibleCount),
        OVERLAY_IDLE_CONFIGS.isometric,
      );
      const maxIdleGlow = fillIdleIntensityArray(idleSystem, idleIntensityBuf);

      if (touchState.active && touchState.opacity > 0.02) {
        const haloAlpha = (pal.isDark ? 0.125 : 0.075) * touchState.opacity * touchState.boost;
        blitSpotlightSprite(touchHaloSprite, touchState.x, touchState.y, touchRadius * 1.12, haloAlpha);
      }

      // Pass 1: Blit pre-rendered offscreen isometric mesh
      blitWrappedOffscreen(restingIsoCanvas, restingIsoSpanH, driftY, 1);

      // Pass 2: Precompute wave distances & batch diamonds into Int32Array buckets
      const hasTouch = touchState.active;
      const fillingEntry = hasWaves ? findLatestFillingWave() : null;
      const fillingWaveId = fillingEntry ? fillingEntry.state.id : -1;

      if (hasWaves) {
        prepareStaticWaveDistances(
          waveDistanceCache,
          waves,
          diamondCount,
          geometryEpoch * 10 + 2,
          driftY,
          (i) => diamonds[i].cx,
          (i) => wrappedYBuf[i],
        );
      }

      resetLinkedBucketPool(fillPool);
      resetLinkedBucketPool(haloPool);
      resetLinkedBucketPool(borderPool);
      resetLinkedBucketPool(spinePool);

      let waveVisibleTotal = 0;
      let waveColoredCount = 0;

      for (let i = 0; i < diamondCount; i++) {
        const d = diamonds[i];
        const cy = wrappedYBuf[i];
        if (cy - d.halfH > height + tileH) continue;

        let waveFill = 0;
        let waveCrest = 0;
        if (hasWaves) {
          const sampled = sampleWavesFromCache(waveDistanceCache, waves, i, fillingWaveId);
          waveFill = sampled.fill;
          waveCrest = sampled.crest;
          if (fillingEntry && cy >= 0 && cy <= height && d.cx >= 0 && d.cx <= width) {
            waveVisibleTotal += 1;
            if (sampled.latestFillingReached) {
              waveColoredCount += 1;
            }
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
        const idleEnergy = idleIntensityBuf[i];

        const ambientOrCursor = Math.max(activeDiamondEnergy, idleEnergy);
        const e = Math.max(ambientOrCursor, waveFill);
        if (e < 0.012 && waveCrest < 0.012) continue;

        const cIdx = d.accentIndex;
        const fillAlpha = Math.min(
          0.25,
          Math.max(
            ambientOrCursor * (pal.isDark ? 0.195 : 0.125),
            waveFill * (pal.isDark ? 0.175 : 0.135) + waveCrest * 0.04,
          ),
        );
        const fillBucket = quantizeBucket(fillAlpha, 0.25, ALPHA_BUCKET_COUNT);
        pushToBucket(fillPool, cIdx * ALPHA_BUCKET_COUNT + fillBucket, i);

        const haloAlpha = Math.min(0.3, e * (pal.isDark ? 0.22 : 0.15) + waveCrest * 0.08);
        const haloBucket = quantizeBucket(haloAlpha, 0.3, HALO_BUCKET_COUNT);
        pushToBucket(haloPool, cIdx * HALO_BUCKET_COUNT + haloBucket, i);

        const borderAlpha = Math.min(
          0.82,
          0.1 + e * (pal.isDark ? 0.7 : 0.56) + waveCrest * 0.15,
        );
        const borderBucket = quantizeBucket(borderAlpha - 0.1, 0.72, ALPHA_BUCKET_COUNT);
        pushToBucket(borderPool, cIdx * ALPHA_BUCKET_COUNT + borderBucket, i);

        if (d.hasSpine) {
          const spinePower = Math.max(waveFill, idleEnergy, activeDiamondEnergy * 0.7);
          if (spinePower > 0.14) {
            const spineAlpha = Math.min(0.65, spinePower * 0.52);
            const spineBucket = quantizeBucket(spineAlpha, 0.65, ALPHA_BUCKET_COUNT);
            pushToBucket(spinePool, cIdx * ALPHA_BUCKET_COUNT + spineBucket, i);
          }
        }
      }

      // Batched Diamond Fills
      for (let b = 0; b < fillPool.bucketCount; b++) {
        let idx = fillPool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          const d = diamonds[idx];
          const cy = Math.round(wrappedYBuf[idx]);
          ctx.moveTo(d.cx, cy - d.halfH);
          ctx.lineTo(d.cx + d.halfW, cy);
          ctx.lineTo(d.cx, cy + d.halfH);
          ctx.lineTo(d.cx - d.halfW, cy);
          ctx.closePath();
          idx = fillPool.next[idx];
        }
        ctx.fillStyle = table.fill[b];
        ctx.fill();
      }

      // Batched Diamond Halos
      for (let b = 0; b < haloPool.bucketCount; b++) {
        let idx = haloPool.heads[b];
        if (idx === -1) continue;
        const bucketIdx = b % HALO_BUCKET_COUNT;
        ctx.beginPath();
        while (idx !== -1) {
          const d = diamonds[idx];
          const cy = Math.round(wrappedYBuf[idx]);
          ctx.moveTo(d.cx, cy - d.halfH);
          ctx.lineTo(d.cx + d.halfW, cy);
          ctx.lineTo(d.cx, cy + d.halfH);
          ctx.lineTo(d.cx - d.halfW, cy);
          ctx.closePath();
          idx = haloPool.next[idx];
        }
        ctx.lineWidth = table.haloLineWidths[bucketIdx];
        ctx.strokeStyle = table.halo[b];
        ctx.stroke();
      }

      // Batched Diamond Crisp Borders
      ctx.lineWidth = 1.4;
      for (let b = 0; b < borderPool.bucketCount; b++) {
        let idx = borderPool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          const d = diamonds[idx];
          const cy = Math.round(wrappedYBuf[idx]);
          ctx.moveTo(d.cx, cy - d.halfH);
          ctx.lineTo(d.cx + d.halfW, cy);
          ctx.lineTo(d.cx, cy + d.halfH);
          ctx.lineTo(d.cx - d.halfW, cy);
          ctx.closePath();
          idx = borderPool.next[idx];
        }
        ctx.strokeStyle = table.border[b];
        ctx.stroke();
      }

      // Batched Diamond Spines
      ctx.lineWidth = 1.1;
      for (let b = 0; b < spinePool.bucketCount; b++) {
        let idx = spinePool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          const d = diamonds[idx];
          const cy = Math.round(wrappedYBuf[idx]);
          ctx.moveTo(d.cx, cy - d.halfH);
          ctx.lineTo(d.cx, cy + d.halfH);
          idx = spinePool.next[idx];
        }
        ctx.strokeStyle = table.intense[b];
        ctx.stroke();
      }

      if (fillingEntry) {
        reportWaveTileProgress(fillingEntry, waveVisibleTotal, waveColoredCount);
      }

      syncIdleDataAttrs(isIdle, idleSystem.sparks.length, maxIdleGlow);
    };

    const drawConstellation = (dt: number, isIdle: boolean, waves: readonly OverlayWaveState[]) => {
      const pal = paletteRef.current;
      const { table } = pal;
      const { nodes, linkDistance } = constellationGeo;
      const nodeCount = nodes.length;
      const linkSq = linkDistance * linkDistance;
      const radius = Math.min(280, Math.max(200, width * 0.2));
      const scrollShiftY = scrollMotion.velocity * 0.12;
      const hasWaves = waves.length > 0;
      const hasTouch = touchState.active;

      ensureScratchCapacity(nodeCount);
      if (nodeWaveFillBuf.length < nodeCount) {
        nodeWaveFillBuf = new Float32Array(nodeCount);
        nodeWaveCrestBuf = new Float32Array(nodeCount);
        nodeTouchFloorBuf = new Float32Array(nodeCount);
      }

      if (hasTouch && touchState.opacity > 0.02) {
        const haloAlpha = (pal.isDark ? 0.11 : 0.065) * touchState.opacity * touchState.boost;
        blitSpotlightSprite(touchHaloSprite, touchState.x, touchState.y, touchRadius * 1.05, haloAlpha);
      }

      const fillingEntry = hasWaves ? findLatestFillingWave() : null;
      let waveVisibleTotal = 0;
      let waveColoredCount = 0;
      visibleCount = 0;

      for (let i = 0; i < nodeCount; i++) {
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
          visibleIndicesBuf[visibleCount++] = i;
        }

        let waveFill = 0;
        let waveCrest = 0;
        if (hasWaves) {
          const sample = sampleActiveWaves(n.x, n.y, waves);
          waveFill = sample.fill;
          waveCrest = sample.crest;
          if (fillingEntry && n.x >= 0 && n.x <= width && n.y >= 0 && n.y <= height) {
            waveVisibleTotal += 1;
            const single =
              waves.length === 1
                ? sample
                : sampleActiveWaves(n.x, n.y, [fillingEntry.state]);
            if (single.fill >= 0.08) {
              waveColoredCount += 1;
            }
          }
        }
        nodeWaveFillBuf[i] = waveFill;
        nodeWaveCrestBuf[i] = waveCrest;

        const pointerTarget =
          pointer.active > 0.01
            ? computeProximityFalloff(n.x - pointer.x, n.y - pointer.y, radius) * pointer.active
            : 0;
        const touchEnergy = hasTouch
          ? sampleTouchSpotlightEnergy(touchState, n.x, n.y, touchRadius)
          : 0;
        const target = Math.max(pointerTarget, Math.min(1, touchEnergy));
        n.energy = stepCellEnergy(n.energy, target, dt);
        nodeTouchFloorBuf[i] = Math.min(
          1.15,
          Math.max(n.energy, touchEnergy * (touchState.boost > 1.02 ? 0.92 : 0.72)),
        );
      }

      if (fillingEntry) {
        reportWaveTileProgress(fillingEntry, waveVisibleTotal, waveColoredCount);
      }

      stepIdleGlowSystem(
        idleSystem,
        dt,
        isIdle && !prefersReducedMotion,
        visibleIndicesBuf.subarray(0, visibleCount),
        OVERLAY_IDLE_CONFIGS.constellation,
      );
      const maxIdleGlow = fillIdleIntensityArray(idleSystem, idleIntensityBuf);

      // Bucket triangulation edges into resting vs illuminated passes
      resetLinkedBucketPool(restingEdgePool);
      resetLinkedBucketPool(activeEdgePool);
      let edgeIdx = 0;

      for (let i = 0; i < nodeCount; i++) {
        const a = nodes[i];
        const aEnergy = Math.max(nodeTouchFloorBuf[i], idleIntensityBuf[i], nodeWaveFillBuf[i]);
        for (let j = i + 1; j < nodeCount; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > linkSq || edgeIdx >= maxConstellationEdges) continue;

          const proxFactor = 1 - Math.sqrt(distSq) / linkDistance;
          const bEnergy = Math.max(nodeTouchFloorBuf[j], idleIntensityBuf[j], nodeWaveFillBuf[j]);
          const pairEnergy = Math.max(aEnergy, bEnergy);
          const pairCrest = Math.max(nodeWaveCrestBuf[i], nodeWaveCrestBuf[j]);

          edgeStartX[edgeIdx] = a.x;
          edgeStartY[edgeIdx] = a.y;
          edgeEndX[edgeIdx] = b.x;
          edgeEndY[edgeIdx] = b.y;
          edgeCrest[edgeIdx] = pairCrest;

          if (pairEnergy > 0.04) {
            const cIdx = aEnergy >= bEnergy ? a.accentIndex : b.accentIndex;
            const alpha = Math.min(
              0.76,
              proxFactor * (0.1 + pairEnergy * (pal.isDark ? 0.62 : 0.48) + pairCrest * 0.2),
            );
            const bucket = quantizeBucket(alpha, 0.76, ALPHA_BUCKET_COUNT);
            pushToBucket(activeEdgePool, cIdx * ALPHA_BUCKET_COUNT + bucket, edgeIdx);
          } else {
            const restBucket = quantizeBucket(proxFactor, 1, RESTING_EDGE_BUCKETS);
            pushToBucket(restingEdgePool, restBucket, edgeIdx);
          }
          edgeIdx += 1;
        }
      }

      // Render batched resting edges (at most 4 stroke() calls)
      ctx.lineWidth = 0.9;
      for (let b = 0; b < RESTING_EDGE_BUCKETS; b++) {
        let idx = restingEdgePool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          ctx.moveTo(edgeStartX[idx], edgeStartY[idx]);
          ctx.lineTo(edgeEndX[idx], edgeEndY[idx]);
          idx = restingEdgePool.next[idx];
        }
        ctx.strokeStyle = table.restingEdge[b];
        ctx.stroke();
      }

      // Render batched illuminated edges
      ctx.lineWidth = 1.35;
      for (let b = 0; b < activeEdgePool.bucketCount; b++) {
        let idx = activeEdgePool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          ctx.moveTo(edgeStartX[idx], edgeStartY[idx]);
          ctx.lineTo(edgeEndX[idx], edgeEndY[idx]);
          idx = activeEdgePool.next[idx];
        }
        ctx.strokeStyle = table.intense[b];
        ctx.stroke();
      }

      // Pointer & touch vector links + node halos/cores batched cleanly
      resetLinkedBucketPool(nodeGlowPool);
      resetLinkedBucketPool(nodeCorePool);
      ctx.beginPath();
      let hasRestingNodes = false;

      for (let i = 0; i < nodeCount; i++) {
        const n = nodes[i];
        const accent = pal.accents[n.accentIndex];
        const touchNodeEnergy = nodeTouchFloorBuf[i];
        const e = Math.max(touchNodeEnergy, idleIntensityBuf[i], nodeWaveFillBuf[i]);
        const crest = nodeWaveCrestBuf[i];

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
          const glowAlpha = Math.min(0.32, e * 0.24 + crest * 0.12);
          const gBucket = quantizeBucket(glowAlpha, 0.32, HALO_BUCKET_COUNT);
          pushToBucket(nodeGlowPool, n.accentIndex * HALO_BUCKET_COUNT + gBucket, i);

          if (idleIntensityBuf[i] > 0.12) {
            ctx.beginPath();
            ctx.arc(n.x, n.y, n.radius + 4.5 * idleIntensityBuf[i], 0, Math.PI * 2);
            ctx.strokeStyle = rgba(accent, Math.min(0.72, idleIntensityBuf[i] * 0.62));
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          const coreAlpha = Math.min(0.98, 0.34 + e * 0.66);
          const cBucket = quantizeBucket(coreAlpha, 0.98, ALPHA_BUCKET_COUNT);
          pushToBucket(nodeCorePool, n.accentIndex * ALPHA_BUCKET_COUNT + cBucket, i);
        } else {
          hasRestingNodes = true;
        }
      }

      // Single batched draw for all resting nodes
      if (hasRestingNodes) {
        ctx.beginPath();
        for (let i = 0; i < nodeCount; i++) {
          const e = Math.max(nodeTouchFloorBuf[i], idleIntensityBuf[i], nodeWaveFillBuf[i]);
          if (e > 0.04) continue;
          const n = nodes[i];
          ctx.moveTo(n.x + n.radius, n.y);
          ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        }
        ctx.fillStyle = table.baseNodeFill;
        ctx.fill();
      }

      // Batched active node outer glows
      for (let b = 0; b < nodeGlowPool.bucketCount; b++) {
        let idx = nodeGlowPool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          const n = nodes[idx];
          const e = Math.max(nodeTouchFloorBuf[idx], idleIntensityBuf[idx], nodeWaveFillBuf[idx]);
          const r = n.radius + 9.5 * e + nodeWaveCrestBuf[idx] * 4;
          ctx.moveTo(n.x + r, n.y);
          ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
          idx = nodeGlowPool.next[idx];
        }
        ctx.fillStyle = table.nodeGlow[b];
        ctx.fill();
      }

      // Batched active node bright cores
      for (let b = 0; b < nodeCorePool.bucketCount; b++) {
        let idx = nodeCorePool.heads[b];
        if (idx === -1) continue;
        ctx.beginPath();
        while (idx !== -1) {
          const n = nodes[idx];
          const e = Math.max(nodeTouchFloorBuf[idx], idleIntensityBuf[idx], nodeWaveFillBuf[idx]);
          const r = n.radius + e * 2 + nodeWaveCrestBuf[idx] * 0.9;
          ctx.moveTo(n.x + r, n.y);
          ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
          idx = nodeCorePool.next[idx];
        }
        ctx.fillStyle = table.intense[b];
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
      const { table } = pal;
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

      ensureScratchCapacity(rings.length);
      for (let i = 0; i < rings.length; i++) {
        visibleIndicesBuf[i] = i;
      }
      stepIdleGlowSystem(
        idleSystem,
        dt,
        isIdle && !prefersReducedMotion,
        visibleIndicesBuf.subarray(0, rings.length),
        OVERLAY_IDLE_CONFIGS.radial,
      );
      const maxIdleGlow = fillIdleIntensityArray(idleSystem, idleIntensityBuf, idleAngleBuf);

      if (hasTouch && touchState.opacity > 0.02) {
        const haloAlpha = (pal.isDark ? 0.115 : 0.065) * touchState.opacity * touchState.boost;
        blitSpotlightSprite(touchHaloSprite, touchState.x, touchState.y, touchRadius * 1.1, haloAlpha);
      }

      // Blit pre-rendered architectural crosshair axes
      ctx.drawImage(restingRadialCanvas, 0, 0, width, height);

      // Batched Blueprint crosshair (+) lattice
      const fillingEntry = hasWaves ? findLatestFillingWave() : null;
      const fillingWaveId = fillingEntry ? fillingEntry.state.id : -1;
      let waveVisibleTotal = 0;
      let waveColoredCount = 0;

      if (hasWaves || pointer.active > 0.02 || hasTouch) {
        const arm = 7;
        if (hasWaves) {
          prepareStaticWaveDistances(
            waveDistanceCache,
            waves,
            crosshairCount,
            geometryEpoch * 10 + 4,
            0,
            (i) => crosshairX[i],
            (i) => crosshairY[i],
          );
        }
        resetLinkedBucketPool(crosshairPool);

        for (let i = 0; i < crosshairCount; i++) {
          const gx = crosshairX[i];
          const gy = crosshairY[i];
          let waveFill = 0;
          let waveCrest = 0;

          if (hasWaves) {
            const sampled = sampleWavesFromCache(waveDistanceCache, waves, i, fillingWaveId);
            waveFill = sampled.fill;
            waveCrest = sampled.crest;
            if (fillingEntry) {
              waveVisibleTotal += 1;
              if (sampled.latestFillingReached) {
                waveColoredCount += 1;
              }
            }
          }

          const pointerGlow =
            pointer.active > 0.02
              ? computeProximityFalloff(gx - pointer.x, gy - pointer.y, pointerRadialPool) *
                pointer.active
              : 0;
          const touchGlow = hasTouch
            ? sampleTouchSpotlightEnergy(touchState, gx, gy, touchRadius)
            : 0;
          const localFill = Math.max(waveFill, pointerGlow * 0.85, Math.min(1, touchGlow));
          if (localFill < 0.03) continue;

          const cIdx = Math.abs(Math.round(gx + gy)) % 3;
          crosshairFlareArm[i] = arm + waveCrest * 5 + Math.max(pointerGlow, touchGlow) * 3.5;
          crosshairLineW[i] = 1.2 + waveCrest * 0.8 + Math.min(0.6, touchGlow * 0.45);
          const alpha = Math.min(
            0.82,
            localFill * (pal.isDark ? 0.62 : 0.5) + waveCrest * 0.22,
          );
          const bucket = quantizeBucket(alpha, 0.82, ALPHA_BUCKET_COUNT);
          pushToBucket(crosshairPool, cIdx * ALPHA_BUCKET_COUNT + bucket, i);
        }

        ctx.lineWidth = 1.45;
        for (let b = 0; b < crosshairPool.bucketCount; b++) {
          let idx = crosshairPool.heads[b];
          if (idx === -1) continue;
          ctx.beginPath();
          while (idx !== -1) {
            const gx = crosshairX[idx];
            const gy = crosshairY[idx];
            const flare = crosshairFlareArm[idx];
            ctx.moveTo(gx - flare, gy);
            ctx.lineTo(gx + flare, gy);
            ctx.moveTo(gx, gy - flare);
            ctx.lineTo(gx, gy + flare);
            idx = crosshairPool.next[idx];
          }
          ctx.strokeStyle = table.intense[b];
          ctx.stroke();
        }
      }

      if (fillingEntry) {
        reportWaveTileProgress(fillingEntry, waveVisibleTotal, waveColoredCount);
      }

      let activeDash = false;
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];
        const rotation =
          ring.arcOffset +
          scrollAngle * ring.speedFactor +
          (prefersReducedMotion ? 0 : elapsed * 0.03 * ring.speedFactor);
        const accent = pal.accents[ring.accentIndex];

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

        const idleRingEnergy = idleIntensityBuf[i];
        const idleAngle = idleAngleBuf[i];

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

        // Full base hairline ring (avoids ctx.save()/ctx.restore() overhead)
        if (ring.dash.length > 0) {
          ctx.setLineDash(ring.dash);
          activeDash = true;
        } else if (activeDash) {
          ctx.setLineDash([]);
          activeDash = false;
        }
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

        if (activeDash) {
          ctx.setLineDash([]);
          activeDash = false;
        }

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

        if (idleRingEnergy > 0.02) {
          const sweepAngle = idleAngle + elapsed * 0.16 * ring.speedFactor;
          const halfSpan = 0.34 + idleRingEnergy * 0.44;

          ctx.beginPath();
          ctx.arc(centerX, centerY, ring.radius, sweepAngle - halfSpan, sweepAngle + halfSpan);
          ctx.lineWidth = 6.0;
          ctx.strokeStyle = rgba(accent, idleRingEnergy * (pal.isDark ? 0.26 : 0.18));
          ctx.stroke();
          ctx.lineWidth = 2.0;
          ctx.strokeStyle = rgba(accent, idleRingEnergy * (pal.isDark ? 0.86 : 0.68));
          ctx.stroke();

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

    // --- Unified GSAP Ticker + Visibility & Viewport-Intersection Pacing ---
    let tickerActive = false;
    let isInViewport = true;
    let lastTime = performance.now();
    const startTime = lastTime;

    const detachTicker = () => {
      if (tickerActive) {
        gsap.ticker.remove(onTicker);
        tickerActive = false;
      }
    };

    const onTicker = () => {
      const now = performance.now();
      const hasWaves = activeWaves.length > 0;
      if (
        document.hidden ||
        !isInViewport ||
        (overlayRef.current === "none" && !hasWaves) ||
        (prefersReducedMotion && !hasWaves)
      ) {
        detachTicker();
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

      const rawDt = Math.max(0.0005, (now - lastTime) / 1000);
      const dt = Math.min(0.05, rawDt);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      stepTouchSpotlight(touchState, Math.min(0.1, rawDt));
      syncTouchDataAttrs();

      // Frame-rate-independent scroll velocity decay (matches 0.90/frame @ 60Hz cleanly at 90Hz/120Hz)
      if (Math.abs(scrollMotion.velocity) > 0.05 && now - lastScrollTime > 90) {
        scrollMotion.velocity *= Math.exp(-6.3 * dt);
      }

      const isIdle =
        !touchState.touching &&
        now - lastActivityTime >= IDLE_DELAY_MS &&
        Math.abs(scrollMotion.velocity) < 0.2;
      if (isIdle && !wasIdle) {
        wasIdle = true;
        setPointerActive(0);
      } else if (!isIdle && wasIdle) {
        wasIdle = false;
      }

      drawFrame(dt, elapsed, isIdle);
    };

    const syncLoopState = () => {
      const hasWaves = activeWaves.length > 0;
      if (document.hidden || !isInViewport) {
        detachTicker();
        setRenderState("paused");
        return;
      }
      if (overlayRef.current === "none" && !hasWaves) {
        detachTicker();
        resetTouchSpotlight(touchState);
        syncTouchDataAttrs();
        ctx.clearRect(0, 0, width, height);
        setRenderState("paused");
        return;
      }
      if (prefersReducedMotion && !hasWaves) {
        detachTicker();
        drawFrame(0.016, 0, false);
        setRenderState("static");
        return;
      }
      if (!tickerActive) {
        lastTime = performance.now();
        setRenderState("active");
        gsap.ticker.add(onTicker);
        tickerActive = true;
      }
    };

    const triggerWave = (origin: OverlayWaveOrigin) => {
      waveSeq += 1;
      const oneShotGrid = overlayRef.current === "none";
      const waveState = createOverlayWave(waveSeq, origin, width, height, oneShotGrid);

      for (let i = 0; i < activeWaves.length; i++) {
        activeWaves[i].haptics.hapticsFinished = true;
      }

      const hapticsTracker = createWaveHapticTracker(
        waveState.source,
        performance.now(),
        waveState.source === "manual",
      );

      const timeline = gsap.timeline({
        onComplete: () => {
          hapticsTracker.hapticsFinished = true;
          activeWaves = activeWaves.filter((entry) => entry.state.id !== waveState.id);
          syncWaveDataAttr();
          syncLoopState();
        },
      });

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

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInViewport = entry.isIntersecting;
          syncLoopState();
        },
        { threshold: 0.01 },
      );
      intersectionObserver.observe(canvas);
    }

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

    const onOverlaySync = () => {
      if (overlayRef.current === "none") {
        cancelWaveHapticsRef.current?.(true);
      }
      syncLoopState();
    };
    const onThemeSync = (event: Event) => {
      const detail = (event as CustomEvent<{ mode?: "light" | "dark" }>).detail;
      const nextMode: "light" | "dark" =
        detail?.mode ?? (document.documentElement.classList.contains("dark") ? "dark" : "light");
      paletteRef.current = readCanvasPalette(nextMode);
      rebuildAllCaches();
      if (overlayRef.current !== "none" && !document.hidden && isInViewport) {
        drawFrame(0.016, (performance.now() - startTime) / 1000, false);
      }
      syncLoopState();
    };
    window.addEventListener("geo-bg:sync", onOverlaySync);
    window.addEventListener(THEME_SYNC_EVENT, onThemeSync);

    syncLoopState();

    return () => {
      registerOverlayWaveHandler(null);
      rebuildSpritesAndCacheRef.current = null;
      cancelWaveHapticsRef.current?.(false);
      cancelWaveHapticsRef.current = null;
      activeWaves.forEach((entry) => {
        entry.haptics.hapticsFinished = true;
        entry.timeline.kill();
      });
      activeWaves = [];
      idleSystem.sparks.length = 0;
      resetTouchSpotlight(touchState);
      detachTicker();
      intersectionObserver?.disconnect();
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
      window.removeEventListener(THEME_SYNC_EVENT, onThemeSync);
      gsap.killTweensOf(pointer);
      gsap.killTweensOf(scrollMotion);
    };
  }, []);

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
