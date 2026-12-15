import * as THREE from "three";
import type { ChaiTier } from "@/lib/site";
import type { TapriTextureBundle } from "./tapri-textures";

import {
  KETTLE_LOCAL_METRICS,
  computeGravityStreamCurvePoints,
  type Vec3Like,
} from "@/lib/tapri-pour-math";

export interface CupRig {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  teaMat: THREE.MeshStandardMaterial;
  teaSurface: THREE.Mesh;
  foamRing: THREE.Mesh;
  rimAnchor: THREE.Object3D;
  teaCenterAnchor: THREE.Object3D;
  steamPuffs: THREE.Mesh[];
  setFillLevel: (fill: number, rippleTime?: number, isPouring?: boolean) => void;
}

export interface KettleRig {
  group: THREE.Group;
  spoutTip: THREE.Object3D;
  rearHandleGrip: THREE.Object3D;
  bailHandleGrip: THREE.Object3D;
}

export interface DynamicTeaStreamRig {
  group: THREE.Group;
  streamMat: THREE.MeshStandardMaterial;
  update: (
    spoutWorld: THREE.Vector3,
    cupTeaWorld: THREE.Vector3,
    strength: number,
    time: number,
  ) => void;
}

export interface ChaiWalaRig {
  root: THREE.Group;
  head: THREE.Group;
  torsoGroup: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  rightHand: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  handingCup: CupRig;
}

export interface LokeshRig {
  root: THREE.Group;
  head: THREE.Group;
  torsoGroup: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  celebrationCup: CupRig;
}

/**
 * Sculpted LatheGeometry terracotta kulhad / ceramic chai cup with hollow interior,
 * dynamically rising tea level, frothy pour ripple ring, and steam wisps.
 */
export function buildRealisticCupRig(tier: ChaiTier): CupRig {
  const group = new THREE.Group();

  // Full outer wall + rolled lip + recessed hollow inner wall so rising chai is clearly visible
  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.062, 0.014),
    new THREE.Vector2(0.073, 0.078),
    new THREE.Vector2(0.089, 0.165),
    new THREE.Vector2(0.097, 0.194),
    new THREE.Vector2(0.092, 0.204),
    new THREE.Vector2(0.083, 0.198),
    new THREE.Vector2(0.075, 0.145),
    new THREE.Vector2(0.062, 0.072),
    new THREE.Vector2(0.048, 0.025),
    new THREE.Vector2(0.0, 0.025),
  ];

  const isGold = tier.cupStyle === "darjeeling-gold";
  const bodyMat = new THREE.MeshStandardMaterial({
    color: tier.cupColor,
    roughness: isGold ? 0.22 : tier.cupStyle === "ooty-ceramic" ? 0.34 : 0.84,
    metalness: isGold ? 0.82 : 0.04,
  });

  const body = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 24), bodyMat);
  body.castShadow = true;
  group.add(body);

  const teaMat = new THREE.MeshStandardMaterial({
    color: tier.teaColor,
    emissive: 0x5c2b0a,
    emissiveIntensity: 0.14,
    roughness: 0.16,
    metalness: 0.06,
  });
  const teaSurface = new THREE.Mesh(new THREE.CircleGeometry(0.082, 20), teaMat);
  teaSurface.rotation.x = -Math.PI / 2;
  teaSurface.position.y = 0.184;
  group.add(teaSurface);

  // Creamy frothy ripple ring on top of tea surface during active pour
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xfde6c4,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const foamRing = new THREE.Mesh(new THREE.RingGeometry(0.016, 0.044, 18), foamMat);
  foamRing.rotation.x = -Math.PI / 2;
  foamRing.position.y = 0.186;
  group.add(foamRing);

  const rimAnchor = new THREE.Object3D();
  rimAnchor.position.set(0, 0.204, 0);
  group.add(rimAnchor);

  const teaCenterAnchor = new THREE.Object3D();
  teaCenterAnchor.position.set(0, 0.184, 0);
  group.add(teaCenterAnchor);

  // Soft rising steam wisps (shared lightweight geometry)
  const puffGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const steamPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(
      puffGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfff8eb,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      }),
    );
    puff.position.set(0, 0.23 + i * 0.09, 0);
    group.add(puff);
    steamPuffs.push(puff);
  }

  const setFillLevel = (fill: number, rippleTime = 0, isPouring = false) => {
    const clamped = Math.max(0.05, Math.min(1, fill));
    const y = 0.042 + clamped * (0.184 - 0.042);
    // Taper circle radius to hug inner cup wall smoothly at every fill height
    const radiusScale = 0.65 + clamped * 0.35;
    teaSurface.position.y = y;
    teaSurface.scale.set(radiusScale, radiusScale, 1);
    teaCenterAnchor.position.y = y;

    foamRing.position.y = y + 0.003;
    if (isPouring) {
      const pulse = 0.72 + Math.sin(rippleTime * 15) * 0.26;
      foamRing.scale.setScalar(radiusScale * pulse);
      foamMat.opacity = 0.68;
      foamRing.visible = true;
    } else {
      foamMat.opacity = 0;
      foamRing.visible = false;
    }
  };

  return {
    group,
    bodyMat,
    teaMat,
    teaSurface,
    foamRing,
    rimAnchor,
    teaCenterAnchor,
    steamPuffs,
    setFillLevel,
  };
}

/**
 * Sculpted traditional hammered-brass Mumbai chai kettle (ketli) with flared base,
 * beaded shoulder collar, domed lid with teak finial, curved gooseneck pouring spout
 * with brass lip, overhead carrying bail, and rear teakwood pouring D-handle.
 */
export function buildRealisticKettle(
  brassMat: THREE.Material,
  handleMat: THREE.Material,
  scale = 1,
): KettleRig {
  const group = new THREE.Group();
  group.scale.setScalar(scale);

  // Primary brass body + flared stable foot + shoulder ridge + stepped lid dome
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.156, 0.018),
    new THREE.Vector2(0.168, 0.045),
    new THREE.Vector2(0.16, 0.135),
    new THREE.Vector2(0.132, 0.215),
    new THREE.Vector2(0.118, 0.242),
    new THREE.Vector2(0.132, 0.252),
    new THREE.Vector2(0.124, 0.26),
    new THREE.Vector2(0.098, 0.268),
    new THREE.Vector2(0.05, 0.295),
    new THREE.Vector2(0.0, 0.308),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), brassMat);
  body.castShadow = true;
  group.add(body);

  // Decorative brass waist bead ring for authentic hammered ketli silhouette
  const waistBead = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.007, 8, 24), brassMat);
  waistBead.rotation.x = Math.PI / 2;
  waistBead.position.y = 0.115;
  group.add(waistBead);

  // Turned dark-teak wooden lid knob + brass collar washer
  const knobWasher = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.012, 12), brassMat);
  knobWasher.position.y = 0.308;
  group.add(knobWasher);

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), handleMat);
  knob.position.y = 0.326;
  knob.scale.set(1.05, 0.85, 1.05);
  group.add(knob);

  // Sweeping S-profile gooseneck pouring spout extending along -X
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.135, 0.085, 0),
    new THREE.Vector3(-0.215, 0.145, 0),
    new THREE.Vector3(-0.262, 0.228, 0),
    new THREE.Vector3(
      KETTLE_LOCAL_METRICS.spoutTip.x,
      KETTLE_LOCAL_METRICS.spoutTip.y,
      KETTLE_LOCAL_METRICS.spoutTip.z,
    ),
  ]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 16, 0.02, 10, false), brassMat);
  spout.castShadow = true;
  group.add(spout);

  // Flared brass pouring lip ring + dark hollow opening at exact spout exit
  const spoutLip = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0055, 8, 14), brassMat);
  spoutLip.position.set(
    KETTLE_LOCAL_METRICS.spoutTip.x,
    KETTLE_LOCAL_METRICS.spoutTip.y,
    KETTLE_LOCAL_METRICS.spoutTip.z,
  );
  spoutLip.rotation.y = Math.PI / 2;
  spoutLip.rotation.x = 0.55;
  group.add(spoutLip);

  // Exact spout exit anchor used to originate the world-space gravity tea stream
  const spoutTip = new THREE.Object3D();
  spoutTip.position.set(
    KETTLE_LOCAL_METRICS.spoutTip.x - 0.008,
    KETTLE_LOCAL_METRICS.spoutTip.y - 0.004,
    KETTLE_LOCAL_METRICS.spoutTip.z,
  );
  group.add(spoutTip);

  // Overhead arched brass wire bail + central turned wooden carry grip
  const bailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.245, -0.128),
    new THREE.Vector3(0.0, 0.375, -0.075),
    new THREE.Vector3(0.0, 0.405, 0.0),
    new THREE.Vector3(0.0, 0.375, 0.075),
    new THREE.Vector3(0.0, 0.245, 0.128),
  ]);
  const bail = new THREE.Mesh(new THREE.TubeGeometry(bailCurve, 16, 0.009, 8, false), brassMat);
  group.add(bail);

  const bailWoodGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.11, 10), handleMat);
  bailWoodGrip.rotation.x = Math.PI / 2;
  bailWoodGrip.position.set(0, 0.405, 0);
  group.add(bailWoodGrip);

  // Rear ergonomic teak-and-brass pouring D-handle on +X side (what Chai Wala tilts with)
  const rearHandleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.122, 0.23, 0),
    new THREE.Vector3(0.205, 0.225, 0),
    new THREE.Vector3(0.22, 0.145, 0),
    new THREE.Vector3(0.195, 0.072, 0),
    new THREE.Vector3(0.145, 0.058, 0),
  ]);
  const rearHandle = new THREE.Mesh(
    new THREE.TubeGeometry(rearHandleCurve, 14, 0.014, 8, false),
    handleMat,
  );
  rearHandle.castShadow = true;
  group.add(rearHandle);

  const rearHandleGrip = new THREE.Object3D();
  rearHandleGrip.position.set(
    KETTLE_LOCAL_METRICS.rearHandleGrip.x,
    KETTLE_LOCAL_METRICS.rearHandleGrip.y,
    KETTLE_LOCAL_METRICS.rearHandleGrip.z,
  );
  group.add(rearHandleGrip);

  const bailHandleGrip = new THREE.Object3D();
  bailHandleGrip.position.set(
    KETTLE_LOCAL_METRICS.bailHandleGrip.x,
    KETTLE_LOCAL_METRICS.bailHandleGrip.y,
    KETTLE_LOCAL_METRICS.bailHandleGrip.z,
  );
  group.add(bailHandleGrip);

  return { group, spoutTip, rearHandleGrip, bailHandleGrip };
}

/**
 * Zero-allocation dynamic world-space parabolic tea stream mesh + splash droplets.
 * Rebuilds pre-allocated tubular strip vertices in-place along the exact gravity curve
 * from `spoutWorld` straight into `cupTeaWorld` every frame while pouring.
 */
export function buildDynamicTeaStream(initialTeaColor: string): DynamicTeaStreamRig {
  const group = new THREE.Group();
  group.visible = false;

  const STEPS = 14;
  const RADIAL = 8;
  const ringCount = STEPS + 1;
  const vertCount = ringCount * (RADIAL + 1);

  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const indices: number[] = [];

  for (let i = 0; i < STEPS; i++) {
    for (let j = 0; j < RADIAL; j++) {
      const a = i * (RADIAL + 1) + j;
      const b = (i + 1) * (RADIAL + 1) + j;
      const c = (i + 1) * (RADIAL + 1) + (j + 1);
      const d = i * (RADIAL + 1) + (j + 1);
      // Outward CCW winding matching (sideA, sideB) cross-section frame along downward tangent
      indices.push(a, d, b, b, d, c);
    }
  }

  const streamGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  streamGeo.setAttribute("position", posAttr);
  streamGeo.setAttribute("normal", normAttr);
  streamGeo.setIndex(indices);

  const streamMat = new THREE.MeshStandardMaterial({
    color: initialTeaColor,
    emissive: 0xd97706,
    emissiveIntensity: 0.72,
    roughness: 0.1,
    metalness: 0.08,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
  });

  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  streamMesh.frustumCulled = false;
  group.add(streamMesh);

  // 6 tiny animated golden splash droplets hopping softly at the cup impact point
  const dropGeo = new THREE.SphereGeometry(0.011, 6, 6);
  const droplets: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const drop = new THREE.Mesh(dropGeo, streamMat);
    drop.visible = false;
    group.add(drop);
    droplets.push(drop);
  }

  // Pre-allocated scratch buffers so update() creates zero garbage
  const curvePts: Vec3Like[] = Array.from({ length: ringCount }, () => ({ x: 0, y: 0, z: 0 }));
  const tangent = new THREE.Vector3();
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();
  const refUp = new THREE.Vector3(0, 0, 1);

  const update = (
    spoutWorld: THREE.Vector3,
    cupTeaWorld: THREE.Vector3,
    strength: number,
    time: number,
  ) => {
    if (strength <= 0.02) {
      group.visible = false;
      return;
    }

    group.visible = true;
    streamMat.opacity = Math.min(0.98, 0.3 + strength * 0.7);
    computeGravityStreamCurvePoints(spoutWorld, cupTeaWorld, STEPS, curvePts);

    let vi = 0;
    for (let i = 0; i <= STEPS; i++) {
      const u = i / STEPS;
      const cur = curvePts[i];
      const prev = curvePts[Math.max(0, i - 1)];
      const next = curvePts[Math.min(STEPS, i + 1)];

      tangent.set(next.x - prev.x, next.y - prev.y, next.z - prev.z);
      if (tangent.lengthSq() < 1e-8) tangent.set(0, -1, 0);
      tangent.normalize();

      sideA.crossVectors(tangent, refUp);
      if (sideA.lengthSq() < 1e-6) sideA.set(1, 0, 0);
      sideA.normalize();
      sideB.crossVectors(tangent, sideA).normalize();

      // Slight Bernoulli thinning as liquid accelerates downward + animated organic shimmer
      const shimmer = 1 + Math.sin(time * 22 - u * 11) * 0.12;
      const baseRadius = (0.016 - u * 0.0045) * (0.5 + 0.5 * strength) * shimmer;

      for (let j = 0; j <= RADIAL; j++) {
        const angle = (j / RADIAL) * Math.PI * 2;
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);
        const nx = sideA.x * ca + sideB.x * sa;
        const ny = sideA.y * ca + sideB.y * sa;
        const nz = sideA.z * ca + sideB.z * sa;

        positions[vi * 3] = cur.x + nx * baseRadius;
        positions[vi * 3 + 1] = cur.y + ny * baseRadius;
        positions[vi * 3 + 2] = cur.z + nz * baseRadius;
        normals[vi * 3] = nx;
        normals[vi * 3 + 1] = ny;
        normals[vi * 3 + 2] = nz;
        vi++;
      }
    }

    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    // Subtle splash droplets arcing right inside the cup rim
    for (let i = 0; i < droplets.length; i++) {
      const drop = droplets[i];
      const show = strength > 0.25;
      drop.visible = show;
      if (!show) continue;
      const phase = (time * 3.4 + i / droplets.length) % 1;
      const angle = i * ((Math.PI * 2) / droplets.length) + time * 1.4;
      const rad = 0.012 + phase * 0.036;
      const hopY = Math.sin(phase * Math.PI) * 0.042;
      drop.position.set(
        cupTeaWorld.x + Math.cos(angle) * rad,
        cupTeaWorld.y + 0.004 + hopY,
        cupTeaWorld.z + Math.sin(angle) * rad,
      );
      drop.scale.setScalar((1 - phase * 0.6) * strength);
    }
  };

  return { group, streamMat, update };
}

/**
 * Shared anatomically sculpted human head (LatheGeometry jawline-to-crown + nose + ears + layered hair).
 */
function buildAnatomicalHead({
  faceTex,
  skinColor,
  hairColor,
  isLokesh,
}: {
  faceTex: THREE.CanvasTexture;
  skinColor: number;
  hairColor: number;
  isLokesh: boolean;
}): THREE.Group {
  const head = new THREE.Group();

  // Neck cylinder tapering smoothly into skull
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.62,
    metalness: 0.02,
  });
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.064, 0.12, 14), skinMat);
  neck.position.y = -0.04;
  head.add(neck);

  // Sculpted cranium + tapered jaw LatheGeometry (front U=0.5 rotated toward +Z via rotation.y = Math.PI)
  const skullProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.025),
    new THREE.Vector2(0.092, 0.068),
    new THREE.Vector2(0.112, 0.12),
    new THREE.Vector2(0.116, 0.172),
    new THREE.Vector2(0.112, 0.224),
    new THREE.Vector2(0.094, 0.27),
    new THREE.Vector2(0.055, 0.302),
    new THREE.Vector2(0.0, 0.318),
  ];
  const headMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.02,
  });
  const skull = new THREE.Mesh(new THREE.LatheGeometry(skullProfile, 24), headMat);
  skull.position.y = 0.0;
  skull.scale.set(1.03, 0.94, 1.08);
  skull.rotation.y = Math.PI;
  skull.castShadow = true;
  head.add(skull);

  // Soft sculpted organic nose (bridge + rounded tip, no sharp cone)
  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.026, 4, 8), skinMat);
  noseBridge.position.set(0, 0.146, 0.122);
  noseBridge.rotation.x = -0.22;
  head.add(noseBridge);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), skinMat);
  noseTip.position.set(0, 0.132, 0.128);
  noseTip.scale.set(1.1, 0.85, 0.9);
  head.add(noseTip);

  // Sculpted ears
  const earGeo = new THREE.SphereGeometry(0.025, 8, 8);
  for (const dir of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(dir * 0.118, 0.148, 0.002);
    ear.scale.set(0.45, 1.1, 0.78);
    head.add(ear);
  }

  // Full natural layered hair sculpt wrapping crown, temples, and occiput (zero beanie seam)
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.86,
    metalness: 0.03,
  });
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.128, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat,
  );
  hairCrown.position.set(0, 0.19, -0.018);
  hairCrown.rotation.x = -0.34;
  hairCrown.scale.set(1.03, 0.95, 1.09);
  head.add(hairCrown);

  // Occiput back-of-head volume for natural silhouette from behind
  const hairOcciput = new THREE.Mesh(new THREE.SphereGeometry(0.106, 14, 10), hairMat);
  hairOcciput.position.set(0, 0.165, -0.044);
  hairOcciput.scale.set(1.02, 1.08, 0.88);
  head.add(hairOcciput);

  // Styled front quiff / side-part volume
  const frontHair = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 10), hairMat);
  if (isLokesh) {
    frontHair.position.set(0.014, 0.272, 0.034);
    frontHair.scale.set(1.22, 0.48, 0.92);
    frontHair.rotation.x = -0.14;
  } else {
    frontHair.position.set(-0.014, 0.266, 0.028);
    frontHair.scale.set(1.18, 0.44, 0.88);
  }
  head.add(frontHair);

  // Tapered side temple locks
  const templeGeo = new THREE.SphereGeometry(0.032, 8, 8);
  for (const dir of [-1, 1]) {
    const tLock = new THREE.Mesh(templeGeo, hairMat);
    tLock.position.set(dir * 0.108, 0.184, 0.018);
    tLock.scale.set(0.45, 1.55, 0.88);
    head.add(tLock);
  }

  // Thin modern gunmetal glasses for Lokesh
  if (isLokesh) {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.26,
      metalness: 0.85,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.22,
      roughness: 0.12,
      metalness: 0.1,
    });
    for (const dir of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0042, 8, 20), frameMat);
      rim.position.set(dir * 0.042, 0.168, 0.126);
      rim.scale.set(1.15, 0.82, 1);
      head.add(rim);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.029, 14), lensMat);
      lens.position.set(dir * 0.042, 0.168, 0.125);
      lens.scale.set(1.12, 0.8, 1);
      head.add(lens);

      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.115), frameMat);
      temple.position.set(dir * 0.078, 0.172, 0.072);
      head.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, 0.005), frameMat);
    bridge.position.set(0, 0.172, 0.127);
    head.add(bridge);
  }

  return head;
}

/**
 * Shared articulated 2-segment human arm (Shoulder -> Upper Arm -> Elbow -> Forearm -> Sculpted Hand).
 */
function buildArticulatedArm({
  sleeveMat,
  forearmMat,
  skinMat,
  side,
  rolledSleeve,
}: {
  sleeveMat: THREE.Material;
  forearmMat: THREE.Material;
  skinMat: THREE.Material;
  side: -1 | 1;
  rolledSleeve: boolean;
}) {
  const shoulder = new THREE.Group();

  // Rounded deltoid cap
  const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), sleeveMat);
  shoulder.add(deltoid);

  // Upper arm tapered cylinder
  const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.27, 12), sleeveMat);
  upperArm.position.y = -0.135;
  upperArm.castShadow = true;
  shoulder.add(upperArm);

  // Cuff fold if sleeves are rolled (Chai Wala)
  if (rolledSleeve) {
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.012, 8, 14), sleeveMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.255;
    shoulder.add(cuff);
  }

  // Elbow pivot group
  const elbow = new THREE.Group();
  elbow.position.set(0, -0.27, 0);
  shoulder.add(elbow);

  const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), forearmMat);
  elbow.add(elbowCap);

  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.036, 0.25, 12), forearmMat);
  forearm.position.y = -0.125;
  forearm.castShadow = true;
  elbow.add(forearm);

  // Sculpted organic palm, curved fingers & thumb (no boxy wrists)
  const hand = new THREE.Group();
  hand.position.y = -0.255;
  elbow.add(hand);

  const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), skinMat);
  hand.add(wrist);

  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), skinMat);
  palm.position.set(0, -0.035, 0.004);
  palm.scale.set(0.82, 1.18, 0.52);
  hand.add(palm);

  const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.04, 4, 8), skinMat);
  fingers.position.set(0, -0.075, 0.012);
  fingers.rotation.x = 0.24;
  fingers.scale.set(1.0, 1.0, 0.56);
  hand.add(fingers);

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.028, 4, 6), skinMat);
  thumb.position.set(-side * 0.034, -0.022, 0.018);
  thumb.rotation.set(0.2, 0, side * 0.52);
  hand.add(thumb);

  return { shoulder, elbow, hand };
}

/**
 * Builds the Realistic Mumbai Chai Wala standing behind the Tapri counter.
 */
export function buildChaiWala(
  textures: TapriTextureBundle,
  initialTier: ChaiTier,
): ChaiWalaRig {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xb67549,
    roughness: 0.62,
    metalness: 0.02,
  });
  const kurtaMat = new THREE.MeshStandardMaterial({
    color: 0xe6c79c,
    bumpMap: textures.fabricBump,
    bumpScale: 0.012,
    roughness: 0.88,
    metalness: 0.02,
  });
  const trousersMat = new THREE.MeshStandardMaterial({
    color: 0x2c333f,
    bumpMap: textures.fabricBump,
    bumpScale: 0.012,
    roughness: 0.9,
  });
  const sandalMat = new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.78 });

  // Grounding contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.016;
  root.add(shadow);

  // Articulated legs & grounded leather sandals
  for (const dir of [-1, 1]) {
    const x = dir * 0.115;
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.42, 12), trousersMat);
    thigh.position.set(x, 0.62, 0);
    root.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.39, 12), trousersMat);
    shin.position.set(x, 0.24, 0.01);
    root.add(shin);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.052, 0.22), sandalMat);
    foot.position.set(x, 0.032, 0.045);
    root.add(foot);
  }

  // Torso group (breathes subtly)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.82;
  root.add(torsoGroup);

  // Anatomically sculpted Kurta torso (LatheGeometry with natural waist taper & shoulder breadth)
  const kurtaProfile = [
    new THREE.Vector2(0.185, -0.08),
    new THREE.Vector2(0.175, 0.04),
    new THREE.Vector2(0.168, 0.18),
    new THREE.Vector2(0.195, 0.36),
    new THREE.Vector2(0.212, 0.50),
    new THREE.Vector2(0.165, 0.56),
    new THREE.Vector2(0.072, 0.58),
  ];
  const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(kurtaProfile, 22), kurtaMat);
  torsoMesh.scale.set(1.16, 1.0, 0.76);
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  // Mandarin kurta collar + subtle button placket
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.082, 0.05, 16, 1, true), kurtaMat);
  collar.position.set(0, 0.585, 0);
  torsoGroup.add(collar);

  const placket = new THREE.Mesh(
    new THREE.BoxGeometry(0.032, 0.22, 0.015),
    new THREE.MeshStandardMaterial({ color: 0xd9b382, roughness: 0.86 }),
  );
  placket.position.set(0, 0.44, 0.158);
  torsoGroup.add(placket);

  // Authentic draped woven Indian Gamcha towel over left shoulder
  const gamchaMat = new THREE.MeshStandardMaterial({
    map: textures.gamchaAlbedo,
    bumpMap: textures.fabricBump,
    bumpScale: 0.015,
    roughness: 0.92,
  });
  const gamchaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.15, 0.16, -0.155),
    new THREE.Vector3(-0.16, 0.45, -0.135),
    new THREE.Vector3(-0.155, 0.585, 0.0),
    new THREE.Vector3(-0.15, 0.47, 0.155),
    new THREE.Vector3(-0.14, 0.12, 0.168),
  ]);
  const gamcha = new THREE.Mesh(new THREE.TubeGeometry(gamchaCurve, 18, 0.034, 8, false), gamchaMat);
  gamcha.castShadow = true;
  torsoGroup.add(gamcha);

  // Head
  const head = buildAnatomicalHead({
    faceTex: textures.chaiWalaFaceAlbedo,
    skinColor: 0xb67549,
    hairColor: 0x1c1b1d,
    isLokesh: false,
  });
  head.position.set(0, 0.65, 0.01);
  torsoGroup.add(head);

  // Articulated Arms (rolled sleeves exposing sculpted forearms!)
  const rightArm = buildArticulatedArm({
    sleeveMat: kurtaMat,
    forearmMat: skinMat,
    skinMat,
    side: 1,
    rolledSleeve: true,
  });
  rightArm.shoulder.position.set(0.245, 0.5, 0.01);
  torsoGroup.add(rightArm.shoulder);

  const leftArm = buildArticulatedArm({
    sleeveMat: kurtaMat,
    forearmMat: skinMat,
    skinMat,
    side: -1,
    rolledSleeve: true,
  });
  leftArm.shoulder.position.set(-0.245, 0.5, 0.01);
  torsoGroup.add(leftArm.shoulder);

  // Handing Cup in Left Hand
  const handingCup = buildRealisticCupRig(initialTier);
  handingCup.group.position.set(0.02, -0.32, 0.08);
  handingCup.group.scale.setScalar(1.05);
  handingCup.group.visible = false;
  leftArm.elbow.add(handingCup.group);

  return {
    root,
    head,
    torsoGroup,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    rightHand: rightArm.hand,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    handingCup,
  };
}

/**
 * Builds the Realistic Lokesh Naidu Character standing in front of the Tapri.
 */
export function buildLokeshCustomer(
  textures: TapriTextureBundle,
  initialTier: ChaiTier,
): LokeshRig {
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc5865a,
    roughness: 0.58,
    metalness: 0.02,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x263248,
    bumpMap: textures.fabricBump,
    bumpScale: 0.014,
    roughness: 0.84,
    metalness: 0.04,
  });
  const teeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    bumpMap: textures.fabricBump,
    bumpScale: 0.01,
    roughness: 0.88,
  });
  const denimMat = new THREE.MeshStandardMaterial({
    color: 0x1b263b,
    bumpMap: textures.fabricBump,
    bumpScale: 0.016,
    roughness: 0.9,
  });
  const sneakerUpperMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.62 });
  const sneakerSoleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const accentTrimMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.55 });

  // Grounding contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.92),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.016;
  root.add(shadow);

  // Articulated denim legs & sculpted sneakers (sole + upper + tongue)
  for (const dir of [-1, 1]) {
    const x = dir * 0.115;

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.084, 0.068, 0.42, 12), denimMat);
    thigh.position.set(x, 0.63, 0);
    thigh.castShadow = true;
    root.add(thigh);

    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.067, 10, 8), denimMat);
    knee.position.set(x, 0.42, 0.008);
    root.add(knee);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.052, 0.36, 12), denimMat);
    shin.position.set(x, 0.24, 0.0);
    shin.castShadow = true;
    root.add(shin);

    // Layered sneaker grounded flush at y=0
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.032, 0.25), sneakerSoleMat);
    sole.position.set(x, 0.018, 0.042);
    root.add(sole);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.066, 0.215), sneakerUpperMat);
    upper.position.set(x, 0.062, 0.032);
    upper.castShadow = true;
    root.add(upper);

    const heelAccent = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.032, 0.045), accentTrimMat);
    heelAccent.position.set(x, 0.068, -0.06);
    root.add(heelAccent);
  }

  // Sculpted Torso Group
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.83;
  root.add(torsoGroup);

  const jacketProfile = [
    new THREE.Vector2(0.175, -0.02),
    new THREE.Vector2(0.172, 0.12),
    new THREE.Vector2(0.194, 0.34),
    new THREE.Vector2(0.214, 0.50),
    new THREE.Vector2(0.168, 0.56),
    new THREE.Vector2(0.075, 0.58),
  ];
  const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(jacketProfile, 22), jacketMat);
  torsoMesh.scale.set(1.16, 1.0, 0.76);
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  // Inner crew-neck t-shirt stripe visible down the front open jacket
  const innerTee = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.52, 0.024), teeMat);
  innerTee.position.set(0, 0.29, 0.155);
  torsoGroup.add(innerTee);

  // Jacket lapel edges flanking the tee
  for (const dir of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.52, 0.028), jacketMat);
    lapel.position.set(dir * 0.074, 0.29, 0.156);
    torsoGroup.add(lapel);
  }

  // Tailored overshirt folded collar + clean hem rib
  const jacketCollar = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.022, 8, 18), jacketMat);
  jacketCollar.position.set(0, 0.578, -0.006);
  jacketCollar.rotation.x = Math.PI / 2.15;
  torsoGroup.add(jacketCollar);

  const jacketHem = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.018, 8, 22), jacketMat);
  jacketHem.position.set(0, -0.015, 0);
  jacketHem.rotation.x = Math.PI / 2;
  jacketHem.scale.set(1.12, 0.76, 1);
  torsoGroup.add(jacketHem);

  // Sleek dark studio headphones resting around neck (metal arch + padded earcups)
  const hpMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.72 });
  const hpBand = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.015, 8, 22, Math.PI * 1.45), hpMat);
  hpBand.position.set(0, 0.555, 0.01);
  hpBand.rotation.set(Math.PI / 2.2, 0, Math.PI * 0.78);
  torsoGroup.add(hpBand);
  for (const dir of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.032, 14), hpMat);
    cup.position.set(dir * 0.095, 0.515, 0.125);
    cup.rotation.z = dir * 0.45;
    torsoGroup.add(cup);
  }

  // Sculpted Realistic Head with Glasses & Neat Hair
  const head = buildAnatomicalHead({
    faceTex: textures.lokeshFaceAlbedo,
    skinColor: 0xc5865a,
    hairColor: 0x111318,
    isLokesh: true,
  });
  head.position.set(0, 0.65, 0.01);
  torsoGroup.add(head);

  // Articulated Arms
  const rightArm = buildArticulatedArm({
    sleeveMat: jacketMat,
    forearmMat: jacketMat,
    skinMat,
    side: 1,
    rolledSleeve: false,
  });
  rightArm.shoulder.position.set(0.248, 0.5, 0.01);
  torsoGroup.add(rightArm.shoulder);

  const leftArm = buildArticulatedArm({
    sleeveMat: jacketMat,
    forearmMat: jacketMat,
    skinMat,
    side: -1,
    rolledSleeve: false,
  });
  leftArm.shoulder.position.set(-0.248, 0.5, 0.01);
  torsoGroup.add(leftArm.shoulder);

  // Celebration Steaming Kulhad Cup in Right Hand
  const celebrationCup = buildRealisticCupRig(initialTier);
  celebrationCup.group.position.set(0, -0.32, 0.075);
  celebrationCup.group.scale.setScalar(1.08);
  celebrationCup.group.visible = false;
  rightArm.elbow.add(celebrationCup.group);

  return {
    root,
    head,
    torsoGroup,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    celebrationCup,
  };
}
