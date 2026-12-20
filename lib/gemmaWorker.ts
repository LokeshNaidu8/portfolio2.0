/// <reference lib="webworker" />

import {
  AutoModelForCausalLM,
  AutoTokenizer,
  TextStreamer,
  env,
} from "@huggingface/transformers";
import {
  COMPILE_END_PERCENT,
  COMPILE_START_PERCENT,
  FETCH_MAX_PERCENT,
  READY_PERCENT,
  TOKENIZER_END_PERCENT,
  TOKENIZER_START_PERCENT,
  WARMUP_PERCENT,
  WORKER_PROGRESS_THROTTLE_MS,
  WORKER_STREAM_THROTTLE_MS,
  detectMobileUserAgent,
  formatLocalAiError,
  getGenerationConfigForTier,
  isExternalDataFile,
  isOnnxWeightFile,
  selectLocalModelPlan,
  updateFetchProgress,
  type FetchFileProgress,
  type FetchProgressEvent,
  type HardwareProbe,
  type LocalDeviceType,
  type LocalModelChoice,
  type LocalModelPlanEntry,
  type LocalModelTier,
} from "./gemma-pipeline";
import { buildFactCardSystemPrompt } from "./lokiKnowledgeBase";
import {
  cleanSlmOutput,
  sanitizeChatHistoryForSlm,
  validateOrRepairSlmReply,
} from "./lokibot-engine";

// Transformers.js v4 runtime setup (zero backend, browser cache enabled)
const ORT_WEB_FALLBACK_VERSION = "1.31.0-dev.20260914-8d85527a0";
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.useBrowserCache = true;
const onnxVersionsInit = (env.backends?.onnx as { versions?: { web?: string } } | undefined)?.versions;
const RESOLVED_ORT_VERSION = onnxVersionsInit?.web || ORT_WEB_FALLBACK_VERSION;
const ORT_DIST_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${RESOLVED_ORT_VERSION}/dist/`;
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.proxy = false;
  env.backends.onnx.wasm.numThreads = 1;
}

type ClientProbeHints = {
  deviceMemoryGb?: number | null;
  hardwareConcurrency?: number | null;
  isCoarsePointer?: boolean;
  isMobileUserAgent?: boolean;
};

type WorkerInMessage =
  | {
      type: "load";
      hints?: ClientProbeHints;
      preferredModel?: LocalModelChoice;
      preferredPlanEntry?: LocalModelPlanEntry;
    }
  | {
      type: "generate";
      id: string;
      welcomeText?: string;
      nowIso?: string;
      history: Array<{ id?: string; role: "user" | "assistant"; content: string }>;
    };

type TokenizerLike = {
  eos_token_id?: number | number[];
  apply_chat_template: (
    messages: Array<{ role: string; content: string }>,
    options?: Record<string, unknown>,
  ) => string | Record<string, unknown>;
  (text: string, options?: Record<string, unknown>): Record<string, unknown>;
  batch_decode: (ids: unknown, options?: Record<string, unknown>) => string[];
};

type CausalModelLike = {
  generate: (options: Record<string, unknown>) => Promise<unknown>;
};

let activeTokenizer: TokenizerLike | null = null;
let activeModel: CausalModelLike | null = null;
let activeEntry: LocalModelPlanEntry | null = null;
let activeDevice: Exclude<LocalDeviceType, "native"> = "wasm";
let activeTier: Exclude<LocalModelTier, "native"> = "lfm2.5";

function extractUrlFromError(err: unknown): string {
  const msg = err instanceof Error ? `${err.message} ${err.stack ?? ""}` : String(err ?? "");
  const match = msg.match(/https?:\/\/[^\s"'<>)]+/i);
  return match ? match[0] : "";
}

async function runHardwareProbe(hints?: ClientProbeHints): Promise<HardwareProbe> {
  let hasWebGpu = false;
  let maxBufferSize = 0;
  let maxStorageBufferBindingSize = 0;

  try {
    const nav = self.navigator as Navigator & {
      gpu?: {
        requestAdapter: (options?: { powerPreference?: string }) => Promise<{
          limits?: {
            maxBufferSize?: number;
            maxStorageBufferBindingSize?: number;
          };
        } | null>;
      };
      deviceMemory?: number;
    };

    const deviceMemoryGb =
      typeof hints?.deviceMemoryGb === "number"
        ? hints.deviceMemoryGb
        : typeof nav?.deviceMemory === "number"
          ? nav.deviceMemory
          : null;
    const hardwareConcurrency =
      typeof hints?.hardwareConcurrency === "number"
        ? hints.hardwareConcurrency
        : typeof nav?.hardwareConcurrency === "number"
          ? nav.hardwareConcurrency
          : null;
    const ua = typeof nav?.userAgent === "string" ? nav.userAgent : "";
    const isMobileUserAgent = Boolean(hints?.isMobileUserAgent ?? detectMobileUserAgent(ua));
    const isCoarsePointer = Boolean(hints?.isCoarsePointer ?? false);

    // Keep mobile GPU 100% free: skip WebGPU probing entirely on mobile or low-end devices
    const skipGpu =
      isMobileUserAgent ||
      isCoarsePointer ||
      (typeof deviceMemoryGb === "number" && deviceMemoryGb <= 4) ||
      (typeof hardwareConcurrency === "number" && hardwareConcurrency <= 4);

    if (!skipGpu && nav?.gpu) {
      const adapter = await nav.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (adapter) {
        hasWebGpu = true;
        maxBufferSize = Number(adapter.limits?.maxBufferSize ?? 0);
        maxStorageBufferBindingSize = Number(adapter.limits?.maxStorageBufferBindingSize ?? 0);
      }
    }

    return {
      hasWebGpu,
      maxBufferSize,
      maxStorageBufferBindingSize,
      deviceMemoryGb,
      hardwareConcurrency,
      isCoarsePointer,
      isMobileUserAgent,
    };
  } catch {
    return {
      hasWebGpu: false,
      maxBufferSize: 0,
      maxStorageBufferBindingSize: 0,
      deviceMemoryGb: hints?.deviceMemoryGb ?? null,
      hardwareConcurrency: hints?.hardwareConcurrency ?? null,
      isCoarsePointer: Boolean(hints?.isCoarsePointer ?? false),
      isMobileUserAgent: Boolean(hints?.isMobileUserAgent ?? false),
    };
  }
}

function foldSystemIntoFirstUserTurn(
  systemPrompt: string,
  dialogue: Array<{ role: "user" | "assistant"; content: string }>,
): Array<{ role: "user" | "assistant"; content: string }> {
  if (dialogue.length === 0) {
    return [{ role: "user", content: systemPrompt }];
  }
  const [first, ...rest] = dialogue;
  if (first.role === "user") {
    return [
      {
        role: "user",
        content: `${systemPrompt}\n\nUser Question: ${first.content}`,
      },
      ...rest,
    ];
  }
  return [{ role: "user", content: systemPrompt }, ...dialogue];
}

function getInputTokenLength(inputs: Record<string, unknown>): number {
  const inputIds = inputs.input_ids as { dims?: number[]; size?: number } | undefined;
  if (inputIds && Array.isArray(inputIds.dims) && inputIds.dims.length > 0) {
    return Number(inputIds.dims[inputIds.dims.length - 1] ?? 0);
  }
  return 0;
}

function sliceNewTokens(outputIds: unknown, promptLen: number): unknown {
  if (promptLen <= 0 || !outputIds) return outputIds;
  const tensorLike = outputIds as { slice?: (ranges: unknown[]) => unknown };
  if (typeof tensorLike.slice === "function") {
    try {
      return tensorLike.slice([null, [promptLen, null]]);
    } catch {
      return outputIds;
    }
  }
  return outputIds;
}

async function tokenizeConversation(
  tokenizer: TokenizerLike,
  messages: Array<{ role: string; content: string }>,
): Promise<Record<string, unknown>> {
  const applied = tokenizer.apply_chat_template(messages, {
    add_generation_prompt: true,
    tokenize: true,
    return_dict: true,
  });
  if (applied && typeof applied === "object" && "input_ids" in applied) {
    return applied as Record<string, unknown>;
  }
  const promptText =
    typeof applied === "string"
      ? applied
      : String(
          tokenizer.apply_chat_template(messages, {
            add_generation_prompt: true,
            tokenize: false,
          }),
        );
  return tokenizer(promptText, { add_special_tokens: false });
}

async function loadExplicitPlanEntry(entry: LocalModelPlanEntry): Promise<void> {
  // Apply hardware-safe thread count and plain WASM bundle BEFORE creating the ONNX session
  // (plain ort-wasm-simd-threaded.{mjs,wasm} supports GatherBlockQuantized kernels needed by LFM2.5)
  if (env.backends?.onnx?.wasm) {
    env.backends.onnx.wasm.proxy = false;
    env.backends.onnx.wasm.numThreads = entry.numThreads;
    if (entry.device === "wasm") {
      env.backends.onnx.wasm.wasmPaths = {
        mjs: `${ORT_DIST_URL}ort-wasm-simd-threaded.mjs`,
        wasm: `${ORT_DIST_URL}ort-wasm-simd-threaded.wasm`,
      };
    } else {
      env.backends.onnx.wasm.wasmPaths = {
        mjs: `${ORT_DIST_URL}ort-wasm-simd-threaded.asyncify.mjs`,
        wasm: `${ORT_DIST_URL}ort-wasm-simd-threaded.asyncify.wasm`,
      };
    }
  }

  const fileMap = new Map<string, FetchFileProgress>();
  let fetchPercent = 1;
  let enteredCompile = false;
  let lastPostedPercent = -1;
  let lastPostedAt = 0;
  let lastBytesTickAt = 0;
  let lastLoadedBytes = 0;
  let lastTotalBytes = 0;
  let lastFailedUrl = "";

  self.postMessage({
    type: "stage",
    stage: "fetching",
    percent: 1,
    loadedBytes: 0,
    totalBytes: 0,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `Fetching ${entry.shortLabel} (${entry.approxSizeLabel}, ${entry.device.toUpperCase()})...`,
  });

  const modelOptions: Record<string, unknown> = {
    device: entry.device,
    dtype: entry.dtype,
    ...(entry.useExternalData ? { use_external_data_format: true } : {}),
    progress_callback: (info: FetchProgressEvent) => {
      const eventStatus = info.status ?? "progress";
      const fileName = info.file?.trim() ?? "";
      if (fileName) {
        lastFailedUrl = `https://huggingface.co/${entry.modelId}/resolve/main/${fileName}`;
      }

      const snap = updateFetchProgress(fileMap, info, fetchPercent);
      fetchPercent = snap.percent;

      const bytesIncreased = snap.loadedBytes > lastLoadedBytes;
      if (snap.loadedBytes > lastLoadedBytes) lastLoadedBytes = snap.loadedBytes;
      if (snap.totalBytes > lastTotalBytes) lastTotalBytes = snap.totalBytes;

      const now = performance.now();

      // Emit a silent heartbeat whenever bytes grow (even if integer % hasn't changed on slow mobile networks)
      // so the singleton stall watchdog never kills an active download.
      if (
        (bytesIncreased || eventStatus === "initiate" || eventStatus === "done") &&
        now - lastBytesTickAt >= 1200
      ) {
        lastBytesTickAt = now;
        self.postMessage({
          type: "bytes-tick",
          loadedBytes: lastLoadedBytes,
          totalBytes: lastTotalBytes,
          file: fileName,
        });
      }

      // Only transition to "compiling" (89%+) once real weight files (> 1 MB) have actually finished downloading.
      if (
        !enteredCompile &&
        snap.weightsComplete &&
        (eventStatus === "ready" || snap.percent >= FETCH_MAX_PERCENT)
      ) {
        enteredCompile = true;
        self.postMessage({
          type: "stage",
          stage: "compiling",
          percent: COMPILE_START_PERCENT,
          loadedBytes: lastLoadedBytes,
          totalBytes: lastTotalBytes,
          model: entry.modelId,
          tier: entry.tier,
          device: entry.device,
          badgeLabel: entry.badgeLabel,
          message: `Compiling ${entry.shortLabel} runtime (${entry.device.toUpperCase()})...`,
        });
        lastPostedPercent = COMPILE_START_PERCENT;
        lastPostedAt = now;
        return;
      }

      if (eventStatus === "ready") {
        return;
      }

      // Throttle UI progress updates: max once every 250ms AND only when integer % changes
      // (flush immediately when a real weight file finishes so MB totals stay exact)
      const isRealWeightDone =
        eventStatus === "done" &&
        (isExternalDataFile(fileName) ||
          (isOnnxWeightFile(fileName) && snap.hasRealWeights));
      const targetPercent = enteredCompile ? COMPILE_START_PERCENT : snap.percent;

      if (
        isRealWeightDone ||
        (targetPercent !== lastPostedPercent &&
          now - lastPostedAt >= WORKER_PROGRESS_THROTTLE_MS)
      ) {
        lastPostedPercent = targetPercent;
        lastPostedAt = now;
        self.postMessage({
          type: "progress",
          stage: enteredCompile ? "compiling" : "fetching",
          percent: targetPercent,
          loadedBytes: lastLoadedBytes,
          totalBytes: lastTotalBytes,
          file: fileName,
          status: eventStatus,
          model: entry.modelId,
          tier: entry.tier,
          device: entry.device,
          badgeLabel: entry.badgeLabel,
        });
      }
    },
  };

  let model: CausalModelLike;
  try {
    model = (await AutoModelForCausalLM.from_pretrained(
      entry.modelId,
      modelOptions,
    )) as unknown as CausalModelLike;
  } catch (err) {
    const errUrl = extractUrlFromError(err) || lastFailedUrl;
    console.warn(
      "[LokiBot Worker] Model load failed:",
      entry.modelId,
      entry.device,
      errUrl ? `url=${errUrl}` : "",
      err instanceof Error ? err.message : err,
    );
    throw err;
  }

  // Step 2: Load AutoTokenizer inside compiling phase (91% -> 95%)
  self.postMessage({
    type: "stage",
    stage: "tokenizer",
    percent: TOKENIZER_START_PERCENT,
    loadedBytes: lastLoadedBytes,
    totalBytes: lastTotalBytes,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `Compiling ${entry.shortLabel} tokenizer...`,
  });

  const tokenizer = (await AutoTokenizer.from_pretrained(entry.modelId)) as unknown as TokenizerLike;

  self.postMessage({
    type: "stage",
    stage: "compiling",
    percent: TOKENIZER_END_PERCENT,
    loadedBytes: lastLoadedBytes,
    totalBytes: lastTotalBytes,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `Finalizing ${entry.shortLabel} runtime...`,
  });

  // Step 3: Warm-up check (98% -> 100%)
  self.postMessage({
    type: "stage",
    stage: "warmup",
    percent: Math.min(COMPILE_END_PERCENT, WARMUP_PERCENT),
    loadedBytes: lastLoadedBytes,
    totalBytes: lastTotalBytes,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `Running ${entry.shortLabel} warm-up check...`,
  });

  const warmupInputs = await tokenizeConversation(tokenizer, [{ role: "user", content: "Hi" }]);
  await model.generate({
    ...warmupInputs,
    max_new_tokens: 1,
    do_sample: false,
  });

  activeModel = model;
  activeTokenizer = tokenizer;
  activeEntry = entry;
  activeDevice = entry.device;
  activeTier = entry.tier;

  self.postMessage({
    type: "ready",
    stage: "ready",
    percent: READY_PERCENT,
    loadedBytes: lastLoadedBytes,
    totalBytes: lastTotalBytes,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `${entry.shortLabel} active locally (${entry.device === "wasm" ? `CPU WASM, ${entry.numThreads}T` : "WEBGPU"})`,
  });
}

async function handleLoad(msg: Extract<WorkerInMessage, { type: "load" }>): Promise<void> {
  if (activeModel && activeTokenizer && activeEntry) {
    self.postMessage({
      type: "ready",
      stage: "ready",
      percent: READY_PERCENT,
      model: activeEntry.modelId,
      tier: activeEntry.tier,
      device: activeEntry.device,
      badgeLabel: activeEntry.badgeLabel,
      message: `${activeEntry.shortLabel} active locally (${activeEntry.device.toUpperCase()})`,
    });
    return;
  }

  self.postMessage({
    type: "stage",
    stage: "probing",
    percent: 0,
    message: "Checking device hardware and memory budget...",
  });

  const probe = await runHardwareProbe(msg.hints);
  const fullPlan = msg.preferredPlanEntry
    ? [msg.preferredPlanEntry]
    : selectLocalModelPlan(probe, msg.preferredModel ?? "lfm2.5");

  self.postMessage({
    type: "probe-result",
    probe,
    selected: fullPlan[0],
  });

  let lastError: unknown = null;
  for (let i = 0; i < fullPlan.length; i += 1) {
    const attempt = fullPlan[i];
    try {
      await loadExplicitPlanEntry(attempt);
      return;
    } catch (err) {
      lastError = err;
      const errUrl = extractUrlFromError(err);
      console.warn(
        `[LokiBot Worker] Attempt ${i + 1}/${fullPlan.length} failed (${attempt.modelId} on ${attempt.device}):`,
        errUrl ? `url=${errUrl}` : "",
        err instanceof Error ? err.message : err,
      );
      self.postMessage({
        type: "attempt-failed",
        failed: attempt,
        message: formatLocalAiError(err),
      });
    }
  }

  self.postMessage({
    type: "load-error",
    message: formatLocalAiError(lastError),
    detail: lastError instanceof Error ? lastError.message : String(lastError ?? ""),
  });
}

async function handleGenerate(msg: Extract<WorkerInMessage, { type: "generate" }>): Promise<void> {
  if (!activeModel || !activeTokenizer || !activeEntry) {
    self.postMessage({
      type: "generate-error",
      id: msg.id,
      message: "Local AI model is not ready yet.",
    });
    return;
  }

  try {
    const now = msg.nowIso ? new Date(msg.nowIso) : new Date();
    const sanitizedHistory = sanitizeChatHistoryForSlm(msg.history, msg.welcomeText, 4);
    const latestUserMsg =
      [...sanitizedHistory].reverse().find((m) => m.role === "user")?.content ??
      msg.history[msg.history.length - 1]?.content ??
      "";
    const previousAssistantReplies = sanitizedHistory
      .filter((m) => m.role === "assistant")
      .map((m) => m.content);

    // High-precision Fact-Card RAG (top 1-2 cards, <= 220 tokens)
    const { systemPrompt, retrieval } = buildFactCardSystemPrompt(latestUserMsg, now);

    // Strict Contact Fallback: skip LLM generation completely when out of scope
    if (retrieval.isOutOfScope) {
      const validated = validateOrRepairSlmReply({
        rawReply: "",
        userPrompt: latestUserMsg,
        previousAssistantReplies,
        welcomeText: msg.welcomeText,
        now,
      });
      self.postMessage({
        type: "result",
        id: msg.id,
        text: validated.text,
        engine: "grounded",
        device: activeDevice,
        tier: activeTier,
        model: activeEntry.modelId,
      });
      return;
    }

    const dialogue = [{ role: "user" as const, content: latestUserMsg }];

    let inputs: Record<string, unknown>;
    try {
      inputs = await tokenizeConversation(activeTokenizer, [
        { role: "system", content: systemPrompt },
        ...dialogue,
      ]);
    } catch {
      inputs = await tokenizeConversation(
        activeTokenizer,
        foldSystemIntoFirstUserTurn(systemPrompt, dialogue),
      );
    }

    const promptLen = getInputTokenLength(inputs);
    let streamedRaw = "";
    let lastFlushAt = 0;
    let lastFlushedText = "";
    let flushTimer: ReturnType<typeof setTimeout> | null = null;

    const flushStream = () => {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      const cleanedPartial = cleanSlmOutput(streamedRaw);
      if (cleanedPartial && cleanedPartial !== lastFlushedText) {
        lastFlushedText = cleanedPartial;
        lastFlushAt = performance.now();
        self.postMessage({
          type: "stream",
          id: msg.id,
          text: cleanedPartial,
          device: activeDevice,
          tier: activeTier,
          model: activeEntry?.modelId,
        });
      }
    };

    const streamer = new TextStreamer(
      activeTokenizer as unknown as ConstructorParameters<typeof TextStreamer>[0],
      {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (chunk: string) => {
          if (!chunk) return;
          streamedRaw += chunk;
          const nowMs = performance.now();
          if (nowMs - lastFlushAt >= WORKER_STREAM_THROTTLE_MS) {
            flushStream();
          } else if (!flushTimer) {
            flushTimer = setTimeout(flushStream, WORKER_STREAM_THROTTLE_MS);
          }
        },
      },
    );

    const genConfig = getGenerationConfigForTier(activeTier);
    const eosTokenId = activeTokenizer.eos_token_id;
    const baseGenerateArgs: Record<string, unknown> = {
      ...inputs,
      ...genConfig,
      ...(eosTokenId !== undefined ? { eos_token_id: eosTokenId } : {}),
      streamer,
    };

    let outputIds: unknown;
    try {
      outputIds = await activeModel.generate({
        ...baseGenerateArgs,
        stop_strings: ["<|im_end|>", "<|endoftext|>", "\nUser:", "\nHuman:"],
      });
    } catch {
      outputIds = await activeModel.generate(baseGenerateArgs);
    }

    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }

    const newTokenIds = sliceNewTokens(outputIds, promptLen);
    const decoded = activeTokenizer.batch_decode(newTokenIds, {
      skip_special_tokens: true,
    });
    const rawReply = decoded?.[0]?.trim() ? decoded[0] : streamedRaw;

    const validated = validateOrRepairSlmReply({
      rawReply: cleanSlmOutput(rawReply),
      userPrompt: latestUserMsg,
      previousAssistantReplies,
      welcomeText: msg.welcomeText,
      now,
    });

    self.postMessage({
      type: "result",
      id: msg.id,
      text: validated.text,
      engine: validated.engine,
      device: activeDevice,
      tier: activeTier,
      model: activeEntry.modelId,
    });
  } catch (err) {
    console.warn(
      "[LokiBot Worker] Generation failed:",
      err instanceof Error ? err.message : err,
    );
    self.postMessage({
      type: "generate-error",
      id: msg.id,
      message: formatLocalAiError(err),
    });
  }
}

self.addEventListener("message", (event: MessageEvent<WorkerInMessage>) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "load") {
    void handleLoad(data);
    return;
  }
  if (data.type === "generate") {
    void handleGenerate(data);
  }
});
