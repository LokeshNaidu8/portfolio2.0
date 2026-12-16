import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBootstrapShieldScript,
  POST_HYDRATION_SCRUB_KEYS,
  PRE_HYDRATION_SCRUB_KEYS,
  SCRUBBED_WINDOW_GLOBALS,
  scrubDocumentFingerprints,
  scrubDomLibrarySignatures,
  scrubGlobalFingerprints,
  stripLenisHtmlSignatures,
  stripLucideClassesFromElement,
} from "./stack-shield";

test("scrubGlobalFingerprints removes library globals and masks window.next.version safely", () => {
  const fakeWindow: Record<string, unknown> = {
    __THREE__: "170",
    gsap: {},
    ScrollTrigger: {},
    Lenis: function () {},
    gsapVersions: ["3.15.0"],
    next: { version: "16.5.2", turbopack: false },
    __lenis: { stop: () => {} },
    customUserValue: "keep-me",
  };

  const scrubbed = scrubGlobalFingerprints(fakeWindow);
  assert.ok(scrubbed.includes("__THREE__"));
  assert.ok(scrubbed.includes("gsap"));
  assert.ok(scrubbed.includes("ScrollTrigger"));
  assert.ok(scrubbed.includes("Lenis"));
  assert.ok(scrubbed.includes("gsapVersions"));
  assert.ok(scrubbed.includes("next.version"));

  assert.equal(fakeWindow.__THREE__, undefined);
  assert.equal(fakeWindow.gsap, undefined);
  assert.equal(fakeWindow.ScrollTrigger, undefined);
  assert.equal(fakeWindow.Lenis, undefined);
  assert.equal(fakeWindow.gsapVersions, undefined);
  assert.equal((fakeWindow.next as Record<string, unknown>).version, undefined);
  assert.equal(fakeWindow.customUserValue, "keep-me");

  // Next.js 16.5 internal router properties remain writable on window.next without throwing
  (fakeWindow.next as Record<string, unknown>).__internal_src_page = "/work";
  assert.equal((fakeWindow.next as Record<string, unknown>).__internal_src_page, "/work");

  // Re-writing a scrubbed telemetry key (like Three.js setting window.__THREE__ = '170') is a no-op
  fakeWindow.__THREE__ = "170";
  assert.equal(fakeWindow.__THREE__, undefined);

  // Scrubbed keys and `next` are non-enumerable so Object.keys(window) never lists them
  assert.ok(!Object.keys(fakeWindow).includes("__THREE__"));
  assert.ok(!Object.keys(fakeWindow).includes("next"));
});

test("SCRUBBED_WINDOW_GLOBALS excludes runtime-critical Next.js and GSAP internal keys", () => {
  const pre = new Set<string>(PRE_HYDRATION_SCRUB_KEYS);
  const post = new Set<string>(POST_HYDRATION_SCRUB_KEYS);
  const all = new Set<string>(SCRUBBED_WINDOW_GLOBALS);

  assert.equal(pre.has("next"), false);
  assert.equal(pre.has("React"), false);
  assert.equal(pre.has("ReactDOM"), false);
  assert.equal(post.has("next"), false);
  assert.equal(post.has("__NEXT_DATA__"), true);
  assert.equal(all.has("__next_f"), false);
  assert.equal(all.has("__next_r"), false);
  assert.equal(all.has("_gsap"), false);
});

test("scrubGlobalFingerprints skips non-configurable properties and non-configurable window.next without throwing", () => {
  const lockedWindow: Record<string, unknown> = {
    React: { version: "19" },
  };
  Object.defineProperty(lockedWindow, "gsap", {
    configurable: false,
    enumerable: true,
    value: "locked-gsap",
  });
  const lockedNext: Record<string, unknown> = {};
  Object.defineProperty(lockedNext, "version", {
    configurable: false,
    enumerable: true,
    value: "16.5.1",
  });
  Object.defineProperty(lockedWindow, "next", {
    configurable: false,
    enumerable: true,
    value: lockedNext,
  });

  const scrubbed = scrubGlobalFingerprints(lockedWindow);
  assert.equal(scrubbed.includes("gsap"), false);
  assert.equal(scrubbed.includes("next.version"), false);
  assert.equal(lockedWindow.gsap, "locked-gsap");
  assert.equal((lockedWindow.next as Record<string, unknown>).version, "16.5.1");
  assert.deepEqual(lockedWindow.React, { version: "19" });
});

test("buildBootstrapShieldScript traps third-party globals without touching window.next pre-boot", () => {
  const script = buildBootstrapShieldScript();
  assert.ok(script.startsWith("(function(){"));
  assert.ok(script.includes("__THREE__"));
  assert.ok(script.includes("Lenis"));
  assert.equal(script.includes('"next"'), false);
});

test("scrubDocumentFingerprints neutralizes framework meta tags while keeping Open Graph intact", () => {
  let removeCalled = false;
  const removedAttrs: string[] = [];

  const makeMockEl = () => ({
    remove: () => {
      removeCalled = true;
    },
    removeAttribute: (attr: string) => {
      removedAttrs.push(attr);
    },
  });

  const fakeDoc = {
    querySelectorAll: (selector: string) => {
      if (selector === 'meta[name="next-size-adjust"]') return [makeMockEl()];
      if (selector === 'link[data-precedence*="next"]') return [makeMockEl()];
      return [];
    },
  } as unknown as Pick<Document, "querySelectorAll">;

  const count = scrubDocumentFingerprints(fakeDoc);
  assert.equal(count, 2);
  assert.equal(removeCalled, false);
  assert.deepEqual(removedAttrs, ["name", "content", "data-precedence"]);
});

test("stripLucideClassesFromElement removes lucide and lucide-* classes while keeping layout/color classes", () => {
  const tokens = new Set(["lucide", "lucide-coffee", "h-4", "w-4", "text-accent-text"]);
  const svg = {
    classList: {
      [Symbol.iterator]: () => tokens.values(),
      remove: (...items: string[]) => items.forEach((i) => tokens.delete(i)),
    },
  };

  const changed = stripLucideClassesFromElement(svg);
  assert.equal(changed, true);
  assert.deepEqual([...tokens], ["h-4", "w-4", "text-accent-text"]);
});

test("stripLenisHtmlSignatures removes lenis classes and data-lenis-* attributes from html", () => {
  const classes = new Set(["dark", "smooth-scroll-active", "lenis", "lenis-smooth", "lenis-scrolling"]);
  const removedAttrs: string[] = [];

  const fakeHtml = {
    classList: {
      [Symbol.iterator]: () => classes.values(),
      remove: (...items: string[]) => items.forEach((i) => classes.delete(i)),
    },
    attributes: [{ name: "lang" }, { name: "data-lenis-prevent" }],
    removeAttribute: (name: string) => removedAttrs.push(name),
  };

  const count = stripLenisHtmlSignatures(fakeHtml);
  assert.equal(count, 4);
  assert.deepEqual([...classes], ["dark", "smooth-scroll-active"]);
  assert.deepEqual(removedAttrs, ["data-lenis-prevent"]);
});

test("scrubDomLibrarySignatures removes data-projection-id and lucide classes cleanly", () => {
  const removedProj: string[] = [];
  const tokens = new Set(["lucide", "lucide-sparkles", "h-5", "w-5"]);

  const fakeDoc = {
    documentElement: null,
    querySelectorAll: (selector: string) => {
      if (selector === 'svg[class*="lucide"]') {
        return [
          {
            classList: {
              [Symbol.iterator]: () => tokens.values(),
              remove: (...items: string[]) => items.forEach((i) => tokens.delete(i)),
            },
          },
        ];
      }
      if (selector === "[data-projection-id]") {
        return [{ removeAttribute: (a: string) => removedProj.push(a) }];
      }
      return [];
    },
  };

  const count = scrubDomLibrarySignatures(fakeDoc as unknown as Parameters<typeof scrubDomLibrarySignatures>[0]);
  assert.equal(count, 2);
  assert.deepEqual([...tokens], ["h-5", "w-5"]);
  assert.deepEqual(removedProj, ["data-projection-id"]);
});
