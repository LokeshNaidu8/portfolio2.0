export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface KettlePourPose {
  /** World-space position of the kettle bottom-center pivot */
  position: Vec3Like;
  /** Tilt around +Z axis in radians (positive tilts -X spout downward toward cup) */
  tiltZ: number;
  /** Yaw around +Y axis in radians (0 aligns -X spout along -X toward cup) */
  rotY: number;
  /** 0..1 opacity/thickness factor for the active pouring tea stream */
  streamStrength: number;
  /** 0..1 liquid fill level inside the target cup */
  fillLevel: number;
  /** 0..1 blend between resting pose (0) and pouring pose (1) */
  pourBlend: number;
}

export interface ArmAimAngles {
  shoulderX: number;
  shoulderZ: number;
  elbowX: number;
}

/** Local-space kettle dimensions (before kettle scale) matching buildRealisticKettle */
export const KETTLE_LOCAL_METRICS = {
  spoutTip: { x: -0.305, y: 0.265, z: 0 },
  rearHandleGrip: { x: 0.19, y: 0.145, z: 0 },
  bailHandleGrip: { x: 0, y: 0.405, z: 0 },
  pourScale: 0.96,
} as const;

/** Default total duration (seconds) of the pouring choreography */
export const POUR_TOTAL_DURATION_SEC = 3.75;

export function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Rotates a local kettle point around the kettle's +Z axis (tiltZ) and translates by kettlePos.
 * Mirrors Three.js Euler(0, 0, tiltZ) * scale + position.
 */
export function transformKettlePoint(
  localPt: Vec3Like,
  kettlePos: Vec3Like,
  tiltZ: number,
  scale = KETTLE_LOCAL_METRICS.pourScale,
): Vec3Like {
  const sx = localPt.x * scale;
  const sy = localPt.y * scale;
  const sz = localPt.z * scale;
  const c = Math.cos(tiltZ);
  const s = Math.sin(tiltZ);
  return {
    x: kettlePos.x + sx * c - sy * s,
    y: kettlePos.y + sx * s + sy * c,
    z: kettlePos.z + sz,
  };
}

/**
 * Computes the exact world-space kettle pose during the pouring sequence so that:
 *  1. The kettle lifts cleanly from `restPos` to an elevated position strictly ABOVE `cupRimPos`.
 *  2. During the active pour window, the spout tip hovers cleanly above & slightly right of the cup center,
 *     allowing a visible parabolic golden tea arc to fall directly into the center of the cup.
 *  3. The cup liquid level (`fillLevel`) smoothly rises as the tea pours in.
 */
export function computeKettlePourPose({
  cupRimPos,
  restPos,
  restRotY,
  elapsedSec,
  totalDurationSec = POUR_TOTAL_DURATION_SEC,
}: {
  cupRimPos: Vec3Like;
  restPos: Vec3Like;
  restRotY: number;
  elapsedSec: number;
  totalDurationSec?: number;
}): KettlePourPose {
  const t = Math.max(0, elapsedSec);
  const dur = Math.max(0.5, totalDurationSec);

  // Phase windows inside the pouring choreography:
  //   0.00 -> 0.36s : brisk lift from counter & align cleanly above cup
  //   0.36 -> 2.85s : steady high Mumbai tapri pour with subtle froth-building lift
  //   2.85 -> 3.35s : crisp tilt cutoff & return toward counter
  const liftIn = smoothstep(0.0, 0.36, t);
  const settleOut = smoothstep(dur - 0.44, dur, t);
  const pourBlend = clamp01(liftIn * (1 - settleOut));

  // Tilt ramps up right as kettle arrives above the cup, cuts off cleanly before descent
  const tiltIn = smoothstep(0.22, 0.54, t);
  const tiltOut = smoothstep(dur - 0.58, dur - 0.26, t);
  const activeTiltFactor = clamp01(tiltIn * (1 - tiltOut));

  // Authentic Mumbai tapri high-pour froth lift during mid-pour (+5.5cm vertical pull)
  const midPourPulse = Math.sin(clamp01((t - 0.5) / Math.max(0.1, dur - 1.05)) * Math.PI);
  const frothLiftY = activeTiltFactor * midPourPulse * 0.055;

  // Target elevated pouring position strictly ABOVE the cup rim
  const targetX = cupRimPos.x + 0.40;
  const targetY = cupRimPos.y + 0.25 + frothLiftY;
  const targetZ = cupRimPos.z;

  // Generous arc lift so the kettle clears the cup rim cleanly during both lift-in and return-out
  const transitArcY = Math.sin(pourBlend * Math.PI) * 0.20;

  const position: Vec3Like = {
    x: restPos.x + (targetX - restPos.x) * pourBlend,
    y: restPos.y + (targetY - restPos.y) * pourBlend + transitArcY,
    z: restPos.z + (targetZ - restPos.z) * pourBlend,
  };

  // Positive Z rotation (~53°) tilts the upward-curving -X gooseneck spout cleanly downward into the cup
  const sway = activeTiltFactor * Math.sin(t * 4.2) * 0.022;
  const tiltZ = activeTiltFactor * 0.92 + sway;
  const rotY = restRotY * (1 - pourBlend);

  // Stream flows strictly when kettle is tilted above cup
  const streamIn = smoothstep(0.36, 0.52, t);
  const streamOut = smoothstep(dur - 0.54, dur - 0.34, t);
  const streamStrength = clamp01(streamIn * (1 - streamOut));

  // Tea level rises smoothly inside the cup from 14% -> 100% while pouring
  const fillLevel = 0.14 + 0.86 * smoothstep(0.46, dur - 0.38, t);

  return {
    position,
    tiltZ,
    rotY,
    streamStrength,
    fillLevel,
    pourBlend,
  };
}

/**
 * Generates monotonic downward parabolic gravity-arc points from the kettle's world-space
 * `spoutPos` into the exact center of the cup's liquid surface (`cupTargetPos`).
 *
 * Writes into a caller-supplied array of mutable Vec3Like points when provided so render loops
 * incur zero per-frame allocations.
 */
export function computeGravityStreamCurvePoints(
  spoutPos: Vec3Like,
  cupTargetPos: Vec3Like,
  steps = 14,
  out?: Vec3Like[],
): Vec3Like[] {
  const count = Math.max(2, steps);
  const result: Vec3Like[] = out ?? Array.from({ length: count + 1 }, () => ({ x: 0, y: 0, z: 0 }));

  const dx = cupTargetPos.x - spoutPos.x;
  const dy = cupTargetPos.y - spoutPos.y;
  const dz = cupTargetPos.z - spoutPos.z;

  // Horizontal velocity eases smoothly toward the cup center while gravity accelerates downward (-Y)
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    // Slight initial horizontal momentum out of spout, curving smoothly downward into cup center
    const horizEase = 1 - (1 - u) * (1 - u);
    // Gravity quadratic falloff blended with linear descent so stream always moves strictly downward
    const vertEase = 0.35 * u + 0.65 * u * u;

    const pt = result[i];
    pt.x = spoutPos.x + dx * horizEase;
    pt.y = spoutPos.y + dy * vertEase;
    pt.z = spoutPos.z + dz * horizEase;
  }

  // Pin endpoints to exact spout & cup surface centers
  result[0].x = spoutPos.x;
  result[0].y = spoutPos.y;
  result[0].z = spoutPos.z;
  result[count].x = cupTargetPos.x;
  result[count].y = cupTargetPos.y;
  result[count].z = cupTargetPos.z;

  return result;
}

/**
 * Computes natural Chai Wala right-arm shoulder/elbow rotations (in torso-local space)
 * so the hand reaches smoothly toward a world-space kettle handle grip.
 */
export function computeArmAimToTarget(
  shoulderWorld: Vec3Like,
  targetWorld: Vec3Like,
  torsoPitchX = 0,
): ArmAimAngles {
  const dx = targetWorld.x - shoulderWorld.x;
  const dy = targetWorld.y - shoulderWorld.y;
  const dz = targetWorld.z - shoulderWorld.z;

  const horizDist = Math.hypot(dx, dz);
  const totalDist = Math.max(0.001, Math.hypot(horizDist, dy));

  // Arm hangs along -Y at 0 rad. Rotating shoulder.x negatively swings -Y forward toward +Z and up toward +Y.
  const pitchFromDown = Math.atan2(dz, -dy);
  // Subtle natural elbow bend when target is within reach (< 0.54m)
  const armLen = 0.56;
  const reachRatio = clamp01(totalDist / armLen);
  const elbowBend = -0.14 - (1 - reachRatio) * 0.55;

  const shoulderX = Math.max(-2.45, Math.min(-0.2, -(pitchFromDown - torsoPitchX) - elbowBend * 0.65 - 0.16));
  // Lateral swing around Z to align cleanly with the elevated rear handle
  const shoulderZ = Math.max(-0.5, Math.min(0.5, Math.atan2(dx, Math.max(0.2, dz)) * 0.45));

  return {
    shoulderX,
    shoulderZ,
    elbowX: elbowBend,
  };
}
