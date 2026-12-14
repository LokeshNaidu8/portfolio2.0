import type { OverlayWaveOrigin } from "@/lib/geo-wave";

type WaveHandler = (origin: OverlayWaveOrigin) => void;

let activeHandler: WaveHandler | null = null;

/**
 * Private module-scoped bus connecting the Theme/Overlay Provider & Navbar trigger
 * directly to the persistent `<canvas id="geo-bg-canvas">` loop with zero React
 * re-renders and zero `window` global leaks.
 */
export function registerOverlayWaveHandler(handler: WaveHandler | null): void {
  activeHandler = handler;
}

export function dispatchOverlayWave(origin: OverlayWaveOrigin): void {
  activeHandler?.(origin);
}
