/**
 * Private module-scoped scroll controller replacing any `window.__lenis` global
 * so smooth-scroll library names never leak onto `window` for extension fingerprinting.
 */

export interface ScrollController {
  stop: () => void;
  start: () => void;
  scrollTo: (y: number, opts?: { immediate?: boolean }) => void;
}

let activeController: ScrollController | null = null;

export function registerScrollController(controller: ScrollController | null): void {
  activeController = controller;
}

export function pauseSmoothScroll(): void {
  activeController?.stop();
}

export function resumeSmoothScroll(): void {
  activeController?.start();
}

export function scrollToTopImmediate(): void {
  activeController?.scrollTo(0, { immediate: true });
}
