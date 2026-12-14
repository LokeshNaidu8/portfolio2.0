import test from "node:test";
import assert from "node:assert/strict";
import {
  buildBootstrapShieldScript,
  POST_HYDRATION_SCRUB_KEYS,
  PRE_HYDRATION_SCRUB_KEYS,
  SCRUBBED_WINDOW_GLOBALS,
  scrubDocumentFingerprints,
  scrubGlobalFingerprints,
} from "./stack-shield";

test("scrubGlobalFingerprints removes library globals and masks window.next.version safely", () => {
  const fakeWindow: Record<string, unknown> = {
    __THREE__: "170",
    gsapVersions: ["3.15.0"],
    next: { version: "16.5.1", turbopack: true },
    __lenis: { stop: () => {} },
    customUserValue: "keep-me",
  };

  const scrubbed = scrubGlobalFingerprints(fakeWindow);
  assert.ok(scrubbed.includes("__THREE__"));
  assert.ok(scrubbed.includes("gsapVersions"));
  assert.ok(scrubbed.includes("next.version"));

  assert.equal(fakeWindow.__THREE__, undefined);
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

test("SCRUBBED_WINDOW_GLOBALS excludes runtime-critical Next.js and GSAP keys", () => {
  const pre = new Set<string>(PRE_HYDRATION_SCRUB_KEYS);
  const post = new Set<string>(POST_HYDRATION_SCRUB_KEYS);
  const all = new Set<string>(SCRUBBED_WINDOW_GLOBALS);

  assert.equal(pre.has("next"), false);
  assert.equal(post.has("next"), false);
  assert.equal(post.has("__NEXT_DATA__"), true);
  assert.equal(all.has("__next_f"), false);
  assert.equal(all.has("__next_r"), false);
  assert.equal(all.has("_gsap"), false);
});

test("buildBootstrapShieldScript traps third-party globals without touching window.next pre-boot", () => {
  const script = buildBootstrapShieldScript();
  assert.ok(script.startsWith("(function(){"));
  assert.ok(script.includes("__THREE__"));
  assert.equal(script.includes('"next"'), false);
});

test("scrubDocumentFingerprints neutralizes head tags in-place without detaching React-managed nodes", () => {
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
