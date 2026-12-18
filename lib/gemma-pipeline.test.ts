import test from "node:test";
import assert from "node:assert/strict";
import {
  COMPILE_WATCHDOG_MS,
  FETCH_MAX_PERCENT,
  GEMMA_DESKTOP_MODEL_ID,
  GEMMA_MOBILE_MODEL_ID,
  MIN_DESKTOP_BUFFER_BYTES,
  detectMobileUserAgent,
  formatByteProgressReadout,
  formatBytesMb,
  getGemmaStageLabel,
  getModelBadgeLabel,
  isDesktopHighMemWebGpu,
  isOnnxWeightFile,
  selectGemmaModelPlan,
  updateFetchProgress,
  type FetchFileProgress,
} from "./gemma-pipeline";

test("selectGemmaModelPlan chooses 1B WebGPU q4 on high-mem desktop with 270M fallback chain", () => {
  const plan = selectGemmaModelPlan({
    hasWebGpu: true,
    maxBufferSize: MIN_DESKTOP_BUFFER_BYTES * 2,
    maxStorageBufferBindingSize: MIN_DESKTOP_BUFFER_BYTES,
    deviceMemoryGb: 8,
    isCoarsePointer: false,
    isMobileUserAgent: false,
  });

  assert.equal(plan.length, 3);
  assert.equal(plan[0].modelId, GEMMA_DESKTOP_MODEL_ID);
  assert.equal(plan[0].device, "webgpu");
  assert.equal(plan[0].dtype, "q4");
  assert.equal(plan[0].badgeLabel, "GEMMA 3 1B IT · WEBGPU");
  assert.equal(plan[1].modelId, GEMMA_MOBILE_MODEL_ID);
  assert.equal(plan[1].device, "webgpu");
  assert.equal(plan[1].dtype, "q4");
  assert.equal(plan[2].modelId, GEMMA_MOBILE_MODEL_ID);
  assert.equal(plan[2].device, "wasm");
  assert.equal(plan[2].dtype, "q4");
});

test("selectGemmaModelPlan routes mobile, low-RAM, low-buffer, and WASM-only devices to Gemma 3 270M q4", () => {
  const mobileGpu = selectGemmaModelPlan({
    hasWebGpu: true,
    maxBufferSize: MIN_DESKTOP_BUFFER_BYTES * 2,
    maxStorageBufferBindingSize: MIN_DESKTOP_BUFFER_BYTES,
    deviceMemoryGb: 8,
    isCoarsePointer: true,
    isMobileUserAgent: true,
  });
  assert.equal(mobileGpu[0].modelId, GEMMA_MOBILE_MODEL_ID);
  assert.equal(mobileGpu[0].tier, "270m");
  assert.equal(mobileGpu[0].badgeLabel, "GEMMA 3 270M IT · MOBILE AI");
  assert.ok(mobileGpu.every((entry) => entry.dtype === "q4"));

  assert.equal(
    isDesktopHighMemWebGpu({
      hasWebGpu: true,
      maxBufferSize: MIN_DESKTOP_BUFFER_BYTES - 1,
      maxStorageBufferBindingSize: MIN_DESKTOP_BUFFER_BYTES - 1,
      deviceMemoryGb: 16,
      isCoarsePointer: false,
      isMobileUserAgent: false,
    }),
    false,
  );

  assert.equal(
    isDesktopHighMemWebGpu({
      hasWebGpu: true,
      maxBufferSize: MIN_DESKTOP_BUFFER_BYTES * 2,
      maxStorageBufferBindingSize: MIN_DESKTOP_BUFFER_BYTES,
      deviceMemoryGb: 2,
      isCoarsePointer: false,
      isMobileUserAgent: false,
    }),
    false,
  );

  const wasmOnly = selectGemmaModelPlan({
    hasWebGpu: false,
    maxBufferSize: 0,
    maxStorageBufferBindingSize: 0,
    deviceMemoryGb: null,
    isCoarsePointer: false,
    isMobileUserAgent: false,
  });
  assert.equal(wasmOnly.length, 1);
  assert.equal(wasmOnly[0].modelId, GEMMA_MOBILE_MODEL_ID);
  assert.equal(wasmOnly[0].device, "wasm");
  assert.equal(wasmOnly[0].dtype, "q4");
});

test("updateFetchProgress caps config-only downloads at 8% and maps ONNX weights up to 85%", () => {
  assert.equal(isOnnxWeightFile("config.json"), false);
  assert.equal(isOnnxWeightFile("onnx/model_q4.onnx"), true);
  assert.equal(isOnnxWeightFile("onnx/model_q4.onnx_data"), true);

  const map = new Map<string, FetchFileProgress>();

  const sConfig = updateFetchProgress(
    map,
    { status: "done", file: "config.json", total: 600 },
    0,
  );
  assert.equal(sConfig.percent, 8);
  assert.equal(sConfig.totalBytes, 0);

  const tenMb = 10 * 1024 * 1024;
  const twentyMb = 20 * 1024 * 1024;

  const s1 = updateFetchProgress(
    map,
    { status: "progress", file: "onnx/model_q4.onnx", loaded: tenMb, total: twentyMb },
    sConfig.percent,
  );
  assert.ok(s1.percent >= 42 && s1.percent <= 44);
  assert.equal(s1.loadedBytes, tenMb);
  assert.equal(s1.totalBytes, twentyMb);

  const s2 = updateFetchProgress(
    map,
    { status: "done", file: "onnx/model_q4.onnx", total: twentyMb },
    s1.percent,
  );
  assert.equal(s2.percent, FETCH_MAX_PERCENT);
  assert.equal(s2.loadedBytes, twentyMb);
  assert.equal(formatByteProgressReadout(s2.loadedBytes, s2.totalBytes), "20.0 MB / 20.0 MB");
  assert.equal(formatBytesMb(150 * 1024 * 1024), "150 MB");
});

test("watchdog, stage labels, badge labels, and UA heuristics match spec and are emoji-free", () => {
  assert.equal(COMPILE_WATCHDOG_MS, 20_000);
  assert.equal(detectMobileUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"), true);
  assert.equal(detectMobileUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)"), false);

  for (const label of [
    getGemmaStageLabel("probing"),
    getGemmaStageLabel("fetching"),
    getGemmaStageLabel("tokenizer"),
    getGemmaStageLabel("compiling"),
    getGemmaStageLabel("warmup"),
    getGemmaStageLabel("ready"),
    getGemmaStageLabel("error"),
    getModelBadgeLabel("1b", "webgpu", false),
    getModelBadgeLabel("270m", "wasm", true),
  ]) {
    assert.ok(label.length > 0);
    assert.doesNotMatch(label, /\p{Extended_Pictographic}/u);
  }
});
