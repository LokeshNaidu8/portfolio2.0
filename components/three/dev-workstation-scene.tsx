"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Code2 } from "lucide-react";
import {
  computeDampFactor,
  getThreeRenderProfile,
  readBrowserPerformanceTier,
  shouldSkipFrame,
} from "@/lib/perf-profile";
import { detectSoftwareGl, scheduleAfterDraw } from "@/lib/webgl";
import { triggerHaptic } from "@/lib/haptics";
import { isLokiBotBusy } from "@/lib/gemmaWorkerSingleton";
import {
  attachStudioEnvironment,
  createContactShadowTexture,
  disposeSceneResources,
} from "./r3f-helpers";
import { CodeResumeModal } from "./code-resume-modal";

/**
 * Architectural 3D Executive Studio Workstation (Pure Three.js).
 * Click the primary 5K Studio Display (or the accessible "Inspect Resume.py" trigger)
 * to smoothly zoom the camera into the monitor, dim all surrounding lights to spotlight
 * only the desktop display, and open Lokesh Naidu's full code-formatted resume.
 */

const PRIMARY_IDE_LINES = [
  { num: "01", text: "@dataclass(frozen=True)", color: "#38BDF8" },
  { num: "02", text: "class LokeshNaidu:", color: "#FBBF24" },
  { num: "03", text: '    role = "Software Developer @ SearchIQ"', color: "#34D399" },
  { num: "04", text: "    exp_years = 5  # Mumbai, IN", color: "#94A3B8" },
  { num: "05", text: "", color: "#E2E8F0" },
  { num: "06", text: "    # SearchIQ (2023 - Present)", color: "#64748B" },
  { num: "07", text: "    streaming = ['AWS Kinesis/SQS', 'Pinot']", color: "#A78BFA" },
  { num: "08", text: "    backend   = ['Django', 'DRF', 'PostgreSQL']", color: "#38BDF8" },
  { num: "09", text: "    cloud     = ['AWS Lambda', 'SQS', 'Docker']", color: "#34D399" },
  { num: "10", text: "", color: "#E2E8F0" },
  { num: "11", text: "    # Jeena & Co | Mirats Insights (12 devs)", color: "#64748B" },
  { num: "12", text: '    def inspect_resume(self) -> "Click Screen":', color: "#F472B6" },
  { num: "13", text: "        return open_full_code_resume()", color: "#38BDF8" },
];

const TERMINAL_LINES = [
  { text: "$ loki-cluster status", color: "#38BDF8" },
  { text: "aws-sqs-queue  [ACTIVE]", color: "#34D399" },
  { text: "aws-kinesis    1.2M/day", color: "#E2E8F0" },
  { text: "apache-pinot   p99 14ms", color: "#34D399" },
  { text: "django-drf     200 OK", color: "#38BDF8" },
  { text: "postgresql     indexed", color: "#A78BFA" },
  { text: "docker-ci      passing", color: "#34D399" },
  { text: "", color: "#64748B" },
  { text: "$ git log -1 --oneline", color: "#38BDF8" },
  { text: "a91f4c2 feat: sub-ms", color: "#FBBF24" },
  { text: "        pinot pipeline", color: "#94A3B8" },
  { text: "", color: "#64748B" },
  { text: "$ claude diff --review", color: "#38BDF8" },
  { text: "✓ 0 issues found", color: "#34D399" },
];

function createWoodTableTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#261c17";
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 110; i++) {
    const y = (i / 110) * 512;
    const tone = i % 3 === 0 ? "rgba(68, 46, 34, 0.42)" : "rgba(18, 13, 10, 0.35)";
    ctx.fillStyle = tone;
    ctx.fillRect(0, y, 512, 2 + (i % 4));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createPrimaryDisplayTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Deep IDE slate background
  const bg = ctx.createLinearGradient(0, 0, 1024, 576);
  bg.addColorStop(0, "#090E1A");
  bg.addColorStop(1, "#0F172A");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 576);

  // Subtle left sidebar explorer
  ctx.fillStyle = "#0B1120";
  ctx.fillRect(0, 44, 180, 504);
  ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(180, 44);
  ctx.lineTo(180, 548);
  ctx.stroke();

  // Top macOS IDE bar
  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, 1024, 44);
  ["#F43F5E", "#F59E0B", "#10B981"].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(28 + i * 22, 22, 6, 0, Math.PI * 2);
    ctx.fill();
  });

  // Active tab pill
  ctx.fillStyle = "#090E1A";
  ctx.fillRect(182, 8, 220, 36);
  ctx.fillStyle = "#38BDF8";
  ctx.fillRect(182, 8, 220, 3);
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "600 16px monospace";
  ctx.fillText("lokesh_naidu.py", 204, 30);

  // Right prompt hint on title bar
  ctx.fillStyle = "#38BDF8";
  ctx.font = "600 14px monospace";
  ctx.fillText("[ CLICK SCREEN TO INSPECT ]", 756, 28);

  // Sidebar items
  ctx.fillStyle = "#64748B";
  ctx.font = "600 12px monospace";
  ctx.fillText("EXPLORER", 20, 74);
  ctx.fillStyle = "#38BDF8";
  ctx.fillRect(14, 88, 152, 30);
  ctx.fillStyle = "#090E1A";
  ctx.font = "700 13px monospace";
  ctx.fillText("lokesh_naidu.py", 24, 108);
  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 13px monospace";
  ctx.fillText("architecture.json", 24, 140);
  ctx.fillText("pipelines.yaml", 24, 170);
  ctx.fillText("resume.pdf", 24, 200);

  // Code lines
  ctx.font = "500 21px monospace";
  PRIMARY_IDE_LINES.forEach((line, idx) => {
    const y = 92 + idx * 33;
    ctx.fillStyle = "#475569";
    ctx.fillText(line.num, 200, y);
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, 246, y);
  });

  // Bottom IDE status bar
  ctx.fillStyle = "#1E293B";
  ctx.fillRect(0, 548, 1024, 28);
  ctx.fillStyle = "#38BDF8";
  ctx.fillRect(0, 548, 128, 28);
  ctx.fillStyle = "#090E1A";
  ctx.font = "700 13px monospace";
  ctx.fillText("PYTHON 3.12", 18, 566);
  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 13px monospace";
  ctx.fillText("UTF-8   ·   0 Errors   ·   Lokesh Naidu Portfolio Studio", 148, 566);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSecondaryTerminalTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#080D18";
  ctx.fillRect(0, 0, 384, 640);

  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, 384, 40);
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 14px monospace";
  ctx.fillText("zsh — prod-telemetry", 18, 25);

  ctx.font = "500 18px monospace";
  TERMINAL_LINES.forEach((line, idx) => {
    const y = 80 + idx * 34;
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, 20, y);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function DevWorkstationScene() {
  const containerRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const hoveredMonitorRef = useRef(false);
  const zoomedRef = useRef(false);
  const modalTimerRef = useRef<number | null>(null);
  const wakeLoopRef = useRef<(() => void) | null>(null);

  const [failed, setFailed] = useState(false);
  const [monitorHovered, setMonitorHovered] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [resumeOpen, setResumeOpen] = useState(false);

  const openResumeZoom = useCallback(() => {
    if (zoomedRef.current) return;
    triggerHaptic("select");
    zoomedRef.current = true;
    setZoomed(true);
    wakeLoopRef.current?.();
    if (modalTimerRef.current) {
      window.clearTimeout(modalTimerRef.current);
    }
    // Let the camera zoom cleanly into the highlighted desktop screen before expanding the full IDE overlay
    modalTimerRef.current = window.setTimeout(() => {
      setResumeOpen(true);
    }, 460);
  }, []);

  const closeResumeZoom = useCallback(() => {
    if (modalTimerRef.current) {
      window.clearTimeout(modalTimerRef.current);
      modalTimerRef.current = null;
    }
    setResumeOpen(false);
    zoomedRef.current = false;
    setZoomed(false);
    wakeLoopRef.current?.();
  }, []);

  // Store latest openResumeZoom callback in a ref so the WebGLRenderer mounts once and never resets
  const openResumeZoomRef = useRef(openResumeZoom);
  openResumeZoomRef.current = openResumeZoom;

  useEffect(() => {
    return () => {
      if (modalTimerRef.current) {
        window.clearTimeout(modalTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const perfTier = readBrowserPerformanceTier(isSoftwareGl);
    const renderProfile = getThreeRenderProfile(perfTier, window.devicePixelRatio);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: renderProfile.antialias,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setFailed(true);
      return;
    }

    renderer.setPixelRatio(renderProfile.pixelRatio);
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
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

    const scene = new THREE.Scene();
    const disposeEnv = attachStudioEnvironment(renderer, scene, 0.85);

    const camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      40,
    );
    const defaultCamPos = new THREE.Vector3(0.45, 1.24, 4.45);
    const defaultTarget = new THREE.Vector3(0.02, 0.44, -0.08);
    const zoomCamPos = new THREE.Vector3(0.08, 0.54, 1.32);
    const zoomTarget = new THREE.Vector3(0.08, 0.54, -0.34);

    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    renderer.domElement.style.touchAction = "pan-y";
    controls.enableDamping = true;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI / 3.4;
    controls.maxPolarAngle = Math.PI / 2.08;
    controls.minAzimuthAngle = -Math.PI / 4.2;
    controls.maxAzimuthAngle = Math.PI / 4.2;
    controls.target.copy(defaultTarget);
    controls.update();

    // Executive Architectural 3-Point Studio Lighting + Dedicated Desktop Focus Spotlight
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.85);
    keyLight.position.set(3.8, 5.4, 4.2);
    keyLight.castShadow = renderProfile.shadowsEnabled;
    keyLight.shadow.mapSize.set(renderProfile.shadowMapSize, renderProfile.shadowMapSize);
    scene.add(keyLight);

    const deskLampLight = new THREE.PointLight(0xfde68a, 1.15, 7.5);
    deskLampLight.position.set(1.45, 1.15, -0.1);
    scene.add(deskLampLight);

    const rimLight = new THREE.PointLight(0x38bdf8, 0.85, 10);
    rimLight.position.set(-2.6, 1.65, -2.0);
    scene.add(rimLight);

    // Root architectural workstation group
    const deskGroup = new THREE.Group();
    deskGroup.position.set(0, -0.36, 0);
    deskGroup.rotation.set(0.04, -0.18, 0);
    scene.add(deskGroup);

    // Grounded soft contact shadow
    const shadowTex = createContactShadowTexture();
    if (shadowTex) {
      const shadowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 3.8),
        new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.7, depthWrite: false }),
      );
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = -1.04;
      deskGroup.add(shadowMesh);
    }

    // Shared PBR studio materials
    const anodizedSilverMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.86,
    });
    const darkAluminumMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.34,
      metalness: 0.78,
    });
    const matteObsidianMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.52,
      metalness: 0.22,
    });
    const brassAccentMat = new THREE.MeshStandardMaterial({
      color: 0xd4a373,
      roughness: 0.28,
      metalness: 0.84,
    });

    // Dark Walnut Architectural Tabletop
    const woodTex = createWoodTableTexture();
    const tabletop = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.1, 1.78),
      new THREE.MeshStandardMaterial({
        map: woodTex ?? undefined,
        color: 0x3b2b22,
        roughness: 0.56,
        metalness: 0.06,
      }),
    );
    tabletop.castShadow = true;
    tabletop.receiveShadow = true;
    deskGroup.add(tabletop);

    // Subtle dark-aluminum front chamfer trim
    const frontTrim = new THREE.Mesh(
      new THREE.BoxGeometry(3.61, 0.024, 0.02),
      darkAluminumMat,
    );
    frontTrim.position.set(0, -0.042, 0.89);
    deskGroup.add(frontTrim);

    // Architectural Rectangular Aluminum Leg Frames (left & right) + Crossbar
    const legPostGeo = new THREE.BoxGeometry(0.065, 1.0, 0.065);
    for (const sideX of [-1.56, 1.56]) {
      for (const sideZ of [-0.7, 0.7]) {
        const post = new THREE.Mesh(legPostGeo, darkAluminumMat);
        post.position.set(sideX, -0.55, sideZ);
        post.castShadow = true;
        deskGroup.add(post);
      }
      const bottomRunner = new THREE.Mesh(
        new THREE.BoxGeometry(0.065, 0.05, 1.46),
        darkAluminumMat,
      );
      bottomRunner.position.set(sideX, -1.02, 0);
      deskGroup.add(bottomRunner);
    }
    const rearCrossbar = new THREE.Mesh(
      new THREE.BoxGeometry(3.12, 0.055, 0.045),
      darkAluminumMat,
    );
    rearCrossbar.position.set(0, -0.58, -0.7);
    deskGroup.add(rearCrossbar);

    // Matte Dark Microfiber Studio Desk Pad
    const deskPad = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.014, 0.88),
      new THREE.MeshStandardMaterial({ color: 0x0b101b, roughness: 0.92, metalness: 0.04 }),
    );
    deskPad.position.set(0.05, 0.057, 0.24);
    deskPad.receiveShadow = true;
    deskGroup.add(deskPad);

    // =========================================================================
    // PRIMARY 5K PRO STUDIO DISPLAY (Clickable & Focus-Highlighted Centerpiece)
    // =========================================================================
    const primaryStandBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.024, 0.34),
      anodizedSilverMat,
    );
    primaryStandBase.position.set(0.08, 0.062, -0.44);
    deskGroup.add(primaryStandBase);

    const primaryStandNeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.62, 0.032),
      anodizedSilverMat,
    );
    primaryStandNeck.position.set(0.08, 0.38, -0.5);
    primaryStandNeck.rotation.x = 0.07;
    deskGroup.add(primaryStandNeck);

    const primaryMonitorGroup = new THREE.Group();
    primaryMonitorGroup.position.set(0.08, 0.9, -0.36);
    deskGroup.add(primaryMonitorGroup);

    // Anodized Aluminum Rear Shell
    const aluminumBack = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 1.24, 0.048),
      anodizedSilverMat,
    );
    aluminumBack.castShadow = true;
    primaryMonitorGroup.add(aluminumBack);

    // Matte Black Glass Front Bezel
    const glassBezel = new THREE.Mesh(
      new THREE.BoxGeometry(2.11, 1.21, 0.016),
      matteObsidianMat,
    );
    glassBezel.position.z = 0.026;
    primaryMonitorGroup.add(glassBezel);

    // Interactive Highlight Halo Frame around the primary desktop display
    const highlightFrameMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.18,
    });
    const highlightFrame = new THREE.Mesh(
      new THREE.BoxGeometry(2.19, 1.29, 0.012),
      highlightFrameMat,
    );
    highlightFrame.position.z = 0.018;
    primaryMonitorGroup.add(highlightFrame);

    // High-Resolution Glare-Free Code Display Plane (anti-glare MeshBasicMaterial)
    const primaryTex = createPrimaryDisplayTexture();
    const primaryScreenMat = new THREE.MeshBasicMaterial({
      map: primaryTex ?? undefined,
      color: new THREE.Color(0.95, 0.95, 0.95),
      toneMapped: false,
    });
    const primaryScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.02, 1.13),
      primaryScreenMat,
    );
    primaryScreen.position.z = 0.036;
    primaryMonitorGroup.add(primaryScreen);

    // Clickable targets for Raycaster
    const clickableDesktopTargets: THREE.Object3D[] = [primaryScreen, glassBezel, aluminumBack];

    // =========================================================================
    // SECONDARY VERTICAL PORTRAIT MONITOR (Left, Angled Inward)
    // =========================================================================
    const sideMonitorGroup = new THREE.Group();
    sideMonitorGroup.position.set(-1.32, 0.84, -0.18);
    sideMonitorGroup.rotation.y = 0.42;
    deskGroup.add(sideMonitorGroup);

    const sideStand = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.56, 0.03),
      darkAluminumMat,
    );
    sideStand.position.set(0, -0.5, -0.05);
    sideMonitorGroup.add(sideStand);

    const sideBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.02, 0.24),
      darkAluminumMat,
    );
    sideBase.position.set(0, -0.78, -0.04);
    sideMonitorGroup.add(sideBase);

    const sideChassis = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 1.14, 0.042),
      darkAluminumMat,
    );
    sideChassis.castShadow = true;
    sideMonitorGroup.add(sideChassis);

    const terminalTex = createSecondaryTerminalTexture();
    const secondaryScreenMat = new THREE.MeshBasicMaterial({
      map: terminalTex ?? undefined,
      color: new THREE.Color(0.88, 0.88, 0.88),
      toneMapped: false,
    });
    const sideScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.62, 1.07),
      secondaryScreenMat,
    );
    sideScreen.position.z = 0.024;
    sideMonitorGroup.add(sideScreen);

    // =========================================================================
    // LOW-PROFILE ALUMINUM MECHANICAL KEYBOARD & ERGONOMIC MOUSE
    // =========================================================================
    const kbGroup = new THREE.Group();
    kbGroup.position.set(-0.02, 0.084, 0.26);
    kbGroup.rotation.x = 0.04;
    deskGroup.add(kbGroup);

    const kbBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.038, 0.38),
      darkAluminumMat,
    );
    kbBody.castShadow = true;
    kbGroup.add(kbBody);

    // Subtle cool-white backlit deck strip
    const kbBacklight = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.008, 0.33),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 }),
    );
    kbBacklight.position.y = 0.021;
    kbGroup.add(kbBacklight);

    const keycapGeo = new THREE.BoxGeometry(0.088, 0.02, 0.068);
    const keycapMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.62,
      metalness: 0.1,
    });
    const escKeyMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.4,
      metalness: 0.2,
    });
    const escKey = new THREE.Mesh(keycapGeo, escKeyMat);
    escKey.position.set(-0.465, 0.03, -0.115);
    kbGroup.add(escKey);

    // Single InstancedMesh for the remaining 39 dark keycaps (cuts 38 draw calls with identical geometry)
    const keyInstances = new THREE.InstancedMesh(keycapGeo, keycapMat, 39);
    const keyMatrix = new THREE.Matrix4();
    let keyIdx = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 10; c++) {
        if (r === 0 && c === 0) continue;
        keyMatrix.makeTranslation(-0.465 + c * 0.103, 0.03, -0.115 + r * 0.078);
        keyInstances.setMatrixAt(keyIdx++, keyMatrix);
      }
    }
    keyInstances.instanceMatrix.needsUpdate = true;
    kbGroup.add(keyInstances);

    // Ergonomic matte-obsidian mouse with machined silver scroll wheel
    const mouseGroup = new THREE.Group();
    mouseGroup.position.set(0.8, 0.08, 0.27);
    deskGroup.add(mouseGroup);

    const mouseBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.048, 0.29),
      matteObsidianMat,
    );
    mouseBody.castShadow = true;
    mouseGroup.add(mouseBody);

    const scrollWheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.036, 12),
      anodizedSilverMat,
    );
    scrollWheel.rotation.z = Math.PI / 2;
    scrollWheel.position.set(0, 0.024, -0.07);
    mouseGroup.add(scrollWheel);

    // =========================================================================
    // STUDIO MONITOR SPEAKER (Right Side) + ARCHITECTURAL LAMP + ESPRESSO TUMBLER
    // =========================================================================
    const speakerGroup = new THREE.Group();
    speakerGroup.position.set(1.44, 0.32, -0.42);
    speakerGroup.rotation.y = -0.28;
    deskGroup.add(speakerGroup);

    const speakerBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.52, 0.34),
      matteObsidianMat,
    );
    speakerBox.castShadow = true;
    speakerGroup.add(speakerBox);

    const wooferRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.012, 12, 28),
      brassAccentMat,
    );
    wooferRing.position.set(0, -0.07, 0.172);
    speakerGroup.add(wooferRing);

    const tweeterRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.042, 0.008, 12, 24),
      anodizedSilverMat,
    );
    tweeterRing.position.set(0, 0.13, 0.172);
    speakerGroup.add(tweeterRing);

    // Minimalist Architectural Desk Lamp (Right Corner)
    const lampGroup = new THREE.Group();
    lampGroup.position.set(1.52, 0.05, 0.16);
    deskGroup.add(lampGroup);

    const lampBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.13, 0.026, 24),
      darkAluminumMat,
    );
    lampBase.position.y = 0.013;
    lampGroup.add(lampBase);

    const lampStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.72, 12),
      brassAccentMat,
    );
    lampStem.position.set(0, 0.37, 0);
    lampGroup.add(lampStem);

    const lampArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.42, 12),
      brassAccentMat,
    );
    lampArm.rotation.z = Math.PI / 2.6;
    lampArm.position.set(-0.16, 0.78, 0);
    lampGroup.add(lampArm);

    const lampHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.09, 0.16, 20),
      darkAluminumMat,
    );
    lampHead.rotation.z = 0.42;
    lampHead.position.set(-0.34, 0.82, 0);
    lampGroup.add(lampHead);

    const lampBulb = new THREE.Mesh(
      new THREE.CircleGeometry(0.075, 16),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
    );
    lampBulb.rotation.x = Math.PI / 2;
    lampBulb.rotation.y = 0.42;
    lampBulb.position.set(-0.37, 0.75, 0);
    lampGroup.add(lampBulb);

    // Sleek Matte-Black Ceramic Tumbler on Steel Coaster
    const coaster = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.012, 24),
      anodizedSilverMat,
    );
    coaster.position.set(1.24, 0.056, 0.46);
    deskGroup.add(coaster);

    const tumbler = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.072, 0.21, 24),
      matteObsidianMat,
    );
    tumbler.position.set(1.24, 0.165, 0.46);
    tumbler.castShadow = true;
    deskGroup.add(tumbler);

    // =========================================================================
    // RAYCASTER HOVER & CLICK-TO-ZOOM INTERACTION
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const ndcPointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let cachedCanvasRect: DOMRect | null = null;
    const readCanvasRect = () => {
      if (!cachedCanvasRect) {
        cachedCanvasRect = renderer.domElement.getBoundingClientRect();
      }
      return cachedCanvasRect;
    };

    const updateNdc = (clientX: number, clientY: number, rect: DOMRect) => {
      ndcPointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      ndcPointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    };

    const isHittingDesktop = (clientX: number, clientY: number, rect: DOMRect) => {
      updateNdc(clientX, clientY, rect);
      raycaster.setFromCamera(ndcPointer, camera);
      return raycaster.intersectObjects(clickableDesktopTargets, false).length > 0;
    };

    const onPointerEnter = () => {
      cachedCanvasRect = renderer.domElement.getBoundingClientRect();
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      cachedCanvasRect = renderer.domElement.getBoundingClientRect();
      wakeRender();
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = readCanvasRect();
      pointerRef.current.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerRef.current.y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      wakeRender();

      if (zoomedRef.current || performance.now() - lastScrollAt < 120) return;
      const hit = isHittingDesktop(e.clientX, e.clientY, rect);
      if (hit !== hoveredMonitorRef.current) {
        hoveredMonitorRef.current = hit;
        setMonitorHovered(hit);
        renderer.domElement.style.cursor = hit ? "pointer" : "grab";
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (zoomedRef.current) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 8) return; // Ignore orbit drag
      if (isHittingDesktop(e.clientX, e.clientY, readCanvasRect())) {
        openResumeZoomRef.current();
      }
    };

    const onPointerLeave = () => {
      pointerRef.current = { x: 0, y: 0 };
      if (hoveredMonitorRef.current) {
        hoveredMonitorRef.current = false;
        setMonitorHovered(false);
      }
      renderer.domElement.style.cursor = "grab";
      wakeRender();
    };

    renderer.domElement.style.cursor = "grab";
    renderer.domElement.addEventListener("pointerenter", onPointerEnter, { passive: true });
    renderer.domElement.addEventListener("pointerdown", onPointerDown, { passive: true });
    renderer.domElement.addEventListener("pointermove", onPointerMove, { passive: true });
    renderer.domElement.addEventListener("pointerup", onPointerUp, { passive: true });
    renderer.domElement.addEventListener("pointerleave", onPointerLeave, { passive: true });

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      cachedCanvasRect = null;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      wakeRender();
    });
    resizeObserver.observe(container);

    // Visibility, scroll-yielding, and idle-settled scheduler (zero GPU burn offscreen or while scrolling)
    const clock = new THREE.Clock();
    const prevCamPos = new THREE.Vector3().copy(camera.position);
    let alive = true;
    let rafId = 0;
    let cancelAfterDraw: (() => void) | null = null;
    let wasZoomed = false;
    let isOrbitDragging = false;
    let isInView = true;
    let isDocHidden = document.hidden;
    let loopScheduled = false;
    let lastScrollAt = -1000;
    let lastRenderAt = -1000;
    let dirtyFrames = 3;

    const updateRenderingAttr = () => {
      container.dataset.rendering = isInView && !isDocHidden ? "active" : "paused";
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
        cancelAfterDraw = scheduleAfterDraw(renderer.getContext(), () => {
          loopScheduled = false;
          renderFrame();
        }, 90);
      } else {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          loopScheduled = false;
          renderFrame();
        });
      }
    };

    function wakeRender() {
      dirtyFrames = Math.max(dirtyFrames, 3);
      if (alive && isInView && !isDocHidden && !loopScheduled) {
        scheduleNext();
      }
    }

    wakeLoopRef.current = wakeRender;

    const onControlsStart = () => {
      isOrbitDragging = true;
      wakeRender();
    };
    const onControlsEnd = () => {
      isOrbitDragging = false;
      wakeRender();
    };
    controls.addEventListener("start", onControlsStart);
    controls.addEventListener("end", onControlsEnd);

    const onWindowScroll = () => {
      lastScrollAt = performance.now();
      cachedCanvasRect = null;
      wakeRender();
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
          wakeRender();
        }
      },
      { rootMargin: "0px", threshold: 0.01 },
    );
    intersectionObserver.observe(container);

    const onVisibilityChange = () => {
      isDocHidden = document.hidden;
      updateRenderingAttr();
      if (isDocHidden) {
        cancelPendingLoop();
      } else if (isInView) {
        clock.getDelta();
        wakeRender();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const renderFrame = () => {
      if (!alive || !isInView || isDocHidden) return;
      const now = performance.now();
      const isZoomed = zoomedRef.current;
      const isHovered = hoveredMonitorRef.current;
      const isScrolling = now - lastScrollAt < 150;
      const isInteractive = isZoomed || wasZoomed || isHovered || isOrbitDragging;

      if (!isInteractive && isLokiBotBusy()) {
        scheduleNext();
        return;
      }

      if (
        dirtyFrames <= 0 &&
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

      const dt = Math.min(0.05, Math.max(0.001, clock.getDelta()));
      const t = clock.elapsedTime;
      const deskFactor = computeDampFactor(7, dt);
      const zoomFactor = computeDampFactor(7.5, dt);
      const unzoomFactor = computeDampFactor(6.5, dt);
      const lightFactor = computeDampFactor(7.5, dt);
      const highlightFactor = computeDampFactor(9.5, dt);

      // Desk subtle parallax when exploring, locks dead-on facing the user when zoomed into the desktop
      const targetDeskRotY = isZoomed ? 0 : -0.18 + pointerRef.current.x * 0.14;
      const targetDeskRotX = isZoomed ? 0 : 0.04 + pointerRef.current.y * 0.05;
      const deskDelta =
        Math.abs(targetDeskRotY - deskGroup.rotation.y) +
        Math.abs(targetDeskRotX - deskGroup.rotation.x);
      deskGroup.rotation.y += (targetDeskRotY - deskGroup.rotation.y) * deskFactor;
      deskGroup.rotation.x += (targetDeskRotX - deskGroup.rotation.x) * deskFactor;

      prevCamPos.copy(camera.position);
      if (isZoomed) {
        controls.enabled = false;
        camera.position.lerp(zoomCamPos, zoomFactor);
        controls.target.lerp(zoomTarget, zoomFactor);
        camera.lookAt(controls.target);
        wasZoomed = true;
      } else {
        if (wasZoomed) {
          camera.position.lerp(defaultCamPos, unzoomFactor);
          controls.target.lerp(defaultTarget, unzoomFactor);
          if (camera.position.distanceTo(defaultCamPos) < 0.06) {
            wasZoomed = false;
            controls.enabled = true;
          }
        } else {
          controls.enabled = true;
        }
        controls.update();
      }
      const camMovedSq = camera.position.distanceToSquared(prevCamPos);

      // Lighting choreography: dim surrounding studio lights & keep ONLY the glare-free desktop screen crisp and bright on zoom!
      const targetHemi = isZoomed ? 0.06 : 0.72;
      const targetKey = isZoomed ? 0.12 : 1.85;
      const targetLamp = isZoomed ? 0.04 : 1.15;
      const targetRim = isZoomed ? 0.06 : 0.85;
      const targetPrimaryBrightness = isZoomed ? 1.0 : isHovered ? 0.99 : 0.94;
      const targetSecondaryBrightness = isZoomed ? 0.18 : 0.86;
      const targetHighlightOpacity = isZoomed
        ? 0.92
        : isHovered
          ? 0.65 + Math.sin(t * 5) * 0.12
          : 0.14;

      const lightDelta =
        Math.abs(targetHemi - hemiLight.intensity) +
        Math.abs(targetKey - keyLight.intensity) +
        Math.abs(targetHighlightOpacity - highlightFrameMat.opacity);

      hemiLight.intensity += (targetHemi - hemiLight.intensity) * lightFactor;
      keyLight.intensity += (targetKey - keyLight.intensity) * lightFactor;
      deskLampLight.intensity += (targetLamp - deskLampLight.intensity) * lightFactor;
      rimLight.intensity += (targetRim - rimLight.intensity) * lightFactor;
      const nextPrimary =
        primaryScreenMat.color.r + (targetPrimaryBrightness - primaryScreenMat.color.r) * lightFactor;
      primaryScreenMat.color.setScalar(nextPrimary);
      const nextSecondary =
        secondaryScreenMat.color.r +
        (targetSecondaryBrightness - secondaryScreenMat.color.r) * lightFactor;
      secondaryScreenMat.color.setScalar(nextSecondary);
      highlightFrameMat.opacity +=
        (targetHighlightOpacity - highlightFrameMat.opacity) * highlightFactor;

      renderer.render(scene, camera);
      lastRenderAt = now;
      if (dirtyFrames > 0) dirtyFrames -= 1;

      const isSettled =
        !isInteractive &&
        dirtyFrames === 0 &&
        deskDelta < 0.0005 &&
        lightDelta < 0.001 &&
        camMovedSq < 1e-8;

      if (!isSettled) {
        scheduleNext();
      }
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
      controls.dispose();
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("pointerenter", onPointerEnter);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
      disposeEnv();
      disposeSceneResources(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <>
      <div
        ref={containerRef}
        data-testid="home-3d-canvas"
        data-zoomed={zoomed ? "true" : "false"}
        data-rendering="active"
        className="relative h-[360px] w-full overflow-hidden rounded-3xl border border-slate-700/40 bg-gradient-to-b from-[#0b101d] via-[#0f172a] to-[#090d17] shadow-[0_28px_70px_-24px_rgba(2,6,23,0.65)] sm:h-[430px] lg:h-[490px]"
      >
        {failed && (
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-slate-200">
            <p className="font-display text-lg font-bold">Lokesh Naidu — Studio Workstation</p>
            <p className="mt-1 text-xs text-slate-400">
              Click below to inspect the full code-formatted resume
            </p>
          </div>
        )}

        {/* Solid non-blurred bottom studio control strip (never blurs over active WebGL canvas) */}
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full border border-slate-700/80 bg-[#0b1120]/95 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-300">
            {zoomed
              ? "Focusing desktop display..."
              : monitorHovered
                ? "Click monitor to zoom into resume.py"
                : "Click desktop monitor · Drag to orbit"}
          </span>

          <button
            type="button"
            onClick={openResumeZoom}
            aria-label="Zoom into desktop screen and inspect resume in code format"
            className="tactile-press pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Inspect Resume.py</span>
          </button>
        </div>
      </div>

      <CodeResumeModal open={resumeOpen} onClose={closeResumeZoom} />
    </>
  );
}
