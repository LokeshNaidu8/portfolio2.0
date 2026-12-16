import test from "node:test";
import assert from "node:assert/strict";
import {
  extractNormalizedHostname,
  isClientDevOrPreviewEnvironment,
  isLocalOrAiStudioHost,
  isProductionProtectionActive,
} from "./envGuard";

test("extractNormalizedHostname strips ports, URLs, IPv6 brackets, and forwarded chains", () => {
  assert.equal(extractNormalizedHostname("localhost:3000"), "localhost");
  assert.equal(extractNormalizedHostname("https://aistudio.google.com/app"), "aistudio.google.com");
  assert.equal(extractNormalizedHostname("127.0.0.1:3000, 10.0.0.1"), "127.0.0.1");
  assert.equal(extractNormalizedHostname("[::1]:3000"), "::1");
});

test("isLocalOrAiStudioHost identifies local dev and Google AI Studio preview hosts", () => {
  for (const allowed of [
    "localhost:3000",
    "127.0.0.1:3000",
    "aistudio.google.com",
    "sub.aistudio.google.com",
    "preview.googleusercontent.com",
    "frame.scf.usercontent.goog",
    "dev.webcontainer.io",
    "ais-dev-imuy6eyrwpcy6u774ge7az-616983007176.asia-southeast1.run.app",
    "ais-pre-imuy6eyrwpcy6u774ge7az-616983007176.asia-southeast1.run.app",
  ]) {
    assert.equal(isLocalOrAiStudioHost(allowed), true, `Expected dev/preview host: ${allowed}`);
  }

  for (const prod of ["lokeshnaidu.in", "www.lokeshnaidu.in", "evil-scraper.example.com"]) {
    assert.equal(isLocalOrAiStudioHost(prod), false, `Expected non-dev host: ${prod}`);
  }
});

test("isProductionProtectionActive bypasses protections in development, ALLOW_AISTUDIO_DEV, and AI Studio hosts", () => {
  assert.equal(
    isProductionProtectionActive("lokeshnaidu.in", { nodeEnv: "development" }),
    false,
  );
  assert.equal(
    isProductionProtectionActive("lokeshnaidu.in", {
      nodeEnv: "production",
      allowAiStudioDev: "true",
    }),
    false,
  );
  assert.equal(
    isProductionProtectionActive("localhost:3000", { nodeEnv: "production" }),
    false,
  );
  assert.equal(
    isProductionProtectionActive("lokeshnaidu.in", {
      nodeEnv: "production",
      origin: "https://aistudio.google.com",
    }),
    false,
  );
  assert.equal(
    isProductionProtectionActive("ais-dev-123.asia-southeast1.run.app", {
      nodeEnv: "production",
    }),
    false,
  );
});

test("isProductionProtectionActive enforces protections strictly in production on live domains", () => {
  assert.equal(
    isProductionProtectionActive("lokeshnaidu.in", {
      nodeEnv: "production",
      allowAiStudioDev: undefined,
    }),
    true,
  );
  assert.equal(
    isProductionProtectionActive("www.lokeshnaidu.in", {
      nodeEnv: "production",
      allowAiStudioDev: "false",
    }),
    true,
  );
});

test("isClientDevOrPreviewEnvironment unlocks dev and AI Studio preview hostnames cleanly", () => {
  assert.equal(isClientDevOrPreviewEnvironment("lokeshnaidu.in", "development"), true);
  assert.equal(isClientDevOrPreviewEnvironment("localhost", "production"), true);
  assert.equal(
    isClientDevOrPreviewEnvironment("ais-dev-xyz.asia-southeast1.run.app", "production"),
    true,
  );
  assert.equal(isClientDevOrPreviewEnvironment("lokeshnaidu.in", "production"), false);
});
