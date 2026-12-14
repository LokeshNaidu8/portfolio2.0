/**
 * Pure geometric math, precomputed layout builders, and color utilities for
 * the interactive <canvas id="geo-bg-canvas"> background overlay system.
 *
 * Kept 100% DOM-free so every geometry generator, hit-falloff formula, and
 * storage parser can be verified deterministically with node:test.
 */

export type GeoOverlayId = "grid" | "isometric" | "constellation" | "radial" | "none";

export interface GeoOverlayMeta {
  id: GeoOverlayId;
  label: string;
  shortLabel: string;
  description: string;
}

export const OVERLAY_STORAGE_KEY = "loki.portfolio.v2.overlay";
export const DEFAULT_OVERLAY: GeoOverlayId = "grid";

export const GEO_OVERLAYS: readonly GeoOverlayMeta[] = [
  {
    id: "grid",
    label: "Modular Lumen Grid",
    shortLabel: "Grid",
    description: "Architectural modular cells with cursor glow & smooth decay",
  },
  {
    id: "isometric",
    label: "Isometric Wireframe Mesh",
    shortLabel: "Isometric",
    description: "30° isometric diamond lattice shifting depth on scroll",
  },
  {
    id: "constellation",
    label: "Geometric Node Network",
    shortLabel: "Nodes",
    description: "Drifting vertices linked by hairline vectors near pointer",
  },
  {
    id: "radial",
    label: "Concentric Crosshairs",
    shortLabel: "Radial",
    description: "Architectural compass arcs & ticks rotating with scroll",
  },
  {
    id: "none",
    label: "None (Off)",
    shortLabel: "Off",
    description: "Clears canvas and pauses animation loop to save resources",
  },
] as const;

export function isValidOverlayId(value: unknown): value is GeoOverlayId {
  return (
    value === "grid" ||
    value === "isometric" ||
    value === "constellation" ||
    value === "radial" ||
    value === "none"
  );
}

export function parseStoredOverlay(raw: string | null | undefined): GeoOverlayId {
  if (!raw) return DEFAULT_OVERLAY;
  const trimmed = raw.trim().replace(/^"|"$/g, "");
  return isValidOverlayId(trimmed) ? trimmed : DEFAULT_OVERLAY;
}

/** Deterministic PRNG (mulberry32) so layouts never jitter across resizes or SSR */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RgbTuple {
  r: number;
  g: number;
  b: number;
}

/** Convert CSS HSL triple string ("190 92% 54%") to RGB channels (0–255) */
export function hslTokenToRgb(token: string, fallback: RgbTuple = { r: 56, g: 189, b: 248 }): RgbTuple {
  const match = token.trim().match(/^(-?\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/);
  if (!match) return fallback;

  const h = (((parseFloat(match[1]) % 360) + 360) % 360) / 360;
  const s = Math.min(1, Math.max(0, parseFloat(match[2]) / 100));
  const l = Math.min(1, Math.max(0, parseFloat(match[3]) / 100));

  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  return {
    r: Math.round(hue2rgb(h + 1 / 3) * 255),
    g: Math.round(hue2rgb(h) * 255),
    b: Math.round(hue2rgb(h - 1 / 3) * 255),
  };
}

export function rgba(rgb: RgbTuple, alpha: number): string {
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a.toFixed(3)})`;
}

/**
 * 1. MODULAR LUMEN GRID
 * Precomputes architectural rectangular cells (1x1 squares mixed with occasional
 * 2x1, 1x2, and 2x2 merged blocks — matching the reference architectural grid).
 */
export interface GridCell {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  accentIndex: 0 | 1 | 2;
  /** Live energy 0..1 for smooth ease-out luminous trail */
  energy: number;
  /** Subtle ambient breathing phase */
  phase: number;
}

export interface GridGeometry {
  cellSize: number;
  totalWidth: number;
  totalHeight: number;
  cells: GridCell[];
}

export function buildModularGrid(
  viewportWidth: number,
  viewportHeight: number,
  seed = 1337,
): GridGeometry {
  const cellSize = viewportWidth < 640 ? 64 : viewportWidth < 1200 ? 80 : 88;
  const cols = Math.ceil(viewportWidth / cellSize) + 2;
  // Extra vertical rows allow seamless tile-wrapping when drifting on scroll
  const rows = Math.ceil(viewportHeight / cellSize) + 4;
  const occupied = new Uint8Array(cols * rows);
  const rand = createSeededRng(seed);
  const cells: GridCell[] = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      if (occupied[idx]) continue;

      // Decide modular span (mostly crisp 1x1, with curated 2x1 / 1x2 / 2x2 blocks)
      const roll = rand();
      let spanC = 1;
      let spanR = 1;

      if (
        roll > 0.89 &&
        col + 1 < cols &&
        row + 1 < rows &&
        !occupied[row * cols + (col + 1)] &&
        !occupied[(row + 1) * cols + col] &&
        !occupied[(row + 1) * cols + (col + 1)]
      ) {
        spanC = 2;
        spanR = 2;
      } else if (roll > 0.77 && col + 1 < cols && !occupied[row * cols + (col + 1)]) {
        spanC = 2;
      } else if (roll > 0.68 && row + 1 < rows && !occupied[(row + 1) * cols + col]) {
        spanR = 2;
      }

      for (let dr = 0; dr < spanR; dr++) {
        for (let dc = 0; dc < spanC; dc++) {
          occupied[(row + dr) * cols + (col + dc)] = 1;
        }
      }

      const x = col * cellSize;
      const y = row * cellSize;
      const w = spanC * cellSize;
      const h = spanR * cellSize;

      // Distribute the 3 theme accents deterministically across neighboring cells
      // so cursor hover produces the rich cyan/amber/violet tri-tone glow cluster
      const accentIndex = (((col * 7 + row * 13 + Math.floor(rand() * 3)) % 3) as 0 | 1 | 2);

      cells.push({
        x,
        y,
        w,
        h,
        cx: x + w * 0.5,
        cy: y + h * 0.5,
        accentIndex,
        energy: 0,
        phase: rand() * Math.PI * 2,
      });
    }
  }

  return {
    cellSize,
    totalWidth: cols * cellSize,
    totalHeight: rows * cellSize,
    cells,
  };
}

/**
 * 2. ISOMETRIC WIREFRAME MESH
 * Precomputes a 30° isometric diamond/cube lattice covering the viewport.
 */
export interface IsoDiamond {
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
  accentIndex: 0 | 1 | 2;
  hasSpine: boolean;
  energy: number;
}

export interface IsoGeometry {
  tileW: number;
  tileH: number;
  totalHeight: number;
  diamonds: IsoDiamond[];
}

export function buildIsometricMesh(
  viewportWidth: number,
  viewportHeight: number,
  seed = 2048,
): IsoGeometry {
  const halfW = viewportWidth < 640 ? 46 : 62;
  const halfH = Math.round(halfW * 0.577); // tan(30°)
  const tileW = halfW * 2;
  const tileH = halfH * 2;
  const cols = Math.ceil(viewportWidth / tileW) + 3;
  const rows = Math.ceil(viewportHeight / halfH) + 6;
  const rand = createSeededRng(seed);
  const diamonds: IsoDiamond[] = [];

  for (let row = -1; row < rows; row++) {
    const offsetX = row % 2 === 0 ? 0 : halfW;
    for (let col = -1; col < cols; col++) {
      const cx = col * tileW + offsetX;
      const cy = row * halfH;
      const accentIndex = ((Math.abs(col * 3 + row * 5) % 3) as 0 | 1 | 2);
      diamonds.push({
        cx,
        cy,
        halfW,
        halfH,
        accentIndex,
        hasSpine: rand() > 0.45,
        energy: 0,
      });
    }
  }

  return {
    tileW,
    tileH,
    totalHeight: rows * halfH,
    diamonds,
  };
}

/**
 * 3. GEOMETRIC NODE NETWORK (CONSTELLATION)
 * Precomputes sparse drifting architectural vertices and link thresholds.
 */
export interface ConstellationNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  accentIndex: 0 | 1 | 2;
  energy: number;
}

export interface ConstellationGeometry {
  linkDistance: number;
  nodes: ConstellationNode[];
}

export function buildConstellation(
  viewportWidth: number,
  viewportHeight: number,
  seed = 4096,
): ConstellationGeometry {
  const area = Math.max(1, viewportWidth * viewportHeight);
  const count = Math.min(72, Math.max(26, Math.round(area / 22000)));
  const linkDistance = viewportWidth < 640 ? 125 : 165;
  const rand = createSeededRng(seed);
  const nodes: ConstellationNode[] = [];

  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    const speed = 0.08 + rand() * 0.16;
    nodes.push({
      x: rand() * viewportWidth,
      y: rand() * viewportHeight,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 1.4 + rand() * 1.3,
      accentIndex: ((i % 3) as 0 | 1 | 2),
      energy: 0,
    });
  }

  return { linkDistance, nodes };
}

/**
 * 4. CONCENTRIC CROSSHAIRS (RADIAL)
 * Precomputes architectural compass rings and degree tick descriptors.
 */
export interface RadialRing {
  radius: number;
  tickCount: number;
  dash: number[];
  speedFactor: number;
  accentIndex: 0 | 1 | 2;
  arcSpan: number;
  arcOffset: number;
}

export interface RadialGeometry {
  centerX: number;
  centerY: number;
  rings: RadialRing[];
}

export function buildRadialCrosshairs(
  viewportWidth: number,
  viewportHeight: number,
): RadialGeometry {
  const maxDim = Math.max(viewportWidth, viewportHeight);
  const ringCount = viewportWidth < 640 ? 6 : 8;
  const step = Math.round((maxDim * 0.62) / ringCount);
  const rings: RadialRing[] = [];

  for (let i = 0; i < ringCount; i++) {
    const radius = Math.max(76, (i + 1) * step);
    rings.push({
      radius,
      tickCount: i % 2 === 0 ? 36 : 72,
      dash: i % 3 === 1 ? [4, 10] : [],
      speedFactor: (i % 2 === 0 ? 1 : -1) * (0.28 + i * 0.09),
      accentIndex: ((i % 3) as 0 | 1 | 2),
      arcSpan: Math.PI * (0.35 + (i % 3) * 0.18),
      arcOffset: i * 1.15,
    });
  }

  return {
    centerX: viewportWidth * 0.56,
    centerY: viewportHeight * 0.44,
    rings,
  };
}

/**
 * Smooth quadratic radial falloff (0 outside radius, 1 at center).
 */
export function computeProximityFalloff(
  dx: number,
  dy: number,
  radius: number,
): number {
  if (radius <= 0) return 0;
  const distSq = dx * dx + dy * dy;
  const rSq = radius * radius;
  if (distSq >= rSq) return 0;
  const normalized = 1 - Math.sqrt(distSq) / radius;
  return normalized * normalized * (3 - 2 * normalized); // smoothstep
}

/**
 * Exponential energy update: fast attack when cursor approaches, smooth ease-out decay when leaving.
 */
export function stepCellEnergy(
  current: number,
  target: number,
  dtSec: number,
): number {
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  const rate = target > current ? 14 : 3.2; // crisp light-up, smooth lingering glow decay
  const alpha = 1 - Math.exp(-rate * clampedDt);
  const next = current + (target - current) * alpha;
  return next < 0.002 && target === 0 ? 0 : Math.min(1, Math.max(0, next));
}

/**
 * Wrap a coordinate smoothly inside [0, span) for seamless infinite scroll drift.
 */
export function wrapOffset(value: number, span: number): number {
  if (span <= 0) return 0;
  return ((value % span) + span) % span;
}
