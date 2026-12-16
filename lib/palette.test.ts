import test from "node:test";
import assert from "node:assert/strict";
import {
  buildVars,
  DEFAULT_STUDIO_THEME_ID,
  PRESETS,
  RECOMMENDED_PRESET_IDS,
  STUDIO_THEMES,
  swatchGradient,
} from "./palette";

test("PRESETS provides 12 distinct curated themes with unique ids and hues", () => {
  assert.equal(PRESETS.length, 12);
  const ids = new Set(PRESETS.map((p) => p.id));
  const hues = new Set(PRESETS.map((p) => p.hue));
  assert.equal(ids.size, PRESETS.length);
  assert.equal(hues.size, PRESETS.length);
});

test("RECOMMENDED_PRESET_IDS flags the 4 curated Best Pick themes", () => {
  assert.deepEqual(RECOMMENDED_PRESET_IDS, [
    "masala-pop",
    "cobalt-spark",
    "electric-mango",
    "mumbai-sunset",
  ]);
});

test("STUDIO_THEMES provides the 4 signature themes with Dark Obsidian as default", () => {
  assert.equal(DEFAULT_STUDIO_THEME_ID, "dark-obsidian");
  assert.deepEqual(
    STUDIO_THEMES.map((t) => t.id),
    ["dark-obsidian", "midnight-warm", "cyber-slate", "minimal-light"],
  );
  for (const theme of STUDIO_THEMES) {
    const vars = buildVars(theme.seed, theme.mode, theme.id);
    assert.equal(vars["--ui-bg"], theme.vars["--ui-bg"]);
    assert.ok(vars["--ui-accent"]);
    assert.ok(vars["--ui-accent-2"]);
    assert.ok(vars["--ui-accent-3"]);
  }
});

test("every preset builds valid light and dark CSS variables and gradient swatches", () => {
  for (const preset of PRESETS) {
    const light = buildVars(preset, "light");
    const dark = buildVars(preset, "dark");
    assert.ok(light["--ui-accent"]);
    assert.ok(light["--ui-accent-2"]);
    assert.ok(light["--ui-accent-3"]);
    assert.ok(dark["--ui-bg"]);
    assert.ok(dark["--ui-accent-text"]);
    assert.match(swatchGradient(preset), /^linear-gradient\(/);
  }
});
