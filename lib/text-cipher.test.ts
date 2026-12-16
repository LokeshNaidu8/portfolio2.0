import test from "node:test";
import assert from "node:assert/strict";
import { buildCipherFrame } from "./text-cipher";

test("buildCipherFrame preserves string length, spaces, and punctuation at every frame", () => {
  const input = "Projects & Architecture";
  const mid = buildCipherFrame(input, 0.4, 3);
  assert.equal(mid.length, input.length);
  assert.equal(mid[8], " ");
  assert.equal(mid[9], "&");
  assert.equal(mid[10], " ");
});

test("buildCipherFrame settles cleanly back to exact original text at progress 1", () => {
  const input = "Explore Work";
  assert.equal(buildCipherFrame(input, 1, 12), input);
  assert.notEqual(buildCipherFrame(input, 0, 5), input);
});

test("buildCipherFrame keeps narrow characters in narrow glyph buckets without wide symbols", () => {
  const narrowWord = "iljftr";
  for (let seed = 1; seed <= 12; seed++) {
    const scrambled = buildCipherFrame(narrowWord, 0, seed);
    assert.match(scrambled, /^[iljftr1]+$/);
    assert.doesNotMatch(scrambled, /[mwMW+_/\-08]/);
  }
});
