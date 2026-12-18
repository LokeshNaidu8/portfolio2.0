/// <reference lib="webworker" />

import {
  AutoModelForCausalLM,
  AutoTokenizer,
  TextStreamer,
  env,
} from "@huggingface/transformers";
import {
  COMPILE_START_PERCENT,
  FETCH_MAX_PERCENT,
  READY_PERCENT,
  TOKENIZER_END_PERCENT,
  TOKENIZER_START_PERCENT,
  WARMUP_PERCENT,
  detectMobileUserAgent,
  isOnnxWeightFile,
  selectGemmaModelPlan,
  updateFetchProgress,
  type FetchFileProgress,
  type FetchProgressEvent,
  type GemmaDeviceType,
  type GemmaModelPlanEntry,
  type GemmaModelTier,
  type HardwareProbe,
} from "./gemma-pipeline";
import {
  buildFocusedSlmSystemPrompt,
  cleanSlmOutput,
  sanitizeChatHistoryForSlm,
  validateOrRepairSlmReply,
} from "./lokibot-engine";

// Transformers.js v4 WebGPU C++ EP runtime setup (zero backend, browser cache enabled)
const ORT_WEB_FALLBACK_VERSION = "1.31.0-dev.20260914-8d85527a0";
env.allowLocalModels = false;
env.allowRemoteModels = true;
env.useBrowserCache = true;
if (env.backends?.onnx?.wasm) {
  const onnxVersions = (env.backends.onnx as { versions?: { web?: string } }).versions;
  const ortVersion = onnxVersions?.web || ORT_WEB_FALLBACK_VERSION;
  env.backends.onnx.wasm.proxy = false;
  env.backends.onnx.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ortVersion}/dist/`;
}

type ClientProbeHints = {
  deviceMemoryGb?: number | null;
  isCoarsePointer?: boolean;
  isMobileUserAgent?: boolean;
};

type WorkerInMessage =
  | {
      type: "load";
      hints?: ClientProbeHints;
      forceMobileTier?: boolean;
      preferredPlanEntry?: GemmaModelPlanEntry;
    }
  | {
      type: "generate";
      id: string;
      welcomeText?: string;
      nowIso?: string;
      history: Array<{ id?: string; role: "user" | "assistant"; content: string }>;
    };

type TokenizerLike = {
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
let activeEntry: GemmaModelPlanEntry | null = null;
let activeDevice: GemmaDeviceType = "wasm";
let activeTier: GemmaModelTier = "270m";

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

    if (nav?.gpu) {
      const adapter = await nav.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (adapter) {
        hasWebGpu = true;
        maxBufferSize = Number(adapter.limits?.maxBufferSize ?? 0);
        maxStorageBufferBindingSize = Number(adapter.limits?.maxStorageBufferBindingSize ?? 0);
      }
    }

    const deviceMemoryGb =
      typeof hints?.deviceMemoryGb === "number"
        ? hints.deviceMemoryGb
        : typeof nav?.deviceMemory === "number"
          ? nav.deviceMemory
          : null;

    const ua = typeof nav?.userAgent === "string" ? nav.userAgent : "";
    const isMobileUserAgent = Boolean(hints?.isMobileUserAgent ?? detectMobileUserAgent(ua));
    const isCoarsePointer = Boolean(hints?.isCoarsePointer ?? false);

    return {
      hasWebGpu,
      maxBufferSize,
      maxStorageBufferBindingSize,
      deviceMemoryGb,
      isCoarsePointer,
      isMobileUserAgent,
    };
  } catch {
    return {
      hasWebGpu: false,
      maxBufferSize: 0,
      maxStorageBufferBindingSize: 0,
      deviceMemoryGb: hints?.deviceMemoryGb ?? null,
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

async function loadExplicitPlanEntry(entry: GemmaModelPlanEntry): Promise<void> {
  const fileMap = new Map<string, FetchFileProgress>();
  let fetchPercent = 2;
  let enteredCompile = false;
  let hasSeenWeightFile = false;

  self.postMessage({
    type: "stage",
    stage: "fetching",
    percent: 2,
    loadedBytes: 0,
    totalBytes: 0,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `Fetching ${entry.shortLabel} (${entry.device.toUpperCase()}) weights...`,
  });

  // Step 1: Explicitly load AutoModelForCausalLM (strictly dtype: "q4")
  const model = (await AutoModelForCausalLM.from_pretrained(entry.modelId, {
    device: entry.device,
    dtype: "q4",
    progress_callback: (info: FetchProgressEvent) => {
      const eventStatus = info.status ?? "progress";
      if (isOnnxWeightFile(info.file)) {
        hasSeenWeightFile = true;
      }

      // Only enter "compiling" once an actual ONNX weight file has been seen and finished fetching,
      // preventing small config.json completions from prematurely jumping progress to 93%.
      if (eventStatus === "ready") {
        if (!enteredCompile && hasSeenWeightFile && fetchPercent >= 75) {
          enteredCompile = true;
          self.postMessage({
            type: "stage",
            stage: "compiling",
            percent: COMPILE_START_PERCENT,
            model: entry.modelId,
            tier: entry.tier,
            device: entry.device,
            badgeLabel: entry.badgeLabel,
            message: `Compiling ${entry.shortLabel} local runtime (${entry.device.toUpperCase()})...`,
          });
        }
        return;
      }

      const snap = updateFetchProgress(fileMap, info, fetchPercent);
      fetchPercent = snap.percent;

      self.postMessage({
        type: "progress",
        stage: enteredCompile ? "compiling" : "fetching",
        percent: enteredCompile ? COMPILE_START_PERCENT : snap.percent,
        loadedBytes: snap.loadedBytes,
        totalBytes: snap.totalBytes,
        file: info.file ?? "",
        status: eventStatus,
        model: entry.modelId,
        tier: entry.tier,
        device: entry.device,
        badgeLabel: entry.badgeLabel,
      });

      if (!enteredCompile && hasSeenWeightFile && snap.percent >= FETCH_MAX_PERCENT) {
        enteredCompile = true;
        self.postMessage({
          type: "stage",
          stage: "compiling",
          percent: COMPILE_START_PERCENT,
          loadedBytes: snap.loadedBytes,
          totalBytes: snap.totalBytes,
          model: entry.modelId,
          tier: entry.tier,
          device: entry.device,
          badgeLabel: entry.badgeLabel,
          message: `Compiling ${entry.shortLabel} local runtime (${entry.device.toUpperCase()})...`,
        });
      }
    },
  })) as unknown as CausalModelLike;

  // Step 2: Explicitly load AutoTokenizer (86% -> 92%)
  self.postMessage({
    type: "stage",
    stage: "tokenizer",
    percent: TOKENIZER_START_PERCENT,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `Loading ${entry.shortLabel} tokenizer...`,
  });

  const tokenizer = (await AutoTokenizer.from_pretrained(entry.modelId)) as unknown as TokenizerLike;

  self.postMessage({
    type: "stage",
    stage: "tokenizer",
    percent: TOKENIZER_END_PERCENT,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: "Tokenizer ready — finalizing runtime...",
  });

  // Step 3: Compiling confirmation + 1-token warm-up check (93% -> 99% -> 100%)
  self.postMessage({
    type: "stage",
    stage: "compiling",
    percent: 96,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `Verifying ${entry.shortLabel} runtime...`,
  });

  self.postMessage({
    type: "stage",
    stage: "warmup",
    percent: WARMUP_PERCENT,
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: "Running 1-token warm-up check...",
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
    model: entry.modelId,
    tier: entry.tier,
    device: entry.device,
    badgeLabel: entry.badgeLabel,
    message: `${entry.shortLabel} active locally (${entry.device.toUpperCase()})`,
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
    percent: 1,
    message: "Checking device hardware and WebGPU limits...",
  });

  const probe = await runHardwareProbe(msg.hints);
  const fullPlan = msg.preferredPlanEntry
    ? [msg.preferredPlanEntry]
    : selectGemmaModelPlan(
        msg.forceMobileTier ? { ...probe, isMobileUserAgent: true } : probe,
      );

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
      self.postMessage({
        type: "attempt-failed",
        failed: attempt,
        message: err instanceof Error ? err.message : "Model load attempt failed.",
      });
    }
  }

  self.postMessage({
    type: "load-error",
    message:
      lastError instanceof Error
        ? lastError.message
        : "Could not initialize Gemma 3 locally on this device.",
  });
}

async function handleGenerate(msg: Extract<WorkerInMessage, { type: "generate" }>): Promise<void> {
  if (!activeModel || !activeTokenizer || !activeEntry) {
    self.postMessage({
      type: "generate-error",
      id: msg.id,
      message: "Local Gemma model is not ready yet.",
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
    const dialogue =
      sanitizedHistory.length > 0
        ? sanitizedHistory
        : [{ role: "user" as const, content: latestUserMsg }];

    const systemPrompt = buildFocusedSlmSystemPrompt(latestUserMsg, now);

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

    const streamer = new TextStreamer(
      activeTokenizer as unknown as ConstructorParameters<typeof TextStreamer>[0],
      {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (chunk: string) => {
          if (!chunk) return;
          streamedRaw += chunk;
          const cleanedPartial = cleanSlmOutput(streamedRaw);
          if (cleanedPartial) {
            self.postMessage({
              type: "stream",
              id: msg.id,
              text: cleanedPartial,
              device: activeDevice,
              tier: activeTier,
              model: activeEntry?.modelId,
            });
          }
        },
      },
    );

    const outputIds = await activeModel.generate({
      ...inputs,
      max_new_tokens: activeTier === "270m" ? 140 : 180,
      temperature: 0.35,
      do_sample: true,
      top_p: 0.9,
      repetition_penalty: 1.12,
      streamer,
    });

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
    self.postMessage({
      type: "generate-error",
      id: msg.id,
      message: err instanceof Error ? err.message : "Gemma generation failed.",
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
