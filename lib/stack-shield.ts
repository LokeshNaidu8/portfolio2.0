/**
 * Pure stack-fingerprint scrubbing utilities to minimize passive tech-stack detection
 * by browser extensions (Wappalyzer, WhatRuns, BuiltWith, etc.) without breaking
 * React hydration, App Router navigation, GSAP tweens, or Three.js WebGL scenes.
 */

/**
 * Third-party library telemetry globals that are safe to trap BEFORE hydration
 * (e.g., Three.js writing `window.__THREE__ = REVISION`, GSAP writing `gsapVersions`,
 * or global `Lenis`, `gsap`, `ScrollTrigger`).
 */
export const PRE_HYDRATION_SCRUB_KEYS = [
  "__THREE__",
  "THREE",
  "gsap",
  "ScrollTrigger",
  "gsapVersions",
  "GreenSockGlobals",
  "TweenMax",
  "TweenLite",
  "TimelineMax",
  "TimelineLite",
  "Lenis",
  "__lenis",
  "lenis",
  "barba",
] as const;

/**
 * Framework telemetry globals scrubbed cleanly AFTER React hydration completes inside `useEffect`.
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

const LENIS_HTML_CLASSES = [
  "lenis",
  "lenis-smooth",
  "lenis-stopped",
  "lenis-scrolling",
  "lenis-locked",
  "lenis-autoToggle",
] as const;

/**
 * Deletes and neuters known tech-stack telemetry globals on a host object (e.g., `window`).
 * Strictly verifies `Object.getOwnPropertyDescriptor(obj, prop)?.configurable === true`
 * (or object extensibility when absent) before mutating any property, and never touches
 * `self.__next_f`, `self.__next_r`, `_gsap`, React, or ReactDOM.
 */
export function scrubGlobalFingerprints(
  target: Record<string, unknown>,
  keys: readonly string[] = SCRUBBED_WINDOW_GLOBALS,
): string[] {
  const scrubbed: string[] = [];

  for (const key of keys) {
    try {
      const desc = Object.getOwnPropertyDescriptor(target, key);
      if (desc ? desc.configurable !== true : !Object.isExtensible(target)) {
        continue;
      }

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

  // Conceal `window.next.version` and hide `window.next` from enumeration only when configurable
  try {
    const nextDesc = Object.getOwnPropertyDescriptor(target, "next");
    const nextObj = target.next;
    if (nextObj && typeof nextObj === "object") {
      const versionDesc = Object.getOwnPropertyDescriptor(nextObj, "version");
      if (versionDesc ? versionDesc.configurable === true : Object.isExtensible(nextObj)) {
        delete (nextObj as Record<string, unknown>).version;
        Object.defineProperty(nextObj, "version", {
          configurable: true,
          enumerable: false,
          get: () => undefined,
          set: () => {},
        });
        scrubbed.push("next.version");
      }

      if (nextDesc?.configurable === true && "value" in nextDesc) {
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
 * Strictly preserves `<meta property="og:*">` tags so social link cards continue working.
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

  doc.querySelectorAll('link[data-precedence*="next"]').forEach((link) => {
    link.removeAttribute("data-precedence");
    scrubbed += 1;
  });

  return scrubbed;
}

/**
 * Strips `lucide` and `lucide-*` class tokens from a rendered `<svg>` while keeping
 * all layout, sizing, color, and animation utility classes intact.
 */
export function stripLucideClassesFromElement(svg: {
  classList?: {
    [Symbol.iterator](): IterableIterator<string>;
    remove(...tokens: string[]): void;
  };
  getAttribute?(name: string): string | null;
  setAttribute?(name: string, value: string): void;
}): boolean {
  let modified = false;

  if (svg.classList) {
    const toRemove = Array.from(svg.classList).filter(
      (cls) => cls === "lucide" || cls.startsWith("lucide-"),
    );
    if (toRemove.length > 0) {
      svg.classList.remove(...toRemove);
      modified = true;
    }
    return modified;
  }

  if (svg.getAttribute && svg.setAttribute) {
    const raw = svg.getAttribute("class");
    if (!raw) return false;
    const kept = raw
      .split(/\s+/)
      .filter((cls) => cls && cls !== "lucide" && !cls.startsWith("lucide-"));
    if (kept.join(" ") !== raw.trim()) {
      svg.setAttribute("class", kept.join(" "));
      return true;
    }
  }

  return false;
}

/**
 * Strips Lucide class tokens from all matching `<svg>` nodes under a root node.
 */
export function stripLucideSignatures(root: Pick<Document, "querySelectorAll">): number {
  let count = 0;
  root.querySelectorAll('svg[class*="lucide"]').forEach((el) => {
    if (stripLucideClassesFromElement(el)) {
      count += 1;
    }
  });
  return count;
}

/**
 * Strips `lenis*` classes and `data-lenis-*` attributes from `<html>` without disrupting scrolling.
 */
export function stripLenisHtmlSignatures(
  htmlEl: {
    classList?: {
      contains?(token: string): boolean;
      remove(...tokens: string[]): void;
      [Symbol.iterator](): IterableIterator<string>;
    };
    attributes?: ArrayLike<{ name: string }>;
    removeAttribute(name: string): void;
  } | null | undefined,
): number {
  if (!htmlEl) return 0;
  let removed = 0;

  if (htmlEl.classList) {
    const toRemove = Array.from(htmlEl.classList).filter(
      (cls) =>
        (LENIS_HTML_CLASSES as readonly string[]).includes(cls) ||
        cls === "lenis" ||
        cls.startsWith("lenis-"),
    );
    if (toRemove.length > 0) {
      htmlEl.classList.remove(...toRemove);
      removed += toRemove.length;
    }
  }

  if (htmlEl.attributes) {
    const attrNames: string[] = [];
    for (let i = 0; i < htmlEl.attributes.length; i += 1) {
      const name = htmlEl.attributes[i]?.name;
      if (name && name.startsWith("data-lenis-")) {
        attrNames.push(name);
      }
    }
    for (const name of attrNames) {
      htmlEl.removeAttribute(name);
      removed += 1;
    }
  }

  return removed;
}

/**
 * Strips redundant library DOM markers (`lucide*`, `lenis*`, `data-projection-id`)
 * cleanly in-place without detaching DOM nodes or modifying Open Graph tags.
 */
export function scrubDomLibrarySignatures(
  doc: Pick<Document, "querySelectorAll"> & {
    documentElement?: Parameters<typeof stripLenisHtmlSignatures>[0];
  },
): number {
  let total = stripLucideSignatures(doc);
  total += stripLenisHtmlSignatures(doc.documentElement);

  doc.querySelectorAll("[data-projection-id]").forEach((el) => {
    el.removeAttribute("data-projection-id");
    total += 1;
  });

  return total;
}

/**
 * Builds a minimal inline bootstrap script that runs immediately in HTML before lazy chunks load,
 * neutralizing third-party telemetry keys without interfering with Next.js client runtime initialization.
 */
export function buildBootstrapShieldScript(): string {
  const serializedKeys = JSON.stringify(PRE_HYDRATION_SCRUB_KEYS);
  return `(function(){try{var h=(location&&location.hostname||'').toLowerCase();if(h==='localhost'||h==='127.0.0.1'||h==='::1'||/(\\.aistudio\\.google\\.com|\\.googleusercontent\\.com|\\.usercontent\\.goog|\\.webcontainer\\.io)$/.test(h)||/^ais-(dev|pre)-.*\\.run\\.app$/.test(h))return;var k=${serializedKeys};for(var i=0;i<k.length;i++){try{var d=Object.getOwnPropertyDescriptor(window,k[i]);if(d&&!d.configurable)continue;delete window[k[i]];Object.defineProperty(window,k[i],{configurable:true,enumerable:false,get:function(){return undefined;},set:function(){}});}catch(e){}}}catch(e){}})();`;
}
