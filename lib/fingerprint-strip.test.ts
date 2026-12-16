import test from "node:test";
import assert from "node:assert/strict";
import { stripVersionLiteralsFromChunk } from "./fingerprint-strip";

test("stripVersionLiteralsFromChunk removes quoted Next.js and Lenis version literals safely", () => {
  const sample = `
    var a = "16.5.2";
    var b = '16.5.2';
    const v = \`1.3.30\`;
    function init(){return "1.3.30" + "hello"}
  `;

  const result = stripVersionLiteralsFromChunk(sample, [
    { version: "16.5.2", replacement: "" },
    { version: "1.3.30", replacement: "0.0.0" },
  ]);

  assert.equal(result.replacements, 4);
  assert.equal(result.code.includes("16.5.2"), false);
  assert.equal(result.code.includes("1.3.30"), false);
  assert.ok(result.code.includes('var a = "";'));
  assert.ok(result.code.includes("var b = '';"));
  assert.ok(result.code.includes("const v = `0.0.0`;"));
  assert.ok(result.code.includes('"hello"'));
});

test("stripVersionLiteralsFromChunk ignores empty versions and partial substrings", () => {
  const sample = `const num = 16.5; const label = "v16.5.20";`;
  const result = stripVersionLiteralsFromChunk(sample, [
    { version: "", replacement: "" },
    { version: "16.5.2", replacement: "" },
  ]);
  assert.equal(result.replacements, 0);
  assert.equal(result.code, sample);
});
