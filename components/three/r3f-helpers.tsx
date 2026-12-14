import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Generates an in-memory PMREM studio environment via Three.js RoomEnvironment.
 * Returns a disposer to clean up GPU textures on unmount.
 */
export function attachStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  intensity = 0.78,
): () => void {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  if ("environmentIntensity" in scene) {
    (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = intensity;
  }

  return () => {
    if (scene.environment === envTarget.texture) {
      scene.environment = null;
    }
    envTarget.dispose();
    room.dispose();
    pmrem.dispose();
  };
}

/**
 * Radial contact shadow texture for grounding 3D props cleanly on both GPU and software WebGL.
 */
export function createContactShadowTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 122);
  grad.addColorStop(0, "rgba(15, 23, 42, 0.34)");
  grad.addColorStop(0.6, "rgba(15, 23, 42, 0.14)");
  grad.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Recursively disposes geometries, materials, and maps inside a Three.js scene.
 */
export function disposeSceneResources(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => disposeMaterial(m));
    } else if (mat) {
      disposeMaterial(mat);
    }
  });
}

function disposeMaterial(mat: THREE.Material) {
  const record = mat as unknown as Record<string, unknown>;
  for (const key of ["map", "emissiveMap", "roughnessMap", "normalMap", "alphaMap"]) {
    const tex = record[key];
    if (tex && typeof (tex as THREE.Texture).dispose === "function") {
      (tex as THREE.Texture).dispose();
    }
  }
  mat.dispose();
}
