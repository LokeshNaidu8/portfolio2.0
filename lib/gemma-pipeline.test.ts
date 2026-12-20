import test from "node:test";
import assert from "node:assert/strict";
import {
  COMPILE_START_PERCENT,
  COMPILE_WATCHDOG_MS,
  DOWNLOAD_STALL_TIMEOUT_MS,
  FETCH_MAX_PERCENT,
  GENERATE_WATCHDOG_MS,
  LFM25_GENERATION_CONFIG,
  LFM25_MODEL_ID,
  META_MAX_PERCENT,
  MIN_DESKTOP_BUFFER_BYTES,
  MIN_WEIGHT_FILE_BYTES,
  QWEN25_MODEL_ID,
  SMOLLM2_GENERATION_CONFIG,
  SMOLLM2_MODEL_ID,
  WEIGHT_MIN_PERCENT,
  WORKER_PROGRESS_THROTTLE_MS,
  WORKER_STREAM_THROTTLE_MS,
  canOfferDesktopModelToggle,
  detectMobileUserAgent,
  formatByteProgressReadout,
  formatBytesMb,
  formatLocalAiError,
  getLocalStageLabel,
  getModelBadgeLabel,
  isHighRamDesktopWebGpu,
  isMetadataFile,
  isMobileOrLowEndDevice,
  isOnnxWeightFile,
  selectLocalModelPlan,
  updateFetchProgress,
  type FetchFileProgress,
} from "./gemma-pipeline";

test("selectLocalModelPlan uses LiquidAI/LFM2.5-350M-ONNX primary and SmolLM2-360M-Instruct fallback on desktop", () => {
  const highRamDesktop = {
    hasWebGpu: true,
    maxBufferSize: MIN_DESKTOP_BUFFER_BYTES * 2,
    maxStorageBufferBindingSize: MIN_DESKTOP_BUFFER_BYTES,
    deviceMemoryGb: 8,
    hardwareConcurrency: 8,
    isCoarsePointer: false,
    isMobileUserAgent: false,
  };

  assert.equal(LFM25_MODEL_ID, "LiquidAI/LFM2.5-350M-ONNX");
  assert.equal(SMOLLM2_MODEL_ID, "HuggingFaceTB/SmolLM2-360M-Instruct");
  assert.equal(isMobileOrLowEndDevice(highRamDesktop), false);
  assert.equal(isHighRamDesktopWebGpu(highRamDesktop), true);
  assert.equal(canOfferDesktopModelToggle(highRamDesktop), true);

  const plan = selectLocalModelPlan(highRamDesktop, "lfm2.5");
  assert.equal(plan.length, 3);
  assert.equal(plan[0].modelId, LFM25_MODEL_ID);
  assert.equal(plan[0].device, "webgpu");
  assert.equal(plan[0].dtype, "q4");
  assert.equal(plan[0].useExternalData, true);
  assert.equal(plan[0].badgeLabel, "LOCAL AI · LFM2.5 350M · WEBGPU");
  assert.equal(plan[1].modelId, LFM25_MODEL_ID);
  assert.equal(plan[1].device, "wasm");
  assert.equal(plan[1].numThreads, 2);
  assert.equal(plan[2].modelId, SMOLLM2_MODEL_ID);
  assert.equal(plan[2].device, "wasm");
  assert.equal(plan[2].useExternalData, false);
  assert.equal(plan[2].badgeLabel, "LOCAL AI · SMOLLM2 360M · CPU WASM");

  const qwenPlan = selectLocalModelPlan(highRamDesktop, "qwen2.5");
  assert.equal(qwenPlan[0].modelId, QWEN25_MODEL_ID);
  assert.equal(qwenPlan[0].device, "webgpu");
  assert.equal(qwenPlan[0].badgeLabel, "LOCAL AI · QWEN2.5 0.5B · WEBGPU");
  assert.equal(qwenPlan[qwenPlan.length - 1].modelId, SMOLLM2_MODEL_ID);
  assert.equal(qwenPlan[qwenPlan.length - 1].device, "wasm");
});

test("selectLocalModelPlan forces mobile and low-end devices onto 1-thread CPU WASM with SmolLM2 fallback", () => {
  const mobileGpu = selectLocalModelPlan({
    hasWebGpu: true,
    maxBufferSize: MIN_DESKTOP_BUFFER_BYTES * 2,
    maxStorageBufferBindingSize: MIN_DESKTOP_BUFFER_BYTES,
    deviceMemoryGb: 8,
    hardwareConcurrency: 8,
    isCoarsePointer: true,
    isMobileUserAgent: true,
  });
  assert.equal(mobileGpu.length, 2);
  assert.equal(mobileGpu[0].modelId, LFM25_MODEL_ID);
  assert.equal(mobileGpu[0].device, "wasm");
  assert.equal(mobileGpu[0].numThreads, 1);
  assert.equal(mobileGpu[0].useExternalData, true);
  assert.equal(mobileGpu[1].modelId, SMOLLM2_MODEL_ID);
  assert.equal(mobileGpu[1].device, "wasm");
  assert.equal(mobileGpu[1].numThreads, 1);
  assert.equal(mobileGpu[1].useExternalData, false);

  const lowRamDesktop = selectLocalModelPlan({
    hasWebGpu: true,
    maxBufferSize: MIN_DESKTOP_BUFFER_BYTES * 2,
    maxStorageBufferBindingSize: MIN_DESKTOP_BUFFER_BYTES,
    deviceMemoryGb: 4,
    hardwareConcurrency: 8,
    isCoarsePointer: false,
    isMobileUserAgent: false,
  });
  assert.equal(lowRamDesktop[0].device, "wasm");
  assert.equal(lowRamDesktop[0].numThreads, 1);
  assert.equal(lowRamDesktop[1].modelId, SMOLLM2_MODEL_ID);

  const lowCoresDesktop = selectLocalModelPlan({
    hasWebGpu: true,
    maxBufferSize: MIN_DESKTOP_BUFFER_BYTES * 2,
    maxStorageBufferBindingSize: MIN_DESKTOP_BUFFER_BYTES,
    deviceMemoryGb: 16,
    hardwareConcurrency: 4,
    isCoarsePointer: false,
    isMobileUserAgent: false,
  });
  assert.equal(lowCoresDesktop[0].device, "wasm");
  assert.equal(lowCoresDesktop[0].numThreads, 1);
});

test("Decoding params, stall watchdogs, throttles, error copy, and labels match spec and are emoji-free", () => {
  assert.deepEqual(LFM25_GENERATION_CONFIG, {
    temperature: 0.25,
    top_p: 0.9,
    repetition_penalty: 1.08,
    do_sample: true,
    max_new_tokens: 120,
  });
  assert.deepEqual(SMOLLM2_GENERATION_CONFIG, LFM25_GENERATION_CONFIG);
  assert.equal(DOWNLOAD_STALL_TIMEOUT_MS, 25_000);
  assert.equal(COMPILE_WATCHDOG_MS, 30_000);
  assert.equal(GENERATE_WATCHDOG_MS, 25_000);
  assert.equal(WORKER_PROGRESS_THROTTLE_MS, 250);
  assert.equal(WORKER_STREAM_THROTTLE_MS, 80);
  assert.equal(META_MAX_PERCENT, 5);
  assert.equal(WEIGHT_MIN_PERCENT, 6);
  assert.equal(FETCH_MAX_PERCENT, 88);
  assert.equal(COMPILE_START_PERCENT, 89);

  assert.equal(detectMobileUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)"), true);
  assert.equal(detectMobileUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)"), false);
  assert.equal(getModelBadgeLabel("native", "native"), "LOCAL AI · BROWSER NATIVE");
  assert.equal(getModelBadgeLabel("smollm2", "wasm"), "LOCAL AI · SMOLLM2 360M · CPU WASM");
  assert.equal(getModelBadgeLabel(null, null), "INSTANT GROUNDED");

  assert.equal(formatLocalAiError("Request stalled"), "Connection stalled — tap Retry");
  assert.match(formatLocalAiError("Failed to fetch"), /tap Retry/i);

  for (const label of [
    getLocalStageLabel("probing"),
    getLocalStageLabel("fetching"),
    getLocalStageLabel("tokenizer"),
    getLocalStageLabel("compiling"),
    getLocalStageLabel("warmup"),
    getLocalStageLabel("ready"),
    getLocalStageLabel("error"),
    getModelBadgeLabel("native", "native"),
    getModelBadgeLabel("lfm2.5", "webgpu"),
    getModelBadgeLabel("lfm2.5", "wasm"),
    getModelBadgeLabel("smollm2", "wasm"),
    getModelBadgeLabel("qwen2.5", "webgpu"),
    formatLocalAiError("Failed to fetch"),
    formatLocalAiError("timeout"),
  ]) {
    assert.ok(label.length > 0);
    assert.doesNotMatch(label, /\p{Extended_Pictographic}/u);
  }
});

test("updateFetchProgress reserves 0-5% for metadata/0.2MB graph and 6-88% strictly for weights > 1 MB", () => {
  assert.equal(isMetadataFile("config.json"), true);
  assert.equal(isMetadataFile("tokenizer.json"), true);
  assert.equal(isOnnxWeightFile("config.json"), false);
  assert.equal(isOnnxWeightFile("onnx/model_q4.onnx"), true);
  assert.equal(isOnnxWeightFile("onnx/model_q4.onnx_data"), true);
  assert.equal(MIN_WEIGHT_FILE_BYTES, 1_000_000);

  const map = new Map<string, FetchFileProgress>();

  const sConfig = updateFetchProgress(
    map,
    { status: "done", file: "config.json", total: 1200 },
    0,
  );
  assert.ok(sConfig.percent <= META_MAX_PERCENT);
  assert.equal(sConfig.totalBytes, 0);
  assert.equal(sConfig.hasRealWeights, false);
  assert.equal(formatByteProgressReadout(sConfig.loadedBytes, sConfig.totalBytes), "");

  // 0.2 MB ONNX graph descriptor MUST stay capped at <= 5% and NEVER show "0.2 MB / 0.2 MB"
  const sGraph = updateFetchProgress(
    map,
    { status: "done", file: "onnx/model_q4.onnx", total: 200_000 },
    sConfig.percent,
  );
  assert.equal(sGraph.percent, META_MAX_PERCENT);
  assert.equal(sGraph.hasRealWeights, false);
  assert.equal(sGraph.weightsComplete, false);
  assert.equal(formatByteProgressReadout(200_000, 200_000), "");

  const mb = 1024 * 1024;
  // Early .onnx_data download must stay low inside 6-88% range
  const sEarly = updateFetchProgress(
    map,
    { status: "progress", file: "onnx/model_q4.onnx_data", loaded: 4 * mb, total: 280 * mb },
    sGraph.percent,
  );
  assert.ok(sEarly.percent >= WEIGHT_MIN_PERCENT && sEarly.percent <= 10, `got ${sEarly.percent}%`);
  assert.equal(sEarly.hasRealWeights, true);
  assert.equal(sEarly.weightsComplete, false);
  assert.equal(formatByteProgressReadout(sEarly.loadedBytes, sEarly.totalBytes), "4.0 MB / 280 MB");

  // Midpoint .onnx_data download (~50%) maps cleanly near ~47%
  const sMid = updateFetchProgress(
    map,
    { status: "progress", file: "onnx/model_q4.onnx_data", loaded: 140 * mb, total: 280 * mb },
    sEarly.percent,
  );
  assert.ok(sMid.percent >= 45 && sMid.percent <= 50, `got ${sMid.percent}%`);
  assert.equal(sMid.weightsComplete, false);

  // Completed .onnx_data maps cleanly to 88%
  const sDone = updateFetchProgress(
    map,
    { status: "done", file: "onnx/model_q4.onnx_data", total: 280 * mb },
    sMid.percent,
  );
  assert.equal(sDone.percent, FETCH_MAX_PERCENT);
  assert.equal(sDone.weightsComplete, true);
  assert.equal(formatByteProgressReadout(sDone.loadedBytes, sDone.totalBytes), "280 MB / 280 MB");
  assert.equal(formatBytesMb(150 * mb), "150 MB");
});
