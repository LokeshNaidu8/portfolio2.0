/**
 * Software-WebGL detection & frame pacing utilities per Three.js production rules.
 * Detects SwiftShader / llvmpipe / WARP from the renderer string (never userAgent)
 * so headless Chromium & GPU-less devices render identically without main-thread stalls.
 */

let cachedSoftwareGl: boolean | null = null;

export function detectSoftwareGl(): boolean {
  if (typeof window === "undefined") return false;
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function scheduleAfterDraw(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  cb: () => void,
  delayMs = 90,
): () => void {
  let cancelled = false;
  let timerId = 0;

  const gl2 = gl as WebGL2RenderingContext;
  if (typeof gl2.fenceSync === "function") {
    const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl2.flush();
    const poll = () => {
      if (cancelled) {
        if (sync) gl2.deleteSync(sync);
        return;
      }
      const state = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.SIGNALED;
      if (state === gl2.UNSIGNALED) {
        timerId = window.setTimeout(poll, 8);
      } else {
        if (sync) gl2.deleteSync(sync);
        timerId = window.setTimeout(() => {
          if (!cancelled) cb();
        }, delayMs);
      }
    };
    timerId = window.setTimeout(poll, 8);
  } else {
    timerId = window.setTimeout(() => {
      if (!cancelled) cb();
    }, delayMs);
  }

  return () => {
    cancelled = true;
    window.clearTimeout(timerId);
  };
}
