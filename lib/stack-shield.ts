/**
 * Pure stack-fingerprint scrubbing utilities to minimize passive tech-stack detection
 * by browser extensions (Wappalyzer, WhatRuns, BuiltWith, etc.) without breaking
 * React hydration, App Router navigation, GSAP tweens, or Three.js WebGL scenes.
 */

/**
 * Third-party library telemetry globals that are safe to trap BEFORE hydration
 * (e.g., Three.js writing `window.__THREE__ = REVISION`, GSAP writing `gsapVersions`).
 */
export const PRE_HYDRATION_SCRUB_KEYS = [
  "__THREE__",
  "THREE",
  "gsapVersions",
  "GreenSockGlobals",
  "TweenMax",
  "TweenLite",
  "TimelineMax",
  "TimelineLite",
  "Lenis",
  "__lenis",
  "barba",
  "React",
  "ReactDOM",
] as const;

/**
 * Framework telemetry globals scrubbed cleanly AFTER React hydration completes inside `useEffect`.
 *
 * Intentionally excludes runtime-critical keys (`__next_f`, `__next_r`, `_gsap`, and the `next`
 * object reference itself, which Next.js 16.5 mutates with `__internal_src_page` during mounts
 * and route transitions; `next.version` and `next` enumerability are masked separately below).
 */
export const POST_HYDRATION_SCRUB_KEYS = [
  "NEXT_DEPLOYMENT_ID",
  "__NEXT_DATA__",
  "__BUILD_MANIFEST",
  "__SSG_MANIFEST",
] as const;

export const SCRUBBED_WINDOW_GLOBALS = [
  ...PRE_HYDRATION_SCRUB_KEYS,
  ...POST_HYDRATION_SCRUB_KEYS,
] as const;

export const SCRUBBED_META_SELECTORS = [
  'meta[name="next-size-adjust"]',
  'meta[name="generator"]',
] as const;

/**
 * Deletes and neuters known tech-stack telemetry globals on a host object (e.g., `window`).
 * Defining a non-enumerable no-op property ensures lazily loaded bundles (such as Three.js
 * setting `window.__THREE__ = REVISION`) silently no-op instead of re-exposing the key.
 * Also masks `window.next.version` and hides `window.next` from enumeration without breaking
 * Next.js 16.5's internal runtime writes (`window.next.__internal_src_page`, `turbopack`).
 */
export function scrubGlobalFingerprints(
  target: Record<string, unknown>,
  keys: readonly string[] = SCRUBBED_WINDOW_GLOBALS,
): string[] {
  const scrubbed: string[] = [];

  for (const key of keys) {
    try {
      const desc = Object.getOwnPropertyDescriptor(target, key);
      if (desc && !desc.configurable) continue;

      if (key in target) {
        delete target[key];
      }

      Object.defineProperty(target, key, {
        configurable: true,
        enumerable: false,
        get: () => undefined,
        set: () => {
          // Silently ignore telemetry writes from third-party libraries
        },
      });
      scrubbed.push(key);
    } catch {
      // Ignore sealed/frozen environment keys gracefully
    }
  }

  // Mask Next.js version fingerprint (`window.next.version`) and hide `window.next` from
  // `Object.keys(window)` while preserving the object itself for internal App Router hooks.
  try {
    const nextObj = target.next;
    if (nextObj && typeof nextObj === "object") {
      const versionDesc = Object.getOwnPropertyDescriptor(nextObj, "version");
      if (!versionDesc || versionDesc.configurable) {
        delete (nextObj as Record<string, unknown>).version;
        Object.defineProperty(nextObj, "version", {
          configurable: true,
          enumerable: false,
          get: () => undefined,
          set: () => {},
        });
        scrubbed.push("next.version");
      }

      const nextDesc = Object.getOwnPropertyDescriptor(target, "next");
      if (!nextDesc || nextDesc.configurable) {
        Object.defineProperty(target, "next", {
          configurable: true,
          enumerable: false,
          writable: true,
          value: nextObj,
        });
      }
    }
  } catch {
    // Ignore non-configurable environment descriptors
  }

  return scrubbed;
}

/**
 * Neutralizes passive framework meta tags and Next.js stylesheet precedence hints in-place.
 * Never calls `el.remove()` on React-managed `<head>` nodes so React 19's `disappearLayoutEffects`
 * unmount cleanup never encounters a detached node with `parentNode === null`.
 */
export function scrubDocumentFingerprints(doc: Pick<Document, "querySelectorAll">): number {
  let scrubbed = 0;

  for (const selector of SCRUBBED_META_SELECTORS) {
    doc.querySelectorAll(selector).forEach((el) => {
      el.removeAttribute("name");
      el.removeAttribute("content");
      scrubbed += 1;
    });
  }

  // Strip Next.js internal `data-precedence="next_static/..."` attribute from link tags
  doc.querySelectorAll('link[data-precedence*="next"]').forEach((link) => {
    link.removeAttribute("data-precedence");
    scrubbed += 1;
  });

  return scrubbed;
}

/**
 * Builds a minimal inline bootstrap script that runs immediately in HTML before lazy chunks load,
 * neutralizing third-party telemetry keys (`__THREE__`, `gsapVersions`, etc.) without interfering
 * with Next.js client runtime initialization.
 */
export function buildBootstrapShieldScript(): string {
  const serializedKeys = JSON.stringify(PRE_HYDRATION_SCRUB_KEYS);
  return `(function(){try{var k=${serializedKeys};for(var i=0;i<k.length;i++){try{var d=Object.getOwnPropertyDescriptor(window,k[i]);if(d&&!d.configurable)continue;delete window[k[i]];Object.defineProperty(window,k[i],{configurable:true,enumerable:false,get:function(){return undefined;},set:function(){}});}catch(e){}}}catch(e){}})();`;
}
