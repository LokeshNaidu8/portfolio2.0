/**
 * Pure synchronization state machine for Barba.js-style page transitions in Next.js App Router.
 *
 * Guarantees two strict invariants:
 * 1. `router.push(href)` is only triggered once the curtain has 100% covered the viewport
 *    (so the old page never flashes away before the curtain closes).
 * 2. `reveal()` is NEVER triggered until BOTH the cover animation is complete AND Next.js
 *    has actually committed the new route pathname (preventing the curtain from opening
 *    early while the old page is still rendered).
 */

export type TransitionPhase =
  | "idle"
  | "covering"
  | "waiting-for-route"
  | "revealing"
  | "popstate";

export const PAGE_TRANSITION_START_EVENT = "page-transition:start";
export const PAGE_TRANSITION_END_EVENT = "page-transition:end";

export interface TransitionState {
  phase: TransitionPhase;
  originPath: string | null;
  targetPath: string | null;
}

export const INITIAL_TRANSITION_STATE: TransitionState = {
  phase: "idle",
  originPath: null,
  targetPath: null,
};

export function isPhaseTransitioning(phase: TransitionPhase): boolean {
  return phase !== "idle";
}

export function normalizeRoutePath(href: string): string {
  const withoutHash = href.split("#")[0] ?? "/";
  const withoutQuery = withoutHash.split("?")[0] ?? "/";
  if (withoutQuery.length > 1 && withoutQuery.endsWith("/")) {
    return withoutQuery.slice(0, -1);
  }
  return withoutQuery || "/";
}

export function beginTransition(
  state: TransitionState,
  currentPathname: string,
  targetHref: string,
): TransitionState | null {
  if (state.phase !== "idle") return null;
  const originPath = normalizeRoutePath(currentPathname);
  const targetPath = normalizeRoutePath(targetHref);
  if (originPath === targetPath) return null;

  return {
    phase: "covering",
    originPath,
    targetPath,
  };
}

export function beginPopstateTransition(
  state: TransitionState,
  currentPathname: string,
  nextBrowserPathname: string,
): TransitionState | null {
  if (state.phase !== "idle") return null;
  const originPath = normalizeRoutePath(currentPathname);
  const targetPath = normalizeRoutePath(nextBrowserPathname);
  if (originPath === targetPath) return null;

  return {
    phase: "popstate",
    originPath,
    targetPath,
  };
}

export function completeCover(
  state: TransitionState,
  currentPathname: string,
): { state: TransitionState; action: "push" | "reveal" | "none" } {
  if (state.phase !== "covering") {
    return { state, action: "none" };
  }
  const normalizedCurrent = normalizeRoutePath(currentPathname);
  if (state.originPath !== null && normalizedCurrent !== state.originPath) {
    return {
      state: { ...state, phase: "revealing" },
      action: "reveal",
    };
  }
  return {
    state: { ...state, phase: "waiting-for-route" },
    action: "push",
  };
}

export function handlePathnameCommitted(
  state: TransitionState,
  newPathname: string,
): { state: TransitionState; action: "reveal" | "finish-popstate" | "none" } {
  const normalizedNew = normalizeRoutePath(newPathname);

  if (state.phase === "popstate") {
    if (state.originPath !== null && normalizedNew !== state.originPath) {
      return {
        state,
        action: "finish-popstate",
      };
    }
    return { state, action: "none" };
  }

  if (state.phase !== "waiting-for-route") {
    return { state, action: "none" };
  }
  if (state.originPath !== null && normalizedNew !== state.originPath) {
    return {
      state: { ...state, phase: "revealing" },
      action: "reveal",
    };
  }
  return { state, action: "none" };
}

export function completeReveal(): TransitionState {
  return INITIAL_TRANSITION_STATE;
}
