import * as THREE from "three";
import type { ChaiTier } from "@/lib/site";
import type { TapriTextureBundle } from "./tapri-textures";

export interface CupRig {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  teaMat: THREE.MeshStandardMaterial;
  steamPuffs: THREE.Mesh[];
}

export interface ChaiWalaRig {
  root: THREE.Group;
  head: THREE.Group;
  torsoGroup: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  heldKettle: THREE.Group;
  teaStream: THREE.Mesh;
  teaStreamMat: THREE.MeshStandardMaterial;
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
 * Sculpted LatheGeometry terracotta kulhad / ceramic chai cup with realistic lip rim and steam.
 */
export function buildRealisticCupRig(tier: ChaiTier): CupRig {
  const group = new THREE.Group();

  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.056, 0.0),
    new THREE.Vector2(0.062, 0.014),
    new THREE.Vector2(0.072, 0.075),
    new THREE.Vector2(0.088, 0.165),
    new THREE.Vector2(0.095, 0.194),
    new THREE.Vector2(0.091, 0.202),
    new THREE.Vector2(0.081, 0.196),
    new THREE.Vector2(0.076, 0.165),
  ];

  const isGold = tier.cupStyle === "darjeeling-gold";
  const bodyMat = new THREE.MeshStandardMaterial({
    color: tier.cupColor,
    roughness: isGold ? 0.22 : tier.cupStyle === "ooty-ceramic" ? 0.34 : 0.86,
    metalness: isGold ? 0.82 : 0.04,
  });

  const body = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 20), bodyMat);
  body.castShadow = true;
  group.add(body);

  const teaMat = new THREE.MeshStandardMaterial({
    color: tier.teaColor,
    roughness: 0.18,
    metalness: 0.08,
  });
  const teaTop = new THREE.Mesh(new THREE.CircleGeometry(0.081, 18), teaMat);
  teaTop.rotation.x = -Math.PI / 2;
  teaTop.position.y = 0.184;
  group.add(teaTop);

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

  return { group, bodyMat, teaMat, steamPuffs };
}

/**
 * Sculpted traditional hammered-brass Mumbai chai kettle (LatheGeometry + TubeGeometry spout/handle).
 */
export function buildRealisticKettle(
  brassMat: THREE.Material,
  handleMat: THREE.Material,
  scale = 1,
): THREE.Group {
  const kettle = new THREE.Group();
  kettle.scale.setScalar(scale);

  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.145, 0.0),
    new THREE.Vector2(0.165, 0.03),
    new THREE.Vector2(0.155, 0.13),
    new THREE.Vector2(0.125, 0.22),
    new THREE.Vector2(0.115, 0.245),
    new THREE.Vector2(0.128, 0.255),
    new THREE.Vector2(0.095, 0.265),
    new THREE.Vector2(0.035, 0.295),
    new THREE.Vector2(0.0, 0.305),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 22), brassMat);
  body.castShadow = true;
  kettle.add(body);

  // Lid knob
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), handleMat);
  knob.position.y = 0.315;
  kettle.add(knob);

  // Curved S-profile gooseneck pouring spout
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.13, 0.08, 0),
    new THREE.Vector3(-0.21, 0.14, 0),
    new THREE.Vector3(-0.25, 0.24, 0),
    new THREE.Vector3(-0.29, 0.275, 0),
  ]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 14, 0.019, 10, false), brassMat);
  kettle.add(spout);

  // Overhead arched wire & wooden-grip carrying handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.24, -0.125),
    new THREE.Vector3(0.0, 0.39, -0.07),
    new THREE.Vector3(0.0, 0.42, 0.0),
    new THREE.Vector3(0.0, 0.39, 0.07),
    new THREE.Vector3(0.0, 0.24, 0.125),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 16, 0.013, 8, false), handleMat);
  kettle.add(handle);

  return kettle;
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
  brassMat: THREE.Material,
  darkWoodMat: THREE.Material,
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

  // Held Brass Kettle in Right Hand + Shimmering Parabolic Tea Pour Stream
  const heldKettle = buildRealisticKettle(brassMat, darkWoodMat, 0.88);
  heldKettle.position.set(-0.02, -0.38, 0.05);
  heldKettle.visible = false;
  rightArm.elbow.add(heldKettle);

  const teaStreamMat = new THREE.MeshStandardMaterial({
    color: initialTier.teaColor,
    emissive: 0x92400e,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.1,
  });
  const streamCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.25, 0.24, 0),
    new THREE.Vector3(-0.34, 0.06, 0.02),
    new THREE.Vector3(-0.38, -0.22, 0.04),
    new THREE.Vector3(-0.39, -0.48, 0.05),
  ]);
  const teaStream = new THREE.Mesh(
    new THREE.TubeGeometry(streamCurve, 14, 0.013, 8, false),
    teaStreamMat,
  );
  heldKettle.add(teaStream);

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
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    heldKettle,
    teaStream,
    teaStreamMat,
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
