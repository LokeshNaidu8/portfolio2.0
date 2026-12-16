/**
 * Pure, deterministic choreography director, viewport-safe roaming math,
 * off-screen edge trajectories, overflow-zoom geometry, and perimeter emoji
 * placement for the Home page "Lokesh Naidu." navbar pill idle attention system.
 *
 * Strictly DOM/React/GSAP-free so all behavior is unit-tested via `node:test`.
 */

export type IdleMoveId =
  | "none"
  | "opening-nudge"
  | "curious-tilt"
  | "free-roam"
  | "offscreen-peek"
  | "overflow-zoom"
  | "mini-dance"
  | "self-press-demo"
  | "reduced-shimmer";

export type ScreenEdge = "top" | "right" | "bottom" | "left";

export type InnerTextPlayId =
  | "none"
  | "idot-bounce-hop"
  | "idot-roll-peek"
  | "letter-ripple-wave"
  | "random-letter-wink"
  | "period-and-idot-duet"
  | "corner-idot-callout";

export const IDLE_START_MS = 3000;
export const CALM_PAUSE_MIN_MS = 1100;
export const CALM_PAUSE_MAX_MS = 1800;
export const POINTER_ACTIVITY_MIN_PX = 4;
export const SCROLL_ACTIVITY_MIN_PX = 1.5;

/** Strict pixel/angle limits guaranteeing letters & the "i" dot stay cleanly inside the pill */
export const INNER_PILL_BOUNDS = {
  letterMaxAbsX: 3,
  letterMinY: -6,
  letterMaxY: 5,
  letterMaxAbsRot: 10,
  iDotMinX: -24,
  iDotMaxX: 12,
  iDotMinY: -6,
  iDotMaxY: 8.5,
} as const;

/** Vibrant theme accents for text & border shifts (never changes pill background fill) */
export const ATTENTION_ACCENT_PALETTE = [
  "#f59e0b", // warm amber
  "#14b8a6", // vibrant teal
  "#8b5cf6", // luminous violet
  "#f43f5e", // playful coral
  "#2563eb", // electric primary blue
] as const;

export const RANDOM_CHOREOGRAPHY_POOL: readonly IdleMoveId[] = [
  "curious-tilt",
  "free-roam",
  "offscreen-peek",
  "overflow-zoom",
  "mini-dance",
  "self-press-demo",
];

export const INNER_TEXT_PLAY_POOL: readonly Exclude<InnerTextPlayId, "none">[] = [
  "idot-bounce-hop",
  "idot-roll-peek",
  "letter-ripple-wave",
  "random-letter-wink",
  "period-and-idot-duet",
];

export const ALL_EDGES: readonly ScreenEdge[] = ["top", "right", "bottom", "left"];

export interface PillRectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Offset2D {
  dx: number;
  dy: number;
}

export interface RoamTrajectory {
  targetDx: number;
  targetDy: number;
  arcMidDx: number;
  arcMidDy: number;
  durationSec: number;
}

export interface OffscreenEdgePlan {
  exitEdge: ScreenEdge;
  entryEdge: ScreenEdge;
  exitDx: number;
  exitDy: number;
  entryDx: number;
  entryDy: number;
  peekDx: number;
  peekDy: number;
}

export type ZoomCorner = "top-left" | "bottom-left";

export interface OverflowZoomTarget {
  corner: ZoomCorner;
  /** Translation delta (from originRect center) to park the giant zoomed pill in the corner */
  cornerDx: number;
  cornerDy: number;
  /** Translation delta to slide the zoomed pill completely off-screen past the corner edge */
  exitDx: number;
  exitDy: number;
  overflowScale: number;
  tiltDeg: number;
}

function clampUnit(v: number): number {
  if (!Number.isFinite(v)) return 0;
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function pickIndex(len: number, rng: () => number): number {
  if (len <= 1) return 0;
  return Math.min(len - 1, Math.floor(clampUnit(rng()) * len));
}

export interface DirectorPickOptions {
  hasCompletedOpening: boolean;
  lastMove: IdleMoveId;
  recentHistory?: readonly IdleMoveId[];
  reducedMotion: boolean;
  rng?: () => number;
}

/**
 * Non-repeating random choreography director:
 *  - Reduced motion -> calm "reduced-shimmer" only
 *  - Very first beat at 3s -> ALWAYS gentle "opening-nudge"
 *  - Subsequent beats -> randomly mixes all 6 playful behaviors without repeating `lastMove`
 *    and favoring moves not seen in the last 2 beats for rich variety.
 */
export function pickNextDirectorMove({
  hasCompletedOpening,
  lastMove,
  recentHistory = [],
  reducedMotion,
  rng = Math.random,
}: DirectorPickOptions): IdleMoveId {
  if (reducedMotion) return "reduced-shimmer";
  if (!hasCompletedOpening) return "opening-nudge";

  const recentSet = new Set(recentHistory.slice(-2));
  recentSet.add(lastMove);

  let candidates = RANDOM_CHOREOGRAPHY_POOL.filter((m) => !recentSet.has(m));
  if (candidates.length === 0) {
    candidates = RANDOM_CHOREOGRAPHY_POOL.filter((m) => m !== lastMove);
  }
  if (candidates.length === 0) {
    candidates = [...RANDOM_CHOREOGRAPHY_POOL];
  }
  return candidates[pickIndex(candidates.length, rng)];
}

/** Calm breathing pause between 1.2s and 2.0s */
export function computeCalmPauseMs(rng: () => number = Math.random): number {
  return Math.round(
    CALM_PAUSE_MIN_MS + clampUnit(rng()) * (CALM_PAUSE_MAX_MS - CALM_PAUSE_MIN_MS),
  );
}

/**
 * Computes a viewport-safe destination offset (relative to `originRect`) and
 * gentle curved arc control midpoint so the roaming pill glides fluidly anywhere
 * on desktop, tablet, or 360px mobile screens without clipping off-edge.
 */
export function computeRoamDestination({
  originRect,
  viewportWidth,
  viewportHeight,
  currentOffset = { dx: 0, dy: 0 },
  rng = Math.random,
}: {
  originRect: PillRectLike;
  viewportWidth: number;
  viewportHeight: number;
  currentOffset?: Offset2D;
  rng?: () => number;
}): RoamTrajectory {
  const vw = Math.max(320, viewportWidth);
  const vh = Math.max(320, viewportHeight);
  const pw = Math.max(40, originRect.width);
  const ph = Math.max(24, originRect.height);

  const isCompact = vw < 640;
  const padX = isCompact ? 18 : 48;
  const padTop = isCompact ? 84 : 92;
  const padBottom = isCompact ? 96 : 86;

  const minLeft = padX;
  const maxLeft = Math.max(minLeft, vw - padX - pw);
  const minTop = padTop;
  const maxTop = Math.max(minTop, vh - padBottom - ph);

  // Pick a destination with pleasing travel distance from the current offset
  const minDist = Math.min(vw, vh) * 0.22;
  let chosenLeft = minLeft + clampUnit(rng()) * (maxLeft - minLeft);
  let chosenTop = minTop + clampUnit(rng()) * (maxTop - minTop);

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidateLeft = minLeft + clampUnit(rng()) * (maxLeft - minLeft);
    const candidateTop = minTop + clampUnit(rng()) * (maxTop - minTop);
    const dx = candidateLeft - originRect.left;
    const dy = candidateTop - originRect.top;
    const dist = Math.hypot(dx - currentOffset.dx, dy - currentOffset.dy);
    chosenLeft = candidateLeft;
    chosenTop = candidateTop;
    if (dist >= minDist) break;
  }

  const targetDx = Number((chosenLeft - originRect.left).toFixed(2));
  const targetDy = Number((chosenTop - originRect.top).toFixed(2));

  // Gentle curved arc midpoint perpendicular to the chord
  const spanX = targetDx - currentOffset.dx;
  const spanY = targetDy - currentOffset.dy;
  const chordLen = Math.max(1, Math.hypot(spanX, spanY));
  const bendDir = rng() < 0.5 ? -1 : 1;
  const bendAmp = Math.min(86, Math.max(26, chordLen * 0.18)) * bendDir;
  const perpX = (-spanY / chordLen) * bendAmp;
  const perpY = (spanX / chordLen) * bendAmp;

  const rawMidLeft = originRect.left + (currentOffset.dx + targetDx) * 0.5 + perpX;
  const rawMidTop = originRect.top + (currentOffset.dy + targetDy) * 0.5 + perpY;
  const clampedMidLeft = Math.min(maxLeft, Math.max(minLeft, rawMidLeft));
  const clampedMidTop = Math.min(maxTop, Math.max(minTop, rawMidTop));

  const durationSec = Number((1.1 + clampUnit(rng()) * 0.3).toFixed(2));

  return {
    targetDx,
    targetDy,
    arcMidDx: Number((clampedMidLeft - originRect.left).toFixed(2)),
    arcMidDy: Number((clampedMidTop - originRect.top).toFixed(2)),
    durationSec,
  };
}

/**
 * Plans an off-screen disappear & reappear trajectory:
 *  - Drifts cleanly past `exitEdge` until completely hidden off-viewport
 *  - Teleports off-camera to a strictly DIFFERENT `entryEdge`
 *  - Peeks playfully back into the viewport from `entryEdge`
 */
export function computeOffscreenEdgePlan({
  originRect,
  viewportWidth,
  viewportHeight,
  rng = Math.random,
}: {
  originRect: PillRectLike;
  viewportWidth: number;
  viewportHeight: number;
  rng?: () => number;
}): OffscreenEdgePlan {
  const vw = Math.max(320, viewportWidth);
  const vh = Math.max(320, viewportHeight);
  const pw = Math.max(40, originRect.width);
  const ph = Math.max(24, originRect.height);

  const exitEdge = ALL_EDGES[pickIndex(ALL_EDGES.length, rng)];
  const otherEdges = ALL_EDGES.filter((e) => e !== exitEdge);
  const entryEdge = otherEdges[pickIndex(otherEdges.length, rng)];

  const offMargin = 88;
  const safeMidX = Math.max(24, Math.min(vw - pw - 24, vw * (0.24 + clampUnit(rng()) * 0.52) - pw / 2));
  const safeMidY = Math.max(88, Math.min(vh - ph - 88, vh * (0.25 + clampUnit(rng()) * 0.45) - ph / 2));

  const edgeCoords = (edge: ScreenEdge, isEntry: boolean): { left: number; top: number; peekLeft: number; peekTop: number } => {
    const xPos = isEntry
      ? Math.max(24, Math.min(vw - pw - 24, vw * (0.22 + clampUnit(rng()) * 0.54) - pw / 2))
      : safeMidX;
    const yPos = isEntry
      ? Math.max(92, Math.min(vh - ph - 92, vh * (0.24 + clampUnit(rng()) * 0.46) - ph / 2))
      : safeMidY;

    switch (edge) {
      case "top":
        return { left: xPos, top: -ph - offMargin, peekLeft: xPos, peekTop: 94 };
      case "bottom":
        return { left: xPos, top: vh + offMargin, peekLeft: xPos, peekTop: Math.max(96, vh - ph - 92) };
      case "left":
        return { left: -pw - offMargin, top: yPos, peekLeft: vw < 640 ? 18 : 44, peekTop: yPos };
      case "right":
        return { left: vw + offMargin, top: yPos, peekLeft: Math.max(18, vw - pw - (vw < 640 ? 18 : 44)), peekTop: yPos };
    }
  };

  const exit = edgeCoords(exitEdge, false);
  const entry = edgeCoords(entryEdge, true);

  return {
    exitEdge,
    entryEdge,
    exitDx: Number((exit.left - originRect.left).toFixed(2)),
    exitDy: Number((exit.top - originRect.top).toFixed(2)),
    entryDx: Number((entry.left - originRect.left).toFixed(2)),
    entryDy: Number((entry.top - originRect.top).toFixed(2)),
    peekDx: Number((entry.peekLeft - originRect.left).toFixed(2)),
    peekDy: Number((entry.peekTop - originRect.top).toFixed(2)),
  };
}

/**
 * Computes corner-anchored overflow-zoom geometry:
 * Zooms the pill to ~3.8x-4.7x (desktop) or ~2.8x-3.4x (mobile) at full opacity
 * and tucks it into the top-left or bottom-left corner so the front half ("Lokesh ")
 * overflows off the viewport edge while the trailing letters ("aidu." / "Naidu.")
 * and the bouncing dot of "i" stay unmistakably visible inside the corner,
 * before sliding cleanly off-screen to disappear and reappear at navbar home.
 */
export function computeOverflowZoomTarget({
  originRect,
  viewportWidth,
  viewportHeight,
  rng = Math.random,
}: {
  originRect: PillRectLike;
  viewportWidth: number;
  viewportHeight: number;
  rng?: () => number;
}): OverflowZoomTarget {
  const vw = Math.max(320, viewportWidth);
  const vh = Math.max(320, viewportHeight);
  const pw = Math.max(40, originRect.width);
  const ph = Math.max(24, originRect.height);

  const originCenterX = originRect.left + pw / 2;
  const originCenterY = originRect.top + ph / 2;

  const isCompact = vw < 640;
  const overflowScale = Number(
    (isCompact ? 2.8 + clampUnit(rng()) * 0.6 : 3.8 + clampUnit(rng()) * 0.9).toFixed(2),
  );
  const scaledW = pw * overflowScale;
  const scaledH = ph * overflowScale;

  // Choose top-left or bottom-left corner so "Lokesh " overflows past x=0 while "aidu." & "i"-dot stay visible
  const corner: ZoomCorner = rng() < 0.5 ? "bottom-left" : "top-left";

  // Keep roughly the trailing 44%-48% of the scaled pill visible inside the corner
  const visibleRight = Math.min(vw * 0.68, scaledW * 0.46);
  const targetCenterX = visibleRight - scaledW / 2;

  const targetCenterY =
    corner === "bottom-left"
      ? vh + scaledH * 0.12 - scaledH / 2
      : -scaledH * 0.08 + scaledH / 2;

  // Slide completely past the left/corner edge to disappear cleanly without fading mid-zoom
  const exitCenterX = -(scaledW / 2) - 72;
  const exitCenterY = corner === "bottom-left" ? targetCenterY + 36 : targetCenterY - 32;
  const tiltDeg = corner === "bottom-left" ? -4.5 : 4.5;

  return {
    corner,
    cornerDx: Number((targetCenterX - originCenterX).toFixed(2)),
    cornerDy: Number((targetCenterY - originCenterY).toFixed(2)),
    exitDx: Number((exitCenterX - originCenterX).toFixed(2)),
    exitDy: Number((exitCenterY - originCenterY).toFixed(2)),
    overflowScale,
    tiltDeg,
  };
}

/**
 * Picks a non-repeating inner-pill text & "i"-dot micro-play so letters and the
 * dot of "i" stay lively and unpredictable while never leaving the pill bounds.
 */
export function pickNextInnerTextPlay({
  lastPlay,
  reducedMotion,
  rng = Math.random,
}: {
  lastPlay: InnerTextPlayId;
  reducedMotion: boolean;
  rng?: () => number;
}): InnerTextPlayId {
  if (reducedMotion) return "none";
  const candidates = INNER_TEXT_PLAY_POOL.filter((p) => p !== lastPlay);
  const pool = candidates.length > 0 ? candidates : INNER_TEXT_PLAY_POOL;
  return pool[pickIndex(pool.length, rng)];
}

/**
 * Selects `count` distinct valid character indices from `[0, charCount)` for subtle
 * random letter winks/tilts inside the pill.
 */
export function pickRandomCharIndices(
  charCount: number,
  count: number,
  rng: () => number = Math.random,
): number[] {
  if (charCount <= 0 || count <= 0) return [];
  const pool = Array.from({ length: charCount }, (_, i) => i);
  const chosen: number[] = [];
  const target = Math.min(charCount, Math.round(count));
  while (chosen.length < target && pool.length > 0) {
    const idx = pickIndex(pool.length, rng);
    chosen.push(pool.splice(idx, 1)[0]);
  }
  return chosen;
}

/**
 * Filters out synthetic zero-delta mousemove/pointermove events fired when DOM layers
 * move under a stationary cursor and sub-4px optical mouse jitter.
 */
export function isSignificantPointerMove(
  prev: { x: number; y: number } | null,
  next: { x: number; y: number },
  minDeltaPx: number = POINTER_ACTIVITY_MIN_PX,
): boolean {
  if (!prev) return false;
  return Math.hypot(next.x - prev.x, next.y - prev.y) >= minDeltaPx;
}

/**
 * Filters out asymptotic sub-pixel smooth-scroll coasting tails (e.g. Lenis easing
 * < 1.5px) so the 3-second static timer reliably arms once the user stops scrolling.
 */
export function isSignificantScrollDelta(
  prevY: number,
  nextY: number,
  minDeltaPx: number = SCROLL_ACTIVITY_MIN_PX,
): boolean {
  return Math.abs(nextY - prevY) >= minDeltaPx;
}

/** Kept as no-op compatibility export if referenced elsewhere */
export const WAVE_DISCOVERED_SESSION_KEY = "lokesh_wave_discovered";

export function isDiscoveryFlagSet(
  storage: Pick<Storage, "getItem"> | null | undefined,
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(WAVE_DISCOVERED_SESSION_KEY) === "true";
  } catch {
    return false;
  }
}

export function markWaveDiscovered(
  storage: Pick<Storage, "setItem"> | null | undefined,
): void {
  if (!storage) return;
  try {
    storage.setItem(WAVE_DISCOVERED_SESSION_KEY, "true");
  } catch {
    /* ignore private-mode storage restrictions */
  }
}
