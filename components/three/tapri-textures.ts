import * as THREE from "three";
import type { ChaiTier } from "@/lib/site";

export interface TapriTextureBundle {
  woodAlbedo: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  metalRoofAlbedo: THREE.CanvasTexture;
  metalRoofBump: THREE.CanvasTexture;
  steelAlbedo: THREE.CanvasTexture;
  steelBump: THREE.CanvasTexture;
  streetAlbedo: THREE.CanvasTexture;
  streetBump: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  gamchaAlbedo: THREE.CanvasTexture;
  signboardAlbedo: THREE.CanvasTexture;
  menuHeaderAlbedo: THREE.CanvasTexture;
  chaiWalaFaceAlbedo: THREE.CanvasTexture;
  lokeshFaceAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  {
    srgb = true,
    repeatX = 1,
    repeatY = 1,
    anisotropy = 4,
  }: { srgb?: boolean; repeatX?: number; repeatY?: number; anisotropy?: number } = {},
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createTeakWoodTextures(aniso: number) {
  const [cA, ctxA] = makeCanvas(512, 512);
  const [cB, ctxB] = makeCanvas(512, 512);

  ctxA.fillStyle = "#5c3821";
  ctxA.fillRect(0, 0, 512, 512);
  ctxB.fillStyle = "#808080";
  ctxB.fillRect(0, 0, 512, 512);

  // Horizontal teak planks with organic grain streaks & weathered seams
  const plankCount = 6;
  const ph = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const py = p * ph;
    const toneShift = ((p * 17) % 18) - 9;
    ctxA.fillStyle = `rgb(${94 + toneShift}, ${56 + Math.round(toneShift * 0.7)}, ${33 + Math.round(toneShift * 0.4)})`;
    ctxA.fillRect(0, py + 2, 512, ph - 4);

    // Fine fibrous grain lines
    for (let g = 0; g < 26; g++) {
      const gy = py + 4 + (g / 26) * (ph - 8);
      const dark = g % 2 === 0;
      ctxA.strokeStyle = dark ? "rgba(38, 20, 10, 0.28)" : "rgba(148, 96, 56, 0.22)";
      ctxA.lineWidth = 1 + (g % 2);
      ctxA.beginPath();
      ctxA.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 64) {
        const wave = Math.sin(x * 0.018 + p * 2.1 + g * 0.7) * 2.2;
        ctxA.lineTo(x, gy + wave);
      }
      ctxA.stroke();

      ctxB.strokeStyle = dark ? "rgba(95,95,95,0.45)" : "rgba(165,165,165,0.35)";
      ctxB.lineWidth = 1.5;
      ctxB.beginPath();
      ctxB.moveTo(0, gy);
      ctxB.lineTo(512, gy);
      ctxB.stroke();
    }

    // Plank dark shadow groove
    ctxA.fillStyle = "#2b160a";
    ctxA.fillRect(0, py, 512, 3);
    ctxB.fillStyle = "#202020";
    ctxB.fillRect(0, py, 512, 4);
  }

  return {
    woodAlbedo: finalizeTex(cA, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: aniso }),
    woodBump: finalizeTex(cB, { srgb: false, repeatX: 2, repeatY: 1, anisotropy: aniso }),
  };
}

function createCorrugatedRoofTextures(aniso: number) {
  const [cA, ctxA] = makeCanvas(512, 512);
  const [cB, ctxB] = makeCanvas(512, 512);

  // Authentic weathered terracotta-rust & galvanized Mumbai tapri corrugated metal sheet
  const ribs = 16;
  const rw = 512 / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * rw;
    const gradA = ctxA.createLinearGradient(x, 0, x + rw, 0);
    gradA.addColorStop(0, "#4c3832");
    gradA.addColorStop(0.28, "#8c4a32");
    gradA.addColorStop(0.5, "#a65d3f");
    gradA.addColorStop(0.76, "#693e30");
    gradA.addColorStop(1, "#41302b");
    ctxA.fillStyle = gradA;
    ctxA.fillRect(x, 0, rw + 1, 512);

    const gradB = ctxB.createLinearGradient(x, 0, x + rw, 0);
    gradB.addColorStop(0, "#242424");
    gradB.addColorStop(0.5, "#ebebeb");
    gradB.addColorStop(1, "#242424");
    ctxB.fillStyle = gradB;
    ctxB.fillRect(x, 0, rw + 1, 512);
  }

  // Subtle weathered rain streaks & bolt heads
  for (let s = 0; s < 40; s++) {
    const sx = (s * 47) % 512;
    const sy = (s * 83) % 400;
    ctxA.fillStyle = s % 3 === 0 ? "rgba(42, 26, 20, 0.24)" : "rgba(180, 118, 72, 0.16)";
    ctxA.fillRect(sx, sy, 6 + (s % 12), 80 + (s % 90));
  }

  return {
    metalRoofAlbedo: finalizeTex(cA, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: aniso }),
    metalRoofBump: finalizeTex(cB, { srgb: false, repeatX: 2, repeatY: 1, anisotropy: aniso }),
  };
}

function createBrushedSteelTextures(aniso: number) {
  const [cA, ctxA] = makeCanvas(256, 256);
  const [cB, ctxB] = makeCanvas(256, 256);

  ctxA.fillStyle = "#c8cfd6";
  ctxA.fillRect(0, 0, 256, 256);
  ctxB.fillStyle = "#808080";
  ctxB.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const v = 188 + ((y * 23) % 28);
    ctxA.fillStyle = `rgba(${v}, ${v + 4}, ${v + 8}, 0.45)`;
    ctxA.fillRect(0, y, 256, 1);
    const b = 110 + ((y * 19) % 36);
    ctxB.fillStyle = `rgb(${b},${b},${b})`;
    ctxB.fillRect(0, y, 256, 1);
  }

  return {
    steelAlbedo: finalizeTex(cA, { srgb: true, repeatX: 2, repeatY: 1, anisotropy: aniso }),
    steelBump: finalizeTex(cB, { srgb: false, repeatX: 2, repeatY: 1, anisotropy: aniso }),
  };
}

function createMumbaiStreetTextures(aniso: number) {
  const [cA, ctxA] = makeCanvas(512, 512);
  const [cB, ctxB] = makeCanvas(512, 512);

  ctxA.fillStyle = "#201d29";
  ctxA.fillRect(0, 0, 512, 512);
  ctxB.fillStyle = "#2e2e2e";
  ctxB.fillRect(0, 0, 512, 512);

  // Realistic interlocking Mumbai footpath paver blocks with subtle grit & mortar lines
  const rows = 8;
  const cols = 6;
  const w = 512 / cols;
  const h = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const off = r % 2 === 0 ? 0 : w * 0.5;
      const x = (c * w + off) % 512;
      const y = r * h;
      const base = 46 + ((r * 17 + c * 29) % 18);
      ctxA.fillStyle = `rgb(${base + 6}, ${base + 3}, ${base + 8})`;
      ctxA.fillRect(x + 2, y + 2, w - 4, h - 4);

      const bv = 138 + ((r * 13 + c * 7) % 32);
      ctxB.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctxB.fillRect(x + 3, y + 3, w - 6, h - 6);
    }
  }

  // Fine asphalt/stone micro-speckle
  for (let i = 0; i < 900; i++) {
    const px = (i * 73) % 512;
    const py = (i * 137) % 512;
    ctxA.fillStyle = i % 2 === 0 ? "rgba(255,244,230,0.05)" : "rgba(10,8,16,0.14)";
    ctxA.fillRect(px, py, 2, 2);
  }

  return {
    streetAlbedo: finalizeTex(cA, { srgb: true, repeatX: 7, repeatY: 7, anisotropy: aniso }),
    streetBump: finalizeTex(cB, { srgb: false, repeatX: 7, repeatY: 7, anisotropy: aniso }),
  };
}

function createFabricBumpTexture(aniso: number) {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    ctx.fillStyle = "rgba(205,205,205,0.35)";
    ctx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = "rgba(65,65,65,0.32)";
    ctx.fillRect(x, 0, 2, 128);
  }
  return finalizeTex(c, { srgb: false, repeatX: 4, repeatY: 4, anisotropy: aniso });
}

function createGamchaTexture(aniso: number) {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = "#f4e6d0";
  ctx.fillRect(0, 0, 256, 256);

  // Classic Indian red-and-cream handloom checkered gamcha pattern
  for (let i = 0; i < 256; i += 24) {
    ctx.fillStyle = "rgba(185, 28, 28, 0.72)";
    ctx.fillRect(i, 0, 10, 256);
    ctx.fillRect(0, i, 256, 10);
    ctx.fillStyle = "rgba(127, 29, 29, 0.4)";
    ctx.fillRect(i + 14, 0, 3, 256);
    ctx.fillRect(0, i + 14, 256, 3);
  }
  return finalizeTex(c, { srgb: true, repeatX: 1, repeatY: 2, anisotropy: aniso });
}

/**
 * Generates an expressive, warm, anatomically shaded human face texture mapped cleanly
 * onto the front hemisphere of a sculpted LatheGeometry head (no flat cartoon shapes).
 */
function createRealisticFaceTexture(
  variant: "chaiwala" | "lokesh",
  aniso: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);

  // Base warm South Asian skin tone
  const baseSkin = variant === "chaiwala" ? "#b47247" : "#c48458";
  const hairBase = variant === "chaiwala" ? "#1e1b1d" : "#15161c";
  ctx.fillStyle = baseSkin;
  ctx.fillRect(0, 0, 512, 256);

  // Natural hair base painted onto back/sides/top of head UV so sculpted hair blends seamlessly
  ctx.fillStyle = hairBase;
  ctx.fillRect(0, 0, 512, 74); // crown
  ctx.fillRect(0, 60, 152, 138); // right-back side
  ctx.fillRect(360, 60, 152, 138); // left-back side

  // Soft curved hairline at forehead (centered at u = 0.5 => cx = 256)
  const cx = 256;
  ctx.fillStyle = baseSkin;
  ctx.beginPath();
  ctx.ellipse(cx, 128, 108, 72, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle sideburn fade
  ctx.fillStyle = "rgba(24, 20, 22, 0.35)";
  ctx.fillRect(cx - 102, 112, 14, 42);
  ctx.fillRect(cx + 88, 112, 14, 42);

  // Warm forehead, cheek & under-chin anatomical contour shading
  const cheekTint = variant === "chaiwala" ? "rgba(168, 78, 48, 0.24)" : "rgba(188, 98, 66, 0.2)";
  for (const dir of [-1, 1]) {
    const ch = ctx.createRadialGradient(cx + dir * 44, 152, 6, cx + dir * 44, 152, 38);
    ch.addColorStop(0, cheekTint);
    ch.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = ch;
    ctx.beginPath();
    ctx.arc(cx + dir * 44, 152, 38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle under-jaw / neck shadow for depth
  const chinShade = ctx.createLinearGradient(0, 206, 0, 256);
  chinShade.addColorStop(0, "rgba(54, 26, 12, 0)");
  chinShade.addColorStop(1, "rgba(54, 26, 12, 0.42)");
  ctx.fillStyle = chinShade;
  ctx.fillRect(0, 206, 512, 50);

  // Expressive realistic eyes, sockets, eyelids & sculpted eyebrows
  for (const dir of [-1, 1]) {
    const ex = cx + dir * 32;
    const ey = 122;

    // Soft orbital eye socket shadow
    const sock = ctx.createRadialGradient(ex, ey, 4, ex, ey, 24);
    sock.addColorStop(0, "rgba(62, 32, 18, 0.32)");
    sock.addColorStop(1, "rgba(62, 32, 18, 0)");
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.arc(ex, ey, 24, 0, Math.PI * 2);
    ctx.fill();

    // Almond sclera (natural warm off-white, not stark neon white)
    ctx.fillStyle = "#efe8df";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 12.5, 6.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich dark brown iris
    ctx.fillStyle = "#29160d";
    ctx.beginPath();
    ctx.arc(ex, ey, 5.8, 0, Math.PI * 2);
    ctx.fill();

    // Pupil + subtle warm catchlight
    ctx.fillStyle = "#080504";
    ctx.beginPath();
    ctx.arc(ex, ey, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff8eb";
    ctx.beginPath();
    ctx.arc(ex + 2.2, ey - 2.1, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line & subtle crease
    ctx.strokeStyle = "#1e100a";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 0.5, 13, 6.8, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    ctx.strokeStyle = "rgba(66, 34, 18, 0.45)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 4, 13.5, 6.5, 0, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Natural sculpted eyebrows
    ctx.strokeStyle = variant === "chaiwala" ? "#1d1817" : "#141214";
    ctx.lineWidth = variant === "chaiwala" ? 5.2 : 4.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(ex - dir * 15, ey - 15);
    ctx.quadraticCurveTo(ex, ey - 20.5, ex + dir * 16, ey - 13.5);
    ctx.stroke();
  }

  // Soft nose bridge highlight & nostril shadows
  ctx.fillStyle = "rgba(255, 226, 198, 0.18)";
  ctx.fillRect(cx - 3.5, 122, 7, 30);
  ctx.fillStyle = "rgba(58, 28, 14, 0.36)";
  ctx.beginPath();
  ctx.ellipse(cx - 8, 155, 4.8, 2.5, -0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 8, 155, 4.8, 2.5, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Warm natural mouth / friendly smile
  ctx.fillStyle = "#7e3d32";
  ctx.beginPath();
  ctx.moveTo(cx - 20, 179);
  ctx.quadraticCurveTo(cx, 190, cx + 20, 179);
  ctx.quadraticCurveTo(cx, 173, cx - 20, 179);
  ctx.fill();
  ctx.strokeStyle = "#4d211a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 19, 179);
  ctx.quadraticCurveTo(cx, 185, cx + 19, 179);
  ctx.stroke();

  if (variant === "chaiwala") {
    // Classic full warm Indian mustache + light salt-and-pepper jawline stubble
    ctx.fillStyle = "#191618";
    ctx.beginPath();
    ctx.moveTo(cx, 163);
    ctx.quadraticCurveTo(cx - 18, 160, cx - 32, 175);
    ctx.quadraticCurveTo(cx - 16, 172, cx, 171);
    ctx.quadraticCurveTo(cx + 16, 172, cx + 32, 175);
    ctx.quadraticCurveTo(cx + 18, 160, cx, 163);
    ctx.fill();

    ctx.fillStyle = "rgba(38, 30, 28, 0.22)";
    ctx.beginPath();
    ctx.ellipse(cx, 198, 56, 22, 0, 0, Math.PI);
    ctx.fill();
  } else {
    // Neat modern trimmed beard & jawline fade for Lokesh
    ctx.fillStyle = "rgba(22, 18, 18, 0.42)";
    ctx.beginPath();
    ctx.moveTo(cx - 58, 156);
    ctx.quadraticCurveTo(cx - 48, 210, cx, 218);
    ctx.quadraticCurveTo(cx + 48, 210, cx + 58, 156);
    ctx.quadraticCurveTo(cx + 38, 192, cx, 196);
    ctx.quadraticCurveTo(cx - 38, 192, cx - 58, 156);
    ctx.fill();

    ctx.fillStyle = "rgba(22, 18, 18, 0.54)";
    ctx.beginPath();
    ctx.moveTo(cx - 21, 171);
    ctx.quadraticCurveTo(cx, 165, cx + 21, 171);
    ctx.quadraticCurveTo(cx, 174, cx - 21, 171);
    ctx.fill();
  }

  return finalizeTex(c, { srgb: true, anisotropy: aniso });
}

function createSignboardTexture(aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(768, 168);

  // Authentic weathered enamel & painted tin Mumbai tapri signboard
  const bg = ctx.createLinearGradient(0, 0, 768, 168);
  bg.addColorStop(0, "#7c2d12");
  bg.addColorStop(0.5, "#b45309");
  bg.addColorStop(1, "#78350f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 768, 168);

  // Inner cream decorative framing
  ctx.strokeStyle = "#fde68a";
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 744, 144);
  ctx.strokeStyle = "rgba(254, 243, 199, 0.45)";
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, 724, 124);

  // Corner brass rivets
  for (const [rx, ry] of [
    [32, 32],
    [736, 32],
    [32, 136],
    [736, 136],
  ]) {
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "#fffbeb";
  ctx.font = "900 50px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("LOKI'S MUMBAI TAPRI", 384, 86);

  ctx.fillStyle = "#fde68a";
  ctx.font = "700 21px monospace";
  ctx.fillText("CUTTING · MASALA · OOTY · DARJEELING CHAI", 384, 128);

  return finalizeTex(c, { srgb: true, anisotropy: aniso });
}

function createMenuHeaderTexture(aniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 96);
  ctx.fillStyle = "#141824";
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = "#d97706";
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 500, 84);
  ctx.fillStyle = "#fde68a";
  ctx.font = "800 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("CHAI MENU · TAP TO ORDER", 256, 60);
  return finalizeTex(c, { srgb: true, anisotropy: aniso });
}

export function createMenuPlaqueTexture(
  tier: ChaiTier,
  highlighted: boolean,
  aniso = 4,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 112);

  ctx.fillStyle = highlighted ? "#fffbeb" : "#151a26";
  ctx.fillRect(0, 0, 512, 112);

  ctx.fillStyle = tier.accentColor;
  ctx.fillRect(0, 0, 14, 112);

  ctx.strokeStyle = highlighted ? tier.accentColor : "#334155";
  ctx.lineWidth = highlighted ? 6 : 3;
  ctx.strokeRect(3, 3, 506, 106);

  ctx.fillStyle = highlighted ? "#0f172a" : "#f8fafc";
  ctx.font = "800 31px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(tier.shortLabel, 30, 50);

  ctx.fillStyle = highlighted ? "#475569" : "#94a3b8";
  ctx.font = "600 17px monospace";
  ctx.fillText(tier.name.length > 22 ? "DARJEELING ESTATE" : "TAP TO BREW", 30, 84);

  ctx.fillStyle = tier.accentColor;
  ctx.beginPath();
  ctx.roundRect(374, 22, 116, 68, 14);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 34px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(`₹${tier.priceInr}`, 432, 67);

  return finalizeTex(c, { srgb: true, anisotropy: aniso });
}

function createRadialContactShadow(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, "rgba(8, 6, 14, 0.56)");
  g.addColorStop(0.65, "rgba(8, 6, 14, 0.22)");
  g.addColorStop(1, "rgba(8, 6, 14, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finalizeTex(c, { srgb: false, anisotropy: 1 });
}

export function createTapriTextures(maxAnisotropy: number): TapriTextureBundle {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const { woodAlbedo, woodBump } = createTeakWoodTextures(aniso);
  const { metalRoofAlbedo, metalRoofBump } = createCorrugatedRoofTextures(aniso);
  const { steelAlbedo, steelBump } = createBrushedSteelTextures(aniso);
  const { streetAlbedo, streetBump } = createMumbaiStreetTextures(aniso);
  const fabricBump = createFabricBumpTexture(aniso);
  const gamchaAlbedo = createGamchaTexture(aniso);
  const signboardAlbedo = createSignboardTexture(aniso);
  const menuHeaderAlbedo = createMenuHeaderTexture(aniso);
  const chaiWalaFaceAlbedo = createRealisticFaceTexture("chaiwala", aniso);
  const lokeshFaceAlbedo = createRealisticFaceTexture("lokesh", aniso);
  const contactShadow = createRadialContactShadow();

  const all = [
    woodAlbedo,
    woodBump,
    metalRoofAlbedo,
    metalRoofBump,
    steelAlbedo,
    steelBump,
    streetAlbedo,
    streetBump,
    fabricBump,
    gamchaAlbedo,
    signboardAlbedo,
    menuHeaderAlbedo,
    chaiWalaFaceAlbedo,
    lokeshFaceAlbedo,
    contactShadow,
  ];

  return {
    woodAlbedo,
    woodBump,
    metalRoofAlbedo,
    metalRoofBump,
    steelAlbedo,
    steelBump,
    streetAlbedo,
    streetBump,
    fabricBump,
    gamchaAlbedo,
    signboardAlbedo,
    menuHeaderAlbedo,
    chaiWalaFaceAlbedo,
    lokeshFaceAlbedo,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
