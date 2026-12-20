"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CHAI_TIERS, type ChaiTier } from "@/lib/site";
import {
  getThreeRenderProfile,
  readBrowserPerformanceTier,
  shouldSkipFrame,
} from "@/lib/perf-profile";
import { detectSoftwareGl, scheduleAfterDraw } from "@/lib/webgl";
import { triggerHaptic } from "@/lib/haptics";
import { isLokiBotBusy } from "@/lib/gemmaWorkerSingleton";
import { attachStudioEnvironment, disposeSceneResources } from "./r3f-helpers";
import { createMenuPlaqueTexture, createTapriTextures } from "./tapri-textures";
import {
  buildChaiWala,
  buildDynamicTeaStream,
  buildLokeshCustomer,
  buildRealisticCupRig,
  buildRealisticKettle,
} from "./tapri-characters";
import {
  KETTLE_LOCAL_METRICS,
  POUR_TOTAL_DURATION_SEC,
  computeArmAimToTarget,
  computeKettlePourPose,
} from "@/lib/tapri-pour-math";

export type TapriPhase = "idle" | "pouring" | "handing" | "celebrating";
export type CameraView = "stall" | "menu" | "pour";

const CAMERA_PRESETS: Record<
  CameraView,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  stall: { pos: [0.32, 2.25, 5.75], target: [0.08, 1.28, -0.05] },
  menu: { pos: [2.45, 1.98, 3.85], target: [1.88, 1.56, -0.25] },
  pour: { pos: [-0.36, 1.88, 1.25], target: [-0.18, 1.52, -0.60] },
};

/**
 * Realistic, strictly-optimized 3D Mumbai Roadside Chai Tapri rendered with pure Three.js.
 * Performance safeguards:
 *  - Shared geometries & PBR materials across repeated props (kulhads, cutting glasses, bulbs, rafters)
 *  - Single 1024x1024 shadow-casting key light with tight frustum + max 3 unshadowed warm local lights
 *  - Zero per-frame allocations + frame-rate-independent THREE.MathUtils.damp
 *  - Full software-WebGL fast path (pixelRatio=1, shadows off, scheduleAfterDraw pacing)
 *  - Glare-free MeshBasicMaterial on interactive 3D menu plaques
 */
export function ChaiTapriScene({
  activeTier,
  phase,
  onSelectTier,
}: {
  activeTier: ChaiTier;
  phase: TapriPhase;
  onSelectTier: (tier: ChaiTier) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const [cameraView, setCameraView] = useState<CameraView>("stall");
  const [failed, setFailed] = useState(false);

  // Store latest React props/callbacks in refs so state transitions NEVER recreate WebGLRenderer
  const phaseRef = useRef<TapriPhase>(phase);
  const pourStartedAtRef = useRef<number>(0);
  const activeTierRef = useRef<ChaiTier>(activeTier);
  const onSelectTierRef = useRef(onSelectTier);
  const desiredCameraRef = useRef<{
    pos: THREE.Vector3;
    target: THREE.Vector3;
    animating: boolean;
  }>({
    pos: new THREE.Vector3(...CAMERA_PRESETS.stall.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.stall.target),
    animating: false,
  });

  useEffect(() => {
    phaseRef.current = phase;
    if (phase === "pouring") {
      pourStartedAtRef.current = performance.now();
      const pourPreset = CAMERA_PRESETS.pour;
      desiredCameraRef.current.pos.set(...pourPreset.pos);
      desiredCameraRef.current.target.set(...pourPreset.target);
      desiredCameraRef.current.animating = true;
      setCameraView("pour");
    }
    if (phase === "celebrating") {
      const stallPreset = CAMERA_PRESETS.stall;
      desiredCameraRef.current.pos.set(...stallPreset.pos);
      desiredCameraRef.current.target.set(...stallPreset.target);
      desiredCameraRef.current.animating = true;
      setCameraView("stall");
    }
    wakeLoopRef.current?.();
  }, [phase]);

  useEffect(() => {
    activeTierRef.current = activeTier;
    wakeLoopRef.current?.();
  }, [activeTier]);

  useEffect(() => {
    onSelectTierRef.current = onSelectTier;
  }, [onSelectTier]);

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraView];
    desiredCameraRef.current.pos.set(...preset.pos);
    desiredCameraRef.current.target.set(...preset.target);
    desiredCameraRef.current.animating = true;
    wakeLoopRef.current?.();
  }, [cameraView]);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const perfTier = readBrowserPerformanceTier(isSoftwareGl);
    const renderProfile = getThreeRenderProfile(perfTier, window.devicePixelRatio);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: renderProfile.antialias,
        powerPreference: "high-performance",
      });
    } catch {
      setFailed(true);
      return;
    }

    renderer.setPixelRatio(renderProfile.pixelRatio);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = renderProfile.shadowsEnabled;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textureAniso = perfTier === "low" ? 1 : Math.min(4, maxAniso);
    const textures = createTapriTextures(textureAniso);

    // Twilight Mumbai Street Atmosphere
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161221);
    scene.fog = new THREE.FogExp2(0x161221, 0.048);
    const disposeEnv = attachStudioEnvironment(renderer, scene, 0.65);

    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      45,
    );
    camera.position.set(...CAMERA_PRESETS.stall.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    renderer.domElement.style.touchAction = "pan-y";
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enableZoom = false; // Never hijack page mouse-wheel scroll!
    controls.enablePan = false;
    controls.minDistance = 1.3;
    controls.maxDistance = 8.8;
    controls.minPolarAngle = Math.PI / 6;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.target.set(...CAMERA_PRESETS.stall.target);
    let isOrbitDragging = false;
    const onControlsStart = () => {
      isOrbitDragging = true;
      desiredCameraRef.current.animating = false;
    };
    const onControlsEnd = () => {
      isOrbitDragging = false;
    };
    controls.addEventListener("start", onControlsStart);
    controls.addEventListener("end", onControlsEnd);
    controls.update();

    // Cinematic Warm Twilight Lighting (1 shadow caster + 3 unshadowed local warm pools)
    scene.add(new THREE.HemisphereLight(0xfde68a, 0x262140, 0.78));

    const keyLight = new THREE.DirectionalLight(0xffedd5, 1.9);
    keyLight.position.set(4.2, 6.8, 5.2);
    keyLight.castShadow = renderProfile.shadowsEnabled;
    keyLight.shadow.mapSize.set(renderProfile.shadowMapSize, renderProfile.shadowMapSize);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    keyLight.shadow.camera.left = -4.5;
    keyLight.shadow.camera.right = 4.5;
    keyLight.shadow.camera.top = 4.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const tapriEavesLight = new THREE.PointLight(0xffb86c, 2.5, 7.5, 1.7);
    tapriEavesLight.position.set(-0.35, 2.38, 0.25);
    scene.add(tapriEavesLight);

    const streetLampLight = new THREE.PointLight(0xffca6b, 2.4, 9.5, 1.6);
    streetLampLight.position.set(-2.15, 3.35, -0.75);
    scene.add(streetLampLight);

    const rimFillLight = new THREE.PointLight(0x6366f1, 0.95, 9.0, 1.8);
    rimFillLight.position.set(2.4, 2.6, -2.5);
    scene.add(rimFillLight);

    // Shared Realistic PBR Materials
    const teakMat = new THREE.MeshStandardMaterial({
      map: textures.woodAlbedo,
      bumpMap: textures.woodBump,
      bumpScale: 0.022,
      roughness: 0.78,
      metalness: 0.04,
    });
    const darkTimberMat = new THREE.MeshStandardMaterial({
      map: textures.woodAlbedo,
      bumpMap: textures.woodBump,
      bumpScale: 0.02,
      color: 0x6b442b,
      roughness: 0.84,
      metalness: 0.03,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      map: textures.steelAlbedo,
      bumpMap: textures.steelBump,
      bumpScale: 0.008,
      roughness: 0.28,
      metalness: 0.78,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      map: textures.metalRoofAlbedo,
      bumpMap: textures.metalRoofBump,
      bumpScale: 0.035,
      roughness: 0.56,
      metalness: 0.42,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.26,
      metalness: 0.86,
    });
    const castIronMat = new THREE.MeshStandardMaterial({
      color: 0x1e222a,
      roughness: 0.58,
      metalness: 0.72,
    });
    const terracottaMat = new THREE.MeshStandardMaterial({
      color: 0xb85d38,
      roughness: 0.88,
      metalness: 0.02,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.12,
      depthWrite: false,
    });

    // =========================================================================
    // 1. MUMBAI EVENING STREET, FOOTPATH CURB & DISTANT SILHOUETTE BACKDROP
    // =========================================================================
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 34),
      new THREE.MeshStandardMaterial({
        map: textures.streetAlbedo,
        bumpMap: textures.streetBump,
        bumpScale: 0.024,
        roughness: 0.74,
        metalness: 0.06,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Raised footpath concrete slab & stone curb under the Tapri
    const footpathMat = new THREE.MeshStandardMaterial({
      map: textures.streetAlbedo,
      bumpMap: textures.streetBump,
      bumpScale: 0.015,
      color: 0xb8b0a8,
      roughness: 0.86,
    });
    const footpath = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.07, 4.4), footpathMat);
    footpath.position.set(0.15, 0.035, -0.45);
    footpath.receiveShadow = true;
    scene.add(footpath);

    // Subtle yellow-and-black painted Mumbai curb trim blocks along front edge
    const curbBlockGeo = new THREE.BoxGeometry(0.68, 0.074, 0.12);
    const curbYellowMat = new THREE.MeshStandardMaterial({ color: 0xc28b29, roughness: 0.85 });
    const curbDarkMat = new THREE.MeshStandardMaterial({ color: 0x26252c, roughness: 0.9 });
    for (let i = 0; i < 10; i++) {
      const curb = new THREE.Mesh(curbBlockGeo, i % 2 === 0 ? curbYellowMat : curbDarkMat);
      curb.position.set(-2.91 + i * 0.68, 0.037, 1.74);
      curb.receiveShadow = true;
      scene.add(curb);
    }

    // Atmospheric distant Mumbai evening skyline fading naturally into FogExp2 (no blocky stickers)
    const bgBuildingMat = new THREE.MeshStandardMaterial({ color: 0x181424, roughness: 0.95 });
    const bgAccentMat = new THREE.MeshStandardMaterial({ color: 0x221c32, roughness: 0.92 });
    const warmWindowMat = new THREE.MeshBasicMaterial({ color: 0xe6a85c });
    const coolWindowMat = new THREE.MeshBasicMaterial({ color: 0x6b8cae });
    const bgSpecs: [number, number, number, number, number][] = [
      [-9.2, 4.2, -11.8, 4.2, 8.4],
      [-3.8, 5.2, -13.2, 4.8, 10.4],
      [2.2, 4.6, -12.6, 4.6, 9.2],
      [7.8, 3.8, -11.4, 4.4, 7.6],
    ];
    for (let bi = 0; bi < bgSpecs.length; bi++) {
      const [bx, by, bz, bw, bh] = bgSpecs[bi];
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 2.4), bgBuildingMat);
      bldg.position.set(bx, by, bz);
      scene.add(bldg);

      // Stepped parapet & rooftop water tank silhouette
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.16, 0.24, 2.55), bgAccentMat);
      parapet.position.set(bx, bh + 0.12, bz);
      scene.add(parapet);

      // Subtle slender distant apartment window strips (natural scale, never chunky squares)
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          if ((bi + row * 2 + col) % 3 === 1) continue; // Irregular lit windows feel real
          const win = new THREE.Mesh(
            new THREE.PlaneGeometry(0.46, 0.16),
            (row + col) % 4 === 0 ? coolWindowMat : warmWindowMat,
          );
          win.position.set(bx - 1.15 + col * 1.15, 2.6 + row * 1.45, bz + 1.22);
          scene.add(win);
        }
      }
    }

    // Subtle organic roadside tree silhouette on far left framing the lane
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2b1e18, roughness: 0.94 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1b2b24, roughness: 0.92 });
    const treeGroup = new THREE.Group();
    treeGroup.position.set(-4.35, 0.0, -3.4);
    scene.add(treeGroup);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.19, 2.7, 10), trunkMat);
    trunk.position.y = 1.35;
    treeGroup.add(trunk);
    for (const [fx, fy, fz, fr] of [
      [0, 3.1, 0, 1.05],
      [-0.65, 2.85, 0.25, 0.78],
      [0.68, 2.9, -0.2, 0.82],
      [0.15, 3.65, -0.1, 0.75],
    ]) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(fr, 1), foliageMat);
      puff.position.set(fx, fy, fz);
      treeGroup.add(puff);
    }

    // =========================================================================
    // 2. REALISTIC WEATHERED TEAKWOOD & STEEL MUMBAI CHAI TAPRI
    // =========================================================================
    const stallGroup = new THREE.Group();
    stallGroup.position.set(-0.35, 0.07, -0.58);
    scene.add(stallGroup);

    // Main weathered teakwood counter body with recessed lower storage bay
    const counterRear = new THREE.Mesh(new THREE.BoxGeometry(2.62, 1.0, 0.72), teakMat);
    counterRear.position.set(0, 0.5, -0.15);
    counterRear.castShadow = true;
    counterRear.receiveShadow = true;
    stallGroup.add(counterRear);

    // Front kickboard + upper fascia + shelf lip (recessed open storage bay for kulhad crates!)
    const frontUpper = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.42, 0.34), teakMat);
    frontUpper.position.set(0, 0.78, 0.34);
    frontUpper.castShadow = true;
    frontUpper.receiveShadow = true;
    stallGroup.add(frontUpper);

    const frontShelf = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.05, 0.34), darkTimberMat);
    frontShelf.position.set(0, 0.14, 0.34);
    frontShelf.receiveShadow = true;
    stallGroup.add(frontShelf);

    // Vertical dark timber corner trims on front counter
    const cornerTrimGeo = new THREE.BoxGeometry(0.09, 1.02, 0.09);
    for (const cx of [-1.27, 0, 1.27]) {
      const trim = new THREE.Mesh(cornerTrimGeo, darkTimberMat);
      trim.position.set(cx, 0.51, 0.49);
      stallGroup.add(trim);
    }

    // Stored steel milk canister + extra kulhad storage crate in lower front shelf
    const milkCan = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.34, 16), steelMat);
    milkCan.position.set(-0.78, 0.33, 0.34);
    stallGroup.add(milkCan);
    const milkLid = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.05, 16), steelMat);
    milkLid.position.set(-0.78, 0.52, 0.34);
    stallGroup.add(milkLid);

    const crateBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.24), darkTimberMat);
    crateBox.position.set(0.62, 0.26, 0.35);
    stallGroup.add(crateBox);

    // Brushed Stainless-Steel Countertop with authentic raised side splash lip
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(2.78, 0.068, 1.22), steelMat);
    counterTop.position.set(0, 1.04, 0.02);
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    stallGroup.add(counterTop);

    const sideSplashGeo = new THREE.BoxGeometry(0.036, 0.11, 1.18);
    for (const sx of [-1.37, 1.37]) {
      const lip = new THREE.Mesh(sideSplashGeo, steelMat);
      lip.position.set(sx, 1.11, 0.02);
      stallGroup.add(lip);
    }

    // Four Structural Teakwood Posts + Authentic Diagonal Knee Braces
    const postGeo = new THREE.BoxGeometry(0.11, 1.88, 0.11);
    const braceGeo = new THREE.BoxGeometry(0.075, 0.44, 0.075);
    for (const [px, pz] of [
      [-1.24, -0.46],
      [1.24, -0.46],
      [-1.24, 0.48],
      [1.24, 0.48],
    ]) {
      const post = new THREE.Mesh(postGeo, darkTimberMat);
      post.position.set(px, 1.98, pz);
      post.castShadow = true;
      stallGroup.add(post);

      // Diagonal knee brace supporting front/rear eaves beam
      const brace = new THREE.Mesh(braceGeo, darkTimberMat);
      brace.position.set(px + (px < 0 ? 0.16 : -0.16), 2.58, pz);
      brace.rotation.z = px < 0 ? -Math.PI / 4 : Math.PI / 4;
      stallGroup.add(brace);
    }

    // Horizontal roof eave beams
    const eaveBeamGeo = new THREE.BoxGeometry(2.86, 0.09, 0.11);
    for (const bz of [-0.46, 0.48]) {
      const beam = new THREE.Mesh(eaveBeamGeo, darkTimberMat);
      beam.position.set(0, 2.9, bz);
      stallGroup.add(beam);
    }

    // Pitched Corrugated Weathered Metal Tin Roof sitting cleanly ABOVE the signboard (zero clipping!)
    const roofGroup = new THREE.Group();
    roofGroup.position.set(0, 3.06, -0.02);
    roofGroup.rotation.x = 0.09;
    stallGroup.add(roofGroup);

    const tinRoof = new THREE.Mesh(new THREE.BoxGeometry(3.18, 0.055, 1.76), roofMat);
    tinRoof.castShadow = true;
    tinRoof.receiveShadow = true;
    roofGroup.add(tinRoof);

    const rafterGeo = new THREE.BoxGeometry(0.07, 0.08, 1.72);
    for (let i = 0; i < 5; i++) {
      const rafter = new THREE.Mesh(rafterGeo, darkTimberMat);
      rafter.position.set(-1.24 + i * 0.62, -0.06, 0);
      roofGroup.add(rafter);
    }

    // Weathered Enamel Signboard cleanly mounted below roof overhang
    const signFrame = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.52, 0.075), darkTimberMat);
    signFrame.position.set(0, 2.66, 0.88);
    signFrame.castShadow = true;
    stallGroup.add(signFrame);

    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 0.44),
      new THREE.MeshStandardMaterial({
        map: textures.signboardAlbedo,
        roughness: 0.42,
        metalness: 0.12,
      }),
    );
    signFace.position.set(0, 2.66, 0.922);
    stallGroup.add(signFace);

    // Authentic Warm Tungsten Edison String Bulbs along front eaves (shared geometry/materials)
    const wireCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.32, 2.38, 0.88),
      new THREE.Vector3(-0.65, 2.26, 0.88),
      new THREE.Vector3(0.0, 2.22, 0.88),
      new THREE.Vector3(0.65, 2.26, 0.88),
      new THREE.Vector3(1.32, 2.38, 0.88),
    ]);
    stallGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 20, 0.009, 6, false), castIronMat),
    );
    const socketGeo = new THREE.CylinderGeometry(0.018, 0.022, 0.04, 8);
    const bulbGeo = new THREE.SphereGeometry(0.038, 10, 10);
    const edisonBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xffa73b,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    for (let i = 0; i < 7; i++) {
      const u = 0.08 + (i / 6) * 0.84;
      const pt = wireCurve.getPoint(u);
      const socket = new THREE.Mesh(socketGeo, brassMat);
      socket.position.set(pt.x, pt.y - 0.025, pt.z);
      stallGroup.add(socket);

      const bulb = new THREE.Mesh(bulbGeo, edisonBulbMat);
      bulb.position.set(pt.x, pt.y - 0.068, pt.z);
      bulb.scale.set(0.88, 1.18, 0.88);
      stallGroup.add(bulb);
    }

    // =========================================================================
    // 3. AUTHENTIC MUMBAI CHAI BREWING COUNTER PROPS
    // =========================================================================
    // Commercial Cast-Iron Gas Burner Stove + Boiling Hammered-Brass Patila
    const stoveGroup = new THREE.Group();
    stoveGroup.position.set(-0.82, 1.08, -0.02);
    stallGroup.add(stoveGroup);

    const stoveBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.52), castIronMat);
    stoveBody.position.y = 0.055;
    stoveBody.castShadow = true;
    stoveGroup.add(stoveBody);

    // Burner grate ring + blue LPG gas flame ring
    const grate = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 8, 18), castIronMat);
    grate.rotation.x = Math.PI / 2;
    grate.position.y = 0.12;
    stoveGroup.add(grate);

    const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const gasFlame = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 8, 18), flameMat);
    gasFlame.rotation.x = Math.PI / 2;
    gasFlame.position.y = 0.125;
    stoveGroup.add(gasFlame);

    // Sculpted Hammered-Brass Patila (boiling masala chai vessel) on stove
    const patilaProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.14, 0.0),
      new THREE.Vector2(0.165, 0.03),
      new THREE.Vector2(0.162, 0.16),
      new THREE.Vector2(0.178, 0.185),
      new THREE.Vector2(0.165, 0.19),
      new THREE.Vector2(0.15, 0.16),
    ];
    const patila = new THREE.Mesh(new THREE.LatheGeometry(patilaProfile, 22), brassMat);
    patila.position.y = 0.125;
    patila.castShadow = true;
    stoveGroup.add(patila);

    const boilingTea = new THREE.Mesh(
      new THREE.CircleGeometry(0.148, 18),
      new THREE.MeshStandardMaterial({ color: 0xc27035, roughness: 0.22 }),
    );
    boilingTea.rotation.x = -Math.PI / 2;
    boilingTea.position.y = 0.285;
    stoveGroup.add(boilingTea);

    // Active Counter Cup + contrasting dark teak saucer centered cleanly on the steel countertop
    const cupSaucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.095, 0.016, 20),
      darkTimberMat,
    );
    cupSaucer.position.set(0.0, 1.082, -0.02);
    stallGroup.add(cupSaucer);

    const counterCup = buildRealisticCupRig(activeTierRef.current);
    counterCup.group.position.set(0.0, 1.09, -0.02);
    counterCup.group.scale.setScalar(1.26);
    stallGroup.add(counterCup.group);

    // Single World-Space Hammered-Brass Kettle (lifts smoothly from counter to above cup during pour)
    const kettleRestWorld = new THREE.Vector3(-0.67, 1.145, -0.76);
    const kettleRestRotY = 0.45;
    const kettleRig = buildRealisticKettle(
      brassMat,
      darkTimberMat,
      KETTLE_LOCAL_METRICS.pourScale,
    );
    kettleRig.group.position.copy(kettleRestWorld);
    kettleRig.group.rotation.set(0, kettleRestRotY, 0);
    scene.add(kettleRig.group);

    // World-Space Zero-Allocation Dynamic Parabolic Tea Stream + Splash Droplets
    const teaStream = buildDynamicTeaStream(activeTierRef.current.teaColor);
    scene.add(teaStream.group);

    // Authentic Mumbai Cutting-Chai Wire Glass Carrier holding 4 ribbed clear glasses
    const rackGroup = new THREE.Group();
    rackGroup.position.set(0.56, 1.08, 0.18);
    stallGroup.add(rackGroup);
    const rackBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.32), steelMat);
    rackBase.position.y = 0.01;
    rackGroup.add(rackBase);
    const rackHandleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.15, 0.02, 0),
      new THREE.Vector3(-0.14, 0.24, 0),
      new THREE.Vector3(0, 0.28, 0),
      new THREE.Vector3(0.14, 0.24, 0),
      new THREE.Vector3(0.15, 0.02, 0),
    ]);
    rackGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(rackHandleCurve, 14, 0.008, 6, false), steelMat),
    );
    const cuttingGlassGeo = new THREE.CylinderGeometry(0.052, 0.038, 0.135, 12);
    for (const [gx, gz] of [
      [-0.072, -0.072],
      [0.072, -0.072],
      [-0.072, 0.072],
      [0.072, 0.072],
    ]) {
      const glass = new THREE.Mesh(cuttingGlassGeo, glassMat);
      glass.position.set(gx, 0.088, gz);
      rackGroup.add(glass);
    }

    // Glass Parle-G / Khari Biscuit Jar with layered biscuits & red tin lid
    const jarGroup = new THREE.Group();
    jarGroup.position.set(1.02, 1.08, 0.14);
    stallGroup.add(jarGroup);
    const jarGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.34, 18), glassMat);
    jarGlass.position.y = 0.175;
    jarGroup.add(jarGlass);
    const biscuitMat = new THREE.MeshStandardMaterial({ color: 0xc98236, roughness: 0.88 });
    const biscuitGeo = new THREE.CylinderGeometry(0.098, 0.098, 0.036, 14);
    for (let b = 0; b < 5; b++) {
      const disc = new THREE.Mesh(biscuitGeo, biscuitMat);
      disc.position.set((b % 2) * 0.012 - 0.006, 0.04 + b * 0.045, 0);
      jarGroup.add(disc);
    }
    const jarLid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.136, 0.136, 0.045, 18),
      new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.25 }),
    );
    jarLid.position.y = 0.365;
    jarGroup.add(jarLid);

    // Stacked Terracotta Kulhads along back right of counter (shared geometry)
    const spareKulhadGeo = new THREE.CylinderGeometry(0.068, 0.046, 0.145, 14);
    for (let i = 0; i < 4; i++) {
      const k = new THREE.Mesh(spareKulhadGeo, terracottaMat);
      k.position.set(0.45 + i * 0.155, 1.155, -0.28);
      k.castShadow = true;
      stallGroup.add(k);
    }
    // Second stacked row perched cleanly on top of middle kulhads
    for (let i = 0; i < 2; i++) {
      const kTop = new THREE.Mesh(spareKulhadGeo, terracottaMat);
      kTop.position.set(0.53 + i * 0.155, 1.29, -0.28);
      stallGroup.add(kTop);
    }

    // =========================================================================
    // 4. MUMBAI STREET PROPS (WOODEN TAPRI BENCH + VINTAGE CAST-IRON STREET LAMP)
    // =========================================================================
    const benchGroup = new THREE.Group();
    benchGroup.position.set(-2.12, 0.07, 0.62);
    benchGroup.rotation.y = 0.36;
    scene.add(benchGroup);

    const benchPlankGeo = new THREE.BoxGeometry(1.22, 0.055, 0.16);
    for (const pz of [-0.095, 0.095]) {
      const plank = new THREE.Mesh(benchPlankGeo, teakMat);
      plank.position.set(0, 0.45, pz);
      plank.castShadow = true;
      plank.receiveShadow = true;
      benchGroup.add(plank);
    }
    const benchLegGeo = new THREE.BoxGeometry(0.065, 0.45, 0.065);
    for (const [lx, lz] of [
      [-0.48, -0.14],
      [0.48, -0.14],
      [-0.48, 0.14],
      [0.48, 0.14],
    ]) {
      const leg = new THREE.Mesh(benchLegGeo, darkTimberMat);
      leg.position.set(lx, 0.225, lz);
      leg.castShadow = true;
      benchGroup.add(leg);
    }
    const benchStretcher = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.045, 0.045), darkTimberMat);
    benchStretcher.position.set(0, 0.15, 0);
    benchGroup.add(benchStretcher);

    // Vintage Cast-Iron Mumbai Street Lamp (proportioned cleanly inside viewport framing)
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-2.96, 0.07, -0.92);
    scene.add(lampGroup);

    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.46, 12), castIronMat);
    lampBase.position.y = 0.23;
    lampGroup.add(lampBase);

    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.078, 2.65, 14), castIronMat);
    lampPole.position.y = 1.72;
    lampPole.castShadow = true;
    lampGroup.add(lampPole);

    const gooseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 3.02, 0),
      new THREE.Vector3(0.22, 3.26, 0),
      new THREE.Vector3(0.54, 3.22, 0),
      new THREE.Vector3(0.64, 3.0, 0),
    ]);
    lampGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(gooseCurve, 14, 0.025, 8, false), castIronMat),
    );

    const lampHood = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.11, 14), castIronMat);
    lampHood.position.set(0.64, 2.97, 0);
    lampGroup.add(lampHood);

    const lampGlobe = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 14),
      new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        emissive: 0xffb74d,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      }),
    );
    lampGlobe.position.set(0.64, 2.84, 0);
    lampGroup.add(lampGlobe);

    // =========================================================================
    // 5. ANATOMICAL REALISTIC CHARACTERS (CHAI WALA + LOKESH)
    // =========================================================================
    const chaiWala = buildChaiWala(textures, activeTierRef.current);
    chaiWala.root.position.set(-0.35, 0.07, -1.22);
    scene.add(chaiWala.root);

    // Lokesh positioned at natural 3/4 stance so profile, glasses, headphones & counter props are all clear
    const lokesh = buildLokeshCustomer(textures, activeTierRef.current);
    lokesh.root.position.set(0.66, 0.07, 1.12);
    lokesh.root.rotation.y = 2.18;
    scene.add(lokesh.root);

    // =========================================================================
    // 6. INTERACTIVE RAYCASTED 3D CHALKBOARD MENU (GLARE-FREE MESH BASIC PLAQUES)
    // =========================================================================
    const menuGroup = new THREE.Group();
    menuGroup.position.set(1.9, 1.54, -0.22);
    menuGroup.rotation.y = -0.34;
    scene.add(menuGroup);

    // Sturdy A-frame timber stand posts grounded flush onto footpath
    for (const px of [-0.62, 0.62]) {
      const standPost = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.48, 0.085), darkTimberMat);
      standPost.position.set(px, -0.74, -0.02);
      standPost.castShadow = true;
      menuGroup.add(standPost);
    }

    const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.94, 0.08), teakMat);
    boardFrame.castShadow = true;
    menuGroup.add(boardFrame);

    const slate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x111520, roughness: 0.92 }),
    );
    slate.position.z = 0.043;
    menuGroup.add(slate);

    // Glare-free Menu Header (MeshBasicMaterial + toneMapped: false so warm lights never wash text)
    const headerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.25),
      new THREE.MeshBasicMaterial({
        map: textures.menuHeaderAlbedo,
        toneMapped: false,
      }),
    );
    headerMesh.position.set(0, 0.72, 0.048);
    menuGroup.add(headerMesh);

    type PlaqueEntry = {
      tier: ChaiTier;
      mesh: THREE.Mesh;
      normalTex: THREE.CanvasTexture;
      highlightTex: THREE.CanvasTexture;
    };
    const plaqueGeo = new THREE.BoxGeometry(1.42, 0.3, 0.036);
    const plaqueSideMat = new THREE.MeshStandardMaterial({ color: 0x1e2433, roughness: 0.6 });
    const plaques: PlaqueEntry[] = CHAI_TIERS.map((tier, idx) => {
      const normalTex = createMenuPlaqueTexture(tier, false, textureAniso);
      const highlightTex = createMenuPlaqueTexture(tier, true, textureAniso);
      const faceMat = new THREE.MeshBasicMaterial({
        map: normalTex,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(plaqueGeo, [
        plaqueSideMat,
        plaqueSideMat,
        plaqueSideMat,
        plaqueSideMat,
        faceMat,
        plaqueSideMat,
      ]);
      mesh.position.set(0, 0.36 - idx * 0.355, 0.056);
      mesh.userData.tierId = tier.id;
      menuGroup.add(mesh);
      return { tier, mesh, normalTex, highlightTex };
    });

    // Subtle Warm Golden Celebration Sparkles (lightweight shared geometry, 18 motes)
    const sparkleGroup = new THREE.Group();
    sparkleGroup.visible = false;
    scene.add(sparkleGroup);
    const sparkleGeo = new THREE.OctahedronGeometry(0.032, 0);
    const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
    const sparkles = Array.from({ length: 18 }).map((_, i) => {
      const mesh = new THREE.Mesh(sparkleGeo, sparkleMat);
      sparkleGroup.add(mesh);
      return {
        mesh,
        angle: (i / 18) * Math.PI * 2,
        speed: 0.55 + (i % 4) * 0.18,
        height: 1.2 + (i % 3) * 0.35,
      };
    });

    // Raycaster for 3D Menu Plaques
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const plaqueMeshes = plaques.map((p) => p.mesh);
    let hoveredTierId: string | null = null;
    let pointerDownPos = { x: 0, y: 0 };
    let cachedCanvasRect: DOMRect | null = null;

    const readCanvasRect = () => {
      if (!cachedCanvasRect) {
        cachedCanvasRect = renderer.domElement.getBoundingClientRect();
      }
      return cachedCanvasRect;
    };

    const pickPlaque = (clientX: number, clientY: number) => {
      const rect = readCanvasRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(plaqueMeshes, false);
      return hits.length > 0 ? (hits[0].object.userData.tierId as string) : null;
    };

    let lastScrollAt = -1000;
    let lastRenderAt = -1000;
    let isInView = true;
    let isDocHidden = document.hidden;
    let loopScheduled = false;

    const onPointerEnter = () => {
      cachedCanvasRect = renderer.domElement.getBoundingClientRect();
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (performance.now() - lastScrollAt < 120) return;
      hoveredTierId = pickPlaque(ev.clientX, ev.clientY);
      renderer.domElement.style.cursor = hoveredTierId ? "pointer" : "grab";
    };
    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      cachedCanvasRect = renderer.domElement.getBoundingClientRect();
    };
    const onPointerUp = (ev: PointerEvent) => {
      const moved = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
      if (moved > 8) return;
      const hitId = pickPlaque(ev.clientX, ev.clientY);
      if (hitId) {
        const tier = CHAI_TIERS.find((t) => t.id === hitId);
        if (tier) onSelectTierRef.current(tier);
      }
    };

    renderer.domElement.addEventListener("pointerenter", onPointerEnter, { passive: true });
    renderer.domElement.addEventListener("pointermove", onPointerMove, { passive: true });
    renderer.domElement.addEventListener("pointerdown", onPointerDown, { passive: true });
    renderer.domElement.addEventListener("pointerup", onPointerUp, { passive: true });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      cachedCanvasRect = null;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const clock = new THREE.Clock();
    let alive = true;
    let rafId = 0;
    let cancelAfterDraw: (() => void) | null = null;
    let lastSyncedTierId = activeTierRef.current.id;

    const updateRenderingAttr = () => {
      if (rootRef.current) {
        rootRef.current.dataset.rendering = isInView && !isDocHidden ? "active" : "paused";
      }
    };

    const cancelPendingLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      cancelAfterDraw?.();
      cancelAfterDraw = null;
      loopScheduled = false;
    };

    const scheduleNext = () => {
      if (!alive || !isInView || isDocHidden || loopScheduled) return;
      loopScheduled = true;
      if (isSoftwareGl) {
        const paceMs = phaseRef.current !== "idle" || desiredCameraRef.current.animating ? 16 : 90;
        cancelAfterDraw = scheduleAfterDraw(
          renderer.getContext(),
          () => {
            loopScheduled = false;
            renderFrame();
          },
          paceMs,
        );
      } else {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          loopScheduled = false;
          renderFrame();
        });
      }
    };

    wakeLoopRef.current = () => {
      if (alive && isInView && !isDocHidden && !loopScheduled) {
        clock.getDelta();
        scheduleNext();
      }
    };

    const onWindowScroll = () => {
      lastScrollAt = performance.now();
      cachedCanvasRect = null;
    };
    window.addEventListener("scroll", onWindowScroll, { passive: true });

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const nextVisible = entry.isIntersecting;
        if (nextVisible === isInView) return;
        isInView = nextVisible;
        updateRenderingAttr();
        if (!isInView) {
          cancelPendingLoop();
        } else {
          clock.getDelta();
          scheduleNext();
        }
      },
      { rootMargin: "0px", threshold: 0.01 },
    );
    intersectionObserver.observe(rootRef.current ?? container);

    const onVisibilityChange = () => {
      isDocHidden = document.hidden;
      updateRenderingAttr();
      if (isDocHidden) {
        cancelPendingLoop();
      } else if (isInView) {
        clock.getDelta();
        scheduleNext();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Pre-allocated scratch vectors for zero-GC pouring kinematics & world-space stream alignment
    const cupRimWorld = new THREE.Vector3();
    const cupTeaWorld = new THREE.Vector3();
    const spoutWorld = new THREE.Vector3();
    const handleGripWorld = new THREE.Vector3();
    const shoulderWorld = new THREE.Vector3();
    let lastFrameWallMs = performance.now();

    const updateCupMaterials = (tier: ChaiTier) => {
      const isGold = tier.cupStyle === "darjeeling-gold";
      for (const rig of [counterCup, chaiWala.handingCup, lokesh.celebrationCup]) {
        rig.bodyMat.color.set(tier.cupColor);
        rig.bodyMat.roughness = isGold ? 0.22 : tier.cupStyle === "ooty-ceramic" ? 0.34 : 0.84;
        rig.bodyMat.metalness = isGold ? 0.82 : 0.04;
        rig.teaMat.color.set(tier.teaColor);
      }
      teaStream.streamMat.color.set(tier.teaColor);
    };

    const animateSteam = (puffs: THREE.Mesh[], t: number, visible: boolean) => {
      for (let idx = 0; idx < puffs.length; idx++) {
        const puff = puffs[idx];
        puff.visible = visible;
        if (!visible) continue;
        const p = (t * 0.72 + idx * 0.33) % 1;
        puff.position.y = 0.22 + p * 0.36;
        puff.position.x = Math.sin(t * 2.1 + idx * 1.9) * 0.026;
        puff.scale.setScalar(0.5 + p * 0.82);
        (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.42;
      }
    };

    const renderFrame = () => {
      if (!alive || !isInView || isDocHidden) return;
      const now = performance.now();
      const curPhase = phaseRef.current;
      const curTier = activeTierRef.current;
      const isScrolling = now - lastScrollAt < 150;
      const isInteractive =
        curPhase !== "idle" ||
        desiredCameraRef.current.animating ||
        isOrbitDragging ||
        hoveredTierId !== null;

      if (!isInteractive && isLokiBotBusy()) {
        scheduleNext();
        return;
      }

      if (
        shouldSkipFrame({
          isScrolling,
          isInteractive,
          nowMs: now,
          lastRenderMs: lastRenderAt,
          scrollFrameIntervalMs: renderProfile.scrollFrameIntervalMs,
          idleFrameIntervalMs: renderProfile.idleFrameIntervalMs,
        })
      ) {
        scheduleNext();
        return;
      }

      const realDt = Math.min(Math.max((now - lastFrameWallMs) / 1000, 0.008), 0.25);
      lastFrameWallMs = now;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      if (curTier.id !== lastSyncedTierId) {
        updateCupMaterials(curTier);
        lastSyncedTierId = curTier.id;
      }

      // Visibility per choreography phase
      counterCup.group.visible = curPhase === "idle" || curPhase === "pouring";
      chaiWala.handingCup.group.visible = curPhase === "handing";
      lokesh.celebrationCup.group.visible = curPhase === "celebrating";
      sparkleGroup.visible = curPhase === "celebrating";

      // Subtle warm Edison bulb flicker & gas flame shimmer
      tapriEavesLight.intensity = 2.45 + Math.sin(t * 3.8) * 0.08;
      gasFlame.scale.setScalar(0.97 + Math.sin(t * 14) * 0.03);

      // -----------------------------------------------------------------------
      // WORLD-SPACE ELEVATED KETTLE POUR + DYNAMIC PARABOLIC GRAVITY TEA STREAM
      // -----------------------------------------------------------------------
      let targetTorsoLeanX = 0;
      let activePourBlend = 0;

      if (curPhase === "pouring") {
        // Wall-clock elapsed time anchored in useEffect([phase]) so even low-FPS/software-WebGL stays synced
        const pourElapsedSec = Math.max(0, (now - pourStartedAtRef.current) / 1000);
        stallGroup.updateMatrixWorld(true);
        counterCup.rimAnchor.getWorldPosition(cupRimWorld);

        const pose = computeKettlePourPose({
          cupRimPos: cupRimWorld,
          restPos: kettleRestWorld,
          restRotY: kettleRestRotY,
          elapsedSec: pourElapsedSec,
          totalDurationSec: POUR_TOTAL_DURATION_SEC,
        });
        activePourBlend = pose.pourBlend;
        targetTorsoLeanX = 0.32 * pose.pourBlend;

        kettleRig.group.position.set(pose.position.x, pose.position.y, pose.position.z);
        kettleRig.group.rotation.set(0, pose.rotY, pose.tiltZ);
        kettleRig.group.updateMatrixWorld(true);

        counterCup.setFillLevel(pose.fillLevel, t, pose.streamStrength > 0.15);
        counterCup.group.updateMatrixWorld(true);

        kettleRig.spoutTip.getWorldPosition(spoutWorld);
        counterCup.teaCenterAnchor.getWorldPosition(cupTeaWorld);
        teaStream.update(spoutWorld, cupTeaWorld, pose.streamStrength, t);
      } else {
        kettleRig.group.position.x = THREE.MathUtils.damp(
          kettleRig.group.position.x,
          kettleRestWorld.x,
          8,
          dt,
        );
        kettleRig.group.position.y = THREE.MathUtils.damp(
          kettleRig.group.position.y,
          kettleRestWorld.y,
          8,
          dt,
        );
        kettleRig.group.position.z = THREE.MathUtils.damp(
          kettleRig.group.position.z,
          kettleRestWorld.z,
          8,
          dt,
        );
        kettleRig.group.rotation.y = THREE.MathUtils.damp(
          kettleRig.group.rotation.y,
          kettleRestRotY,
          8,
          dt,
        );
        kettleRig.group.rotation.z = THREE.MathUtils.damp(kettleRig.group.rotation.z, 0, 8, dt);
        teaStream.group.visible = false;
        counterCup.setFillLevel(1, t, false);
      }

      // -----------------------------------------------------------------------
      // REALISTIC ARTICULATED CHAI WALA ANIMATION (BREATHING + SHOULDER/ELBOW)
      // -----------------------------------------------------------------------
      chaiWala.torsoGroup.scale.y = 1 + Math.sin(t * 2.1) * 0.008;
      chaiWala.torsoGroup.rotation.x = THREE.MathUtils.damp(
        chaiWala.torsoGroup.rotation.x,
        targetTorsoLeanX,
        10,
        realDt,
      );
      const cwHeadYaw =
        curPhase === "pouring" ? -0.06 : curPhase === "handing" ? 0.12 : Math.sin(t * 0.65) * 0.16;
      const cwHeadPitch = curPhase === "pouring" ? 0.16 : curPhase === "handing" ? 0.1 : 0.04;
      chaiWala.head.rotation.y = THREE.MathUtils.damp(chaiWala.head.rotation.y, cwHeadYaw, 7, realDt);
      chaiWala.head.rotation.x = THREE.MathUtils.damp(chaiWala.head.rotation.x, cwHeadPitch, 7, realDt);

      let cwRShX = -0.18;
      let cwRShZ = -0.06;
      let cwRElX = -0.32;
      let cwLShX = -0.16;
      let cwLElX = -0.28;

      if (curPhase === "pouring") {
        chaiWala.root.updateMatrixWorld(true);
        chaiWala.rightShoulder.getWorldPosition(shoulderWorld);
        kettleRig.rearHandleGrip.getWorldPosition(handleGripWorld);
        const aim = computeArmAimToTarget(
          shoulderWorld,
          handleGripWorld,
          chaiWala.torsoGroup.rotation.x,
        );
        cwRShX = THREE.MathUtils.lerp(-0.18, aim.shoulderX, Math.max(0.25, activePourBlend));
        cwRShZ = THREE.MathUtils.lerp(-0.06, aim.shoulderZ, Math.max(0.25, activePourBlend));
        cwRElX = THREE.MathUtils.lerp(-0.32, aim.elbowX, Math.max(0.25, activePourBlend));
        cwLShX = -0.34;
        cwLElX = -0.45;
      } else if (curPhase === "handing") {
        cwLShX = -0.88;
        cwLElX = -0.38;
        cwRShX = -0.22;
        cwRElX = -0.35;
      } else if (curPhase === "celebrating") {
        cwRShX = -1.65;
        cwRShZ = -0.28 + Math.sin(t * 6.5) * 0.14;
        cwRElX = -0.85;
        cwLShX = -0.24;
        cwLElX = -0.45;
      }

      const armDt = curPhase === "pouring" ? realDt : dt;
      chaiWala.rightShoulder.rotation.x = THREE.MathUtils.damp(
        chaiWala.rightShoulder.rotation.x,
        cwRShX,
        14,
        armDt,
      );
      chaiWala.rightShoulder.rotation.z = THREE.MathUtils.damp(
        chaiWala.rightShoulder.rotation.z,
        cwRShZ,
        14,
        armDt,
      );
      chaiWala.rightElbow.rotation.x = THREE.MathUtils.damp(
        chaiWala.rightElbow.rotation.x,
        cwRElX,
        14,
        armDt,
      );
      chaiWala.leftShoulder.rotation.x = THREE.MathUtils.damp(
        chaiWala.leftShoulder.rotation.x,
        cwLShX,
        8,
        armDt,
      );
      chaiWala.leftElbow.rotation.x = THREE.MathUtils.damp(
        chaiWala.leftElbow.rotation.x,
        cwLElX,
        8,
        armDt,
      );

      // -----------------------------------------------------------------------
      // REALISTIC ARTICULATED LOKESH ANIMATION (NATURAL POSTURE & CHAI TOAST)
      // -----------------------------------------------------------------------
      lokesh.torsoGroup.scale.y = 1 + Math.sin(t * 1.85 + 0.8) * 0.007;

      const lokiRotY =
        curPhase === "idle" ? 2.18 : curPhase === "celebrating" ? 0.22 : 2.72;
      lokesh.root.rotation.y = THREE.MathUtils.damp(lokesh.root.rotation.y, lokiRotY, 4.5, dt);

      const lokiHeadY =
        curPhase === "idle"
          ? -0.22 + Math.sin(t * 0.55) * 0.12
          : curPhase === "celebrating"
            ? Math.sin(t * 2.2) * 0.08
            : 0.08;
      const lokiHeadX = curPhase === "celebrating" ? Math.sin(t * 3.2) * 0.06 - 0.04 : 0.02;
      lokesh.head.rotation.y = THREE.MathUtils.damp(lokesh.head.rotation.y, lokiHeadY, 5, dt);
      lokesh.head.rotation.x = THREE.MathUtils.damp(lokesh.head.rotation.x, lokiHeadX, 5, dt);

      let lRShX = -0.14;
      let lRElX = -0.34;
      let lLShX = -0.1;
      let lLElX = -0.26;

      if (curPhase === "handing") {
        lRShX = -0.82;
        lRElX = -0.45;
      } else if (curPhase === "celebrating") {
        // Warm realistic chai toast raise (no cartoony jumping!)
        lRShX = -1.05 + Math.sin(t * 3.2) * 0.06;
        lRElX = -0.92;
        lLShX = -0.28;
        lLElX = -0.52;
      }

      lokesh.rightShoulder.rotation.x = THREE.MathUtils.damp(
        lokesh.rightShoulder.rotation.x,
        lRShX,
        7,
        dt,
      );
      lokesh.rightElbow.rotation.x = THREE.MathUtils.damp(
        lokesh.rightElbow.rotation.x,
        lRElX,
        7,
        dt,
      );
      lokesh.leftShoulder.rotation.x = THREE.MathUtils.damp(
        lokesh.leftShoulder.rotation.x,
        lLShX,
        7,
        dt,
      );
      lokesh.leftElbow.rotation.x = THREE.MathUtils.damp(
        lokesh.leftElbow.rotation.x,
        lLElX,
        7,
        dt,
      );

      // Keep steaming kulhad cups level & upright regardless of shoulder/elbow pitch (no spilled chai!)
      chaiWala.handingCup.group.rotation.x = -(
        chaiWala.leftShoulder.rotation.x + chaiWala.leftElbow.rotation.x
      );
      lokesh.celebrationCup.group.rotation.x = -(
        lokesh.rightShoulder.rotation.x + lokesh.rightElbow.rotation.x
      );

      // Rising Steam & Subtle Warm Celebration Sparkles
      animateSteam(counterCup.steamPuffs, t, curPhase === "pouring" || curPhase === "idle");
      animateSteam(chaiWala.handingCup.steamPuffs, t, curPhase === "handing");
      animateSteam(lokesh.celebrationCup.steamPuffs, t, curPhase === "celebrating");

      if (curPhase === "celebrating") {
        for (let idx = 0; idx < sparkles.length; idx++) {
          const sp = sparkles[idx];
          const cycle = (t * 0.72 + idx * 0.09) % 1.35;
          const radius = 0.24 + cycle * sp.speed * 1.1;
          sp.mesh.position.set(
            0.42 + Math.cos(sp.angle) * radius,
            1.65 + Math.sin(cycle * Math.PI) * sp.height - cycle * 0.3,
            1.15 + Math.sin(sp.angle) * radius,
          );
          sp.mesh.rotation.y = t * 3.5 + idx;
          sp.mesh.scale.setScalar(Math.max(0.01, Math.sin((cycle / 1.35) * Math.PI)));
        }
      }

      // Interactive 3D Menu Plaques (glare-free face material at index 4)
      for (let i = 0; i < plaques.length; i++) {
        const entry = plaques[i];
        const active = hoveredTierId === entry.tier.id || curTier.id === entry.tier.id;
        const mats = entry.mesh.material as THREE.Material[];
        const faceMat = mats[4] as THREE.MeshBasicMaterial;
        const targetTex = active ? entry.highlightTex : entry.normalTex;
        if (faceMat.map !== targetTex) {
          faceMat.map = targetTex;
          faceMat.needsUpdate = true;
        }
        const targetZ = active ? 0.088 : 0.056;
        entry.mesh.position.z = THREE.MathUtils.damp(entry.mesh.position.z, targetZ, 10, dt);
      }

      // Smooth frame-rate-independent preset camera transitions (uses realDt so software WebGL zooms crisply)
      if (desiredCameraRef.current.animating) {
        const speed = curPhase === "pouring" ? 11.5 : 7.5;
        const alpha = 1 - Math.exp(-speed * realDt);
        camera.position.lerp(desiredCameraRef.current.pos, alpha);
        controls.target.lerp(desiredCameraRef.current.target, alpha);
        if (camera.position.distanceTo(desiredCameraRef.current.pos) < 0.03) {
          camera.position.copy(desiredCameraRef.current.pos);
          controls.target.copy(desiredCameraRef.current.target);
          desiredCameraRef.current.animating = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      lastRenderAt = now;

      scheduleNext();
    };

    updateRenderingAttr();
    renderFrame();

    return () => {
      alive = false;
      wakeLoopRef.current = null;
      cancelPendingLoop();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("scroll", onWindowScroll);
      resizeObserver.disconnect();
      controls.removeEventListener("start", onControlsStart);
      controls.removeEventListener("end", onControlsEnd);
      renderer.domElement.removeEventListener("pointerenter", onPointerEnter);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      plaques.forEach((p) => {
        p.normalTex.dispose();
        p.highlightTex.dispose();
      });
      textures.dispose();
      controls.dispose();
      disposeEnv();
      disposeSceneResources(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={rootRef}
      data-testid="chai-3d-canvas"
      data-phase={phase}
      data-rendering="active"
      className="relative h-[430px] w-full overflow-hidden rounded-3xl border border-line bg-[#161221] shadow-[0_28px_70px_-24px_rgba(15,23,42,0.45)] sm:h-[500px] lg:h-[560px]"
    >
      {/* Dedicated isolated mount target so React overlay updates never collide with Three.js canvas */}
      <div ref={canvasMountRef} className="h-full w-full" />

      {failed && (
        <div className="absolute inset-0 flex h-full w-full flex-col items-center justify-center bg-[#161221] p-8 text-center text-white">
          <p className="font-display text-2xl font-bold">Loki&apos;s 3D Mumbai Chai Tapri</p>
          <p className="mt-2 text-sm text-amber-200/80">
            Pick any Chai tier below to brew a cup and trigger Lokesh&apos;s celebration!
          </p>
        </div>
      )}

      {/* Solid non-blurred bottom camera controls dock (never blurs over WebGL) */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="3D Tapri camera angles"
          className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/15 bg-[#120D22]/95 p-1"
        >
          {(
            [
              { id: "stall", label: "Full Tapri" },
              { id: "menu", label: "3D Menu" },
              { id: "pour", label: "Kettle View" },
            ] as const
          ).map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => {
                triggerHaptic("micro");
                setCameraView(cam.id);
              }}
              className={`tactile-press whitespace-nowrap rounded-full px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors ${
                cameraView === cam.id
                  ? "bg-amber-500 text-slate-950"
                  : "text-amber-100/80 hover:text-white"
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        <span className="hidden rounded-full border border-white/15 bg-[#120D22]/95 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-amber-200 sm:inline-block">
          Click 3D menu plaques or drag to orbit
        </span>
      </div>
    </div>
  );
}
