import test from "node:test";
import assert from "node:assert/strict";
import {
  ABOUT_PROMPT_DURATION_S,
  ABOUT_PROMPT_LABEL,
  DOWNLOADING_MODEL_LABEL,
  GEMMA_MODEL_READY_LABEL,
  HOME_PROMPT_DURATION_S,
  HOME_PROMPT_LABEL,
  HOME_PROMPT_SWAP_S,
  READY_TICK_ABOUT_MS,
  READY_TICK_OTHER_MS,
  getBrandPillAriaLabel,
  getBrandPillDownloadLabel,
  isAboutRoute,
  resolveBrandPillClick,
  resolveBrandPillLabelMode,
  shouldEnableHomePrompt,
} from "./brand-pill-home-prompt";

test("prompt timing constants and labels match spec and are emoji-free", () => {
  assert.equal(HOME_PROMPT_LABEL, "Go to Home");
  assert.equal(ABOUT_PROMPT_LABEL, "Go to About Me");
  assert.equal(DOWNLOADING_MODEL_LABEL, "Gemma Model");
  assert.equal(GEMMA_MODEL_READY_LABEL, "Gemma Model Ready");
  assert.ok(HOME_PROMPT_DURATION_S >= 2.8 && HOME_PROMPT_DURATION_S <= 3.0);
  assert.ok(ABOUT_PROMPT_DURATION_S >= 3.5 && ABOUT_PROMPT_DURATION_S <= 4.0);
  assert.equal(READY_TICK_ABOUT_MS, 2000);
  assert.equal(READY_TICK_OTHER_MS, 1500);
  assert.ok(HOME_PROMPT_SWAP_S >= 0.2 && HOME_PROMPT_SWAP_S <= 0.35);

  for (const label of [
    HOME_PROMPT_LABEL,
    ABOUT_PROMPT_LABEL,
    DOWNLOADING_MODEL_LABEL,
    GEMMA_MODEL_READY_LABEL,
  ]) {
    assert.doesNotMatch(label, /\p{Extended_Pictographic}/u);
  }
});

test("isAboutRoute matches /about with or without trailing slash or query", () => {
  assert.equal(isAboutRoute("/about"), true);
  assert.equal(isAboutRoute("/about/"), true);
  assert.equal(isAboutRoute("/about?tab=chat"), true);
  assert.equal(isAboutRoute("/"), false);
  assert.equal(isAboutRoute("/work"), false);
});

test("getBrandPillDownloadLabel shows Gemma Model on /about and Gemma {progress}% elsewhere", () => {
  assert.equal(getBrandPillDownloadLabel("/about", 48), "Gemma Model");
  assert.equal(getBrandPillDownloadLabel("/about/", 99), "Gemma Model");
  assert.equal(getBrandPillDownloadLabel("/", 48), "Gemma 48%");
  assert.equal(getBrandPillDownloadLabel("/work", 0), "Gemma 0%");
  assert.equal(getBrandPillDownloadLabel("/connect", 104), "Gemma 100%");
  assert.equal(getBrandPillDownloadLabel("/chai", -5), "Gemma 0%");
});

test("resolveBrandPillLabelMode enforces priority order across all 5 states", () => {
  assert.equal(resolveBrandPillLabelMode({ isHomeArmed: false, isDownloading: false }), "brand");
  assert.equal(
    resolveBrandPillLabelMode({ isHomeArmed: false, isDownloading: true }),
    "downloading",
  );
  assert.equal(
    resolveBrandPillLabelMode({
      isHomeArmed: false,
      isReadyTickVisible: true,
      isDownloading: true,
    }),
    "ready-tick",
  );
  assert.equal(
    resolveBrandPillLabelMode({
      isHomeArmed: false,
      isAboutArmed: true,
      isReadyTickVisible: true,
      isDownloading: true,
    }),
    "about-prompt",
  );
  assert.equal(
    resolveBrandPillLabelMode({
      isHomeArmed: true,
      isAboutArmed: true,
      isReadyTickVisible: true,
      isDownloading: true,
    }),
    "home-prompt",
  );
});

test("shouldEnableHomePrompt returns false on Home and true on all non-Home routes", () => {
  assert.equal(shouldEnableHomePrompt("/"), false);
  assert.equal(shouldEnableHomePrompt("/?foo=bar"), false);
  assert.equal(shouldEnableHomePrompt("/work"), true);
  assert.equal(shouldEnableHomePrompt("/work/"), true);
  assert.equal(shouldEnableHomePrompt("/about"), true);
  assert.equal(shouldEnableHomePrompt("/connect"), true);
  assert.equal(shouldEnableHomePrompt("/chai"), true);
});

test("resolveBrandPillClick enforces transitioning ignore, about prompt navigation, and Home two-click flow", () => {
  assert.equal(
    resolveBrandPillClick({
      pathname: "/work",
      isArmed: false,
      isAboutArmed: true,
      isTransitioning: true,
    }),
    "ignore",
  );
  assert.equal(
    resolveBrandPillClick({ pathname: "/work", isArmed: true, isTransitioning: true }),
    "ignore",
  );
  assert.equal(
    resolveBrandPillClick({
      pathname: "/work",
      isArmed: false,
      isAboutArmed: true,
      isTransitioning: false,
    }),
    "navigate-about",
  );
  assert.equal(
    resolveBrandPillClick({ pathname: "/", isArmed: false, isTransitioning: false }),
    "wave-only",
  );
  assert.equal(
    resolveBrandPillClick({ pathname: "/work", isArmed: false, isTransitioning: false }),
    "wave-and-arm",
  );
  assert.equal(
    resolveBrandPillClick({ pathname: "/work", isArmed: true, isTransitioning: false }),
    "navigate-home",
  );
});

test("getBrandPillAriaLabel reflects all pill states cleanly", () => {
  assert.match(getBrandPillAriaLabel("/", false, "Lokesh Naidu"), /wave/i);
  assert.doesNotMatch(getBrandPillAriaLabel("/", false, "Lokesh Naidu"), /go to home/i);
  assert.match(getBrandPillAriaLabel("/about", false, "Lokesh Naidu"), /go to home/i);
  assert.equal(getBrandPillAriaLabel("/about", true, "Lokesh Naidu"), "Go to Home");
  assert.equal(getBrandPillAriaLabel("/about", true, "Lokesh Naidu", true, 42), "Go to Home");
  assert.match(
    getBrandPillAriaLabel("/about", false, "Lokesh Naidu", true, 42),
    /Gemma Model \(42%\)/,
  );
  assert.match(
    getBrandPillAriaLabel("/", false, "Lokesh Naidu", true, 75),
    /Gemma 75%/,
  );
  assert.equal(
    getBrandPillAriaLabel("/about", false, "Lokesh Naidu", false, 100, true, false),
    "Gemma Model Ready",
  );
  assert.equal(
    getBrandPillAriaLabel("/work", false, "Lokesh Naidu", false, 100, false, true),
    "Go to About Me",
  );
});
