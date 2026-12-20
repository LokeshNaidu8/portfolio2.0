export const LFM25_MODEL_ID = "LiquidAI/LFM2.5-350M-ONNX";
export const SMOLLM2_MODEL_ID = "HuggingFaceTB/SmolLM2-360M-Instruct";
export const QWEN25_MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";

export const MIN_DESKTOP_BUFFER_BYTES = 512 * 1024 * 1024; // 512 MB
export const MIN_HIGH_RAM_DESKTOP_GB = 8;
export const LOW_END_DEVICE_MEMORY_GB = 4;
export const LOW_END_CORES = 4;

/** Minimum file size (1 MB) required for a file to count as model weights (excludes 0.2 MB ONNX graphs/JSON). */
export const MIN_WEIGHT_FILE_BYTES = 1_000_000;

/** Download stall timeout: only triggers when zero new bytes arrive for 25 consecutive seconds. */
export const DOWNLOAD_STALL_TIMEOUT_MS = 25_000;
/** Compilation stall timeout: only triggers when runtime compilation shows zero activity for 30 seconds. */
export const COMPILE_WATCHDOG_MS = 30_000;
/** Inter-token generation stall timeout once tokens start streaming. */
export const GENERATE_WATCHDOG_MS = 25_000;
/** First-token prefill timeout for slow single-thread CPU WASM devices. */
export const FIRST_TOKEN_WATCHDOG_MS = 45_000;

export const WORKER_PROGRESS_THROTTLE_MS = 250;
export const WORKER_STREAM_THROTTLE_MS = 80;

// Progress split:
//   0% -  5%: config & tokenizer metadata files
//   6% - 88%: actual .onnx / .onnx_data weight bytes (> 1 MB)
//  89% - 98%: compiling local runtime & tokenizer/warmup verification
//       100%: ready
export const META_MAX_PERCENT = 5;
export const WEIGHT_MIN_PERCENT = 6;
export const FETCH_MAX_PERCENT = 88;
export const COMPILE_START_PERCENT = 89;
export const TOKENIZER_START_PERCENT = 91;
export const TOKENIZER_END_PERCENT = 95;
export const COMPILE_END_PERCENT = 98;
export const WARMUP_PERCENT = 98;
export const READY_PERCENT = 100;

export type LocalModelChoice = "lfm2.5" | "qwen2.5";
export type LocalModelTier = "native" | "lfm2.5" | "smollm2" | "qwen2.5";
export type LocalDeviceType = "native" | "webgpu" | "wasm";
export type LocalDtype = "q4";

export type LocalLoadingStage =
  | "idle"
  | "probing"
  | "fetching"
  | "tokenizer"
  | "compiling"
  | "warmup"
  | "ready"
  | "error";

export interface HardwareProbe {
  hasWebGpu: boolean;
  maxBufferSize: number;
  maxStorageBufferBindingSize: number;
  deviceMemoryGb: number | null;
  hardwareConcurrency: number | null;
  isCoarsePointer: boolean;
  isMobileUserAgent: boolean;
}

export interface LocalModelPlanEntry {
  modelId: string;
  tier: Exclude<LocalModelTier, "native">;
  device: Exclude<LocalDeviceType, "native">;
  numThreads: 1 | 2;
  dtype: LocalDtype;
  useExternalData?: boolean;
  badgeLabel: string;
  shortLabel: string;
  approxSizeLabel: string;
}

export interface FetchFileProgress {
  loaded: number;
  total: number;
  isMeta: boolean;
  isWeightCandidate: boolean;
}

export interface FetchProgressEvent {
  status?: string;
  file?: string;
  loaded?: number;
  total?: number;
  progress?: number;
}

export interface FetchProgressSnapshot {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  hasRealWeights: boolean;
  weightsComplete: boolean;
}

export interface LocalGenerationConfig {
  temperature: number;
  top_p: number;
  repetition_penalty: number;
  do_sample: boolean;
  max_new_tokens: number;
}

export const LFM25_GENERATION_CONFIG: LocalGenerationConfig = {
  temperature: 0.25,
  top_p: 0.9,
  repetition_penalty: 1.08,
  do_sample: true,
  max_new_tokens: 120,
};

export const SMOLLM2_GENERATION_CONFIG: LocalGenerationConfig = {
  temperature: 0.25,
  top_p: 0.9,
  repetition_penalty: 1.08,
  do_sample: true,
  max_new_tokens: 120,
};

export const QWEN25_GENERATION_CONFIG: LocalGenerationConfig = {
  temperature: 0.25,
  top_p: 0.9,
  repetition_penalty: 1.08,
  do_sample: true,
  max_new_tokens: 120,
};

export function getGenerationConfigForTier(
  tier: LocalModelTier | null,
): LocalGenerationConfig {
  if (tier === "qwen2.5") return { ...QWEN25_GENERATION_CONFIG };
  if (tier === "smollm2") return { ...SMOLLM2_GENERATION_CONFIG };
  return { ...LFM25_GENERATION_CONFIG };
}

export function isMetadataFile(fileName: string | null | undefined): boolean {
  if (!fileName) return false;
  const trimmed = fileName.trim().toLowerCase();
  if (!trimmed) return false;
  return (
    trimmed.endsWith(".json") ||
    trimmed.endsWith(".txt") ||
    trimmed.endsWith(".model") ||
    /tokenizer/i.test(trimmed)
  );
}

export function isOnnxWeightFile(fileName: string | null | undefined): boolean {
  if (!fileName) return false;
  const trimmed = fileName.trim();
  if (isMetadataFile(trimmed)) return false;
  return /\.onnx(_data)?$/i.test(trimmed);
}

export function isExternalDataFile(fileName: string | null | undefined): boolean {
  if (!fileName) return false;
  return /\.onnx_data$/i.test(fileName.trim());
}

export function getLocalStageLabel(stage: LocalLoadingStage): string {
  switch (stage) {
    case "probing":
      return "Checking device hardware";
    case "fetching":
      return "Fetching Local AI weights";
    case "tokenizer":
      return "Compiling local runtime";
    case "compiling":
      return "Compiling local runtime";
    case "warmup":
      return "Compiling local runtime";
    case "ready":
      return "Ready";
    case "error":
      return "Local AI unavailable";
    default:
      return "Idle";
  }
}

export function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0.0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 100) return `${mb.toFixed(0)} MB`;
  return `${mb.toFixed(1)} MB`;
}

/**
 * Only displays MB downloaded / total MB for real model weight files (> 1 MB),
 * so small 0.2 MB ONNX graph descriptors or JSON configs never display "0.2 MB / 0.2 MB".
 */
export function formatByteProgressReadout(loadedBytes: number, totalBytes: number): string {
  if (!Number.isFinite(totalBytes) || totalBytes <= MIN_WEIGHT_FILE_BYTES) {
    return "";
  }
  const safeLoaded = Math.min(totalBytes, Math.max(0, loadedBytes));
  return `${formatBytesMb(safeLoaded)} / ${formatBytesMb(totalBytes)}`;
}

/**
 * Converts low-level network/runtime errors into concise, actionable, emoji-free copy.
 */
export function formatLocalAiError(raw: unknown): string {
  const text = raw instanceof Error ? raw.message : String(raw ?? "");
  const lower = text.toLowerCase();
  if (!lower) {
    return "Download interrupted — tap Retry to continue.";
  }
  if (lower.includes("stall") || lower.includes("timeout") || lower.includes("timed out")) {
    return "Connection stalled — tap Retry";
  }
  if (lower.includes("offline") || lower.includes("err_internet_disconnected")) {
    return "You appear to be offline — reconnect and tap Retry";
  }
  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network error") ||
    lower.includes("load failed") ||
    lower.includes("cors") ||
    lower.includes("csp")
  ) {
    return "Network request interrupted — check connection and tap Retry";
  }
  if (lower.includes("quota") || lower.includes("storage")) {
    return "Browser storage full — clear cache or tap Retry";
  }
  if (lower.includes("gatherblockquantized") || lower.includes("can't create a session")) {
    return "Runtime incompatible on this browser — tap Retry";
  }
  if (lower.includes("web worker")) {
    return "Web Worker unavailable — continuing with instant grounded replies.";
  }
  return "Local AI could not finish loading — tap Retry";
}

export function getModelBadgeLabel(
  tier: LocalModelTier | null,
  device: LocalDeviceType | null,
): string {
  if (tier === "native" || device === "native") {
    return "LOCAL AI · BROWSER NATIVE";
  }
  if (tier === "smollm2") {
    return device === "webgpu"
      ? "LOCAL AI · SMOLLM2 360M · WEBGPU"
      : "LOCAL AI · SMOLLM2 360M · CPU WASM";
  }
  if (tier === "qwen2.5") {
    return device === "webgpu"
      ? "LOCAL AI · QWEN2.5 0.5B · WEBGPU"
      : "LOCAL AI · QWEN2.5 0.5B · CPU WASM";
  }
  if (tier === "lfm2.5") {
    return device === "webgpu"
      ? "LOCAL AI · LFM2.5 350M · WEBGPU"
      : "LOCAL AI · LFM2.5 350M · CPU WASM";
  }
  return "INSTANT GROUNDED";
}

export function detectMobileUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return false;
  return /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}

/**
 * Mobile GPU Protection & Low-End Rule:
 * Any phone/tablet, coarse pointer, <= 4 GB device memory, or <= 4 CPU threads
 * MUST stay on single-thread CPU WASM (`numThreads: 1`) so GPU drivers never hang.
 */
export function isMobileOrLowEndDevice(probe: HardwareProbe): boolean {
  if (probe.isMobileUserAgent || probe.isCoarsePointer) return true;
  if (
    typeof probe.deviceMemoryGb === "number" &&
    Number.isFinite(probe.deviceMemoryGb) &&
    probe.deviceMemoryGb <= LOW_END_DEVICE_MEMORY_GB
  ) {
    return true;
  }
  if (
    typeof probe.hardwareConcurrency === "number" &&
    Number.isFinite(probe.hardwareConcurrency) &&
    probe.hardwareConcurrency <= LOW_END_CORES
  ) {
    return true;
  }
  return false;
}

/**
 * High-RAM Desktop WebGPU eligibility:
 * Strictly non-mobile, >= 8 GB device memory, > 4 CPU cores (if known),
 * and healthy WebGPU buffer limits (>= 512 MB).
 */
export function isHighRamDesktopWebGpu(probe: HardwareProbe): boolean {
  if (isMobileOrLowEndDevice(probe)) return false;
  if (!probe.hasWebGpu) return false;
  if (probe.maxBufferSize < MIN_DESKTOP_BUFFER_BYTES) return false;
  if (
    typeof probe.deviceMemoryGb !== "number" ||
    !Number.isFinite(probe.deviceMemoryGb) ||
    probe.deviceMemoryGb < MIN_HIGH_RAM_DESKTOP_GB
  ) {
    return false;
  }
  return true;
}

export function canOfferDesktopModelToggle(probe: HardwareProbe): boolean {
  if (isMobileOrLowEndDevice(probe)) return false;
  return (
    typeof probe.deviceMemoryGb === "number" &&
    Number.isFinite(probe.deviceMemoryGb) &&
    probe.deviceMemoryGb >= MIN_HIGH_RAM_DESKTOP_GB
  );
}

function makePlanEntry(
  choice: LocalModelChoice | "smollm2",
  device: Exclude<LocalDeviceType, "native">,
  numThreads: 1 | 2,
): LocalModelPlanEntry {
  if (choice === "smollm2") {
    return {
      modelId: SMOLLM2_MODEL_ID,
      tier: "smollm2",
      device,
      numThreads,
      dtype: "q4",
      useExternalData: false,
      badgeLabel: getModelBadgeLabel("smollm2", device),
      shortLabel: "SmolLM2-360M",
      approxSizeLabel: "~370 MB",
    };
  }
  if (choice === "qwen2.5") {
    return {
      modelId: QWEN25_MODEL_ID,
      tier: "qwen2.5",
      device,
      numThreads,
      dtype: "q4",
      useExternalData: false,
      badgeLabel: getModelBadgeLabel("qwen2.5", device),
      shortLabel: "Qwen2.5-0.5B",
      approxSizeLabel: "~390 MB",
    };
  }
  return {
    modelId: LFM25_MODEL_ID,
    tier: "lfm2.5",
    device,
    numThreads,
    dtype: "q4",
    useExternalData: true,
    badgeLabel: getModelBadgeLabel("lfm2.5", device),
    shortLabel: "LFM2.5-350M",
    approxSizeLabel: "~276 MB",
  };
}

/**
 * Selects the ordered execution plan:
 * - Mobile / low-end (<= 4 GB RAM or <= 4 cores): single-thread CPU WASM LFM2.5-350M,
 *   then automatic fallback to single-file SmolLM2-360M-Instruct on single-thread CPU WASM.
 * - High-RAM desktop (>= 8 GB RAM, non-mobile) with WebGPU: WebGPU first, then 2-thread CPU WASM,
 *   then automatic fallback to single-file SmolLM2-360M-Instruct on 2-thread CPU WASM.
 * - Other desktops: 2-thread CPU WASM LFM2.5-350M, then SmolLM2-360M-Instruct fallback.
 */
export function selectLocalModelPlan(
  probe: HardwareProbe,
  preferredModel: LocalModelChoice = "lfm2.5",
): LocalModelPlanEntry[] {
  if (isMobileOrLowEndDevice(probe)) {
    return [
      makePlanEntry("lfm2.5", "wasm", 1),
      makePlanEntry("smollm2", "wasm", 1),
    ];
  }

  const effectiveChoice: LocalModelChoice =
    preferredModel === "qwen2.5" && canOfferDesktopModelToggle(probe) ? "qwen2.5" : "lfm2.5";

  const plan: LocalModelPlanEntry[] = [];
  if (isHighRamDesktopWebGpu(probe)) {
    plan.push(makePlanEntry(effectiveChoice, "webgpu", 2));
  }
  plan.push(makePlanEntry(effectiveChoice, "wasm", 2));

  // Verified single-file fallback for any browser/runtime where external-data models fail
  plan.push(makePlanEntry("smollm2", "wasm", 2));

  return plan;
}

/**
 * Strict multi-file progress math:
 * - Metadata files (*.json, *.txt, tokenizer*) -> 0% - 5%
 * - Real weight files (*.onnx / *.onnx_data with total > 1_000_000 bytes) -> 6% - 88%
 * - Small ONNX graph descriptors (<= 1 MB, e.g. 0.2 MB model_q4.onnx) are excluded from MB totals
 *   and never advance progress beyond 5%.
 */
export function updateFetchProgress(
  fileMap: Map<string, FetchFileProgress>,
  event: FetchProgressEvent,
  prevPercent = 0,
): FetchProgressSnapshot {
  const safePrev = Math.min(
    FETCH_MAX_PERCENT,
    Math.max(0, Number.isFinite(prevPercent) ? prevPercent : 0),
  );
  const fileKey = typeof event.file === "string" && event.file.trim() ? event.file.trim() : "";
  const isMeta = isMetadataFile(fileKey);
  const isWeightCandidate = isOnnxWeightFile(fileKey);
  const existing = fileKey ? fileMap.get(fileKey) : undefined;

  if (event.status === "initiate") {
    if (fileKey && !existing) {
      const initialTotal = typeof event.total === "number" && event.total > 0 ? event.total : 0;
      fileMap.set(fileKey, {
        loaded: 0,
        total: initialTotal,
        isMeta,
        isWeightCandidate,
      });
    }
  } else if (event.status === "done") {
    if (fileKey) {
      const resolvedTotal =
        (typeof event.total === "number" && event.total > 0 ? event.total : 0) ||
        (existing && existing.total > 0 ? existing.total : 0) ||
        1;
      fileMap.set(fileKey, {
        loaded: resolvedTotal,
        total: resolvedTotal,
        isMeta: existing?.isMeta ?? isMeta,
        isWeightCandidate: existing?.isWeightCandidate ?? isWeightCandidate,
      });
    }
  } else if (fileKey) {
    if (typeof event.loaded === "number" && typeof event.total === "number" && event.total > 0) {
      const nextTotal = Math.max(existing?.total ?? 0, event.total);
      const nextLoaded = Math.min(nextTotal, Math.max(existing?.loaded ?? 0, event.loaded));
      fileMap.set(fileKey, {
        loaded: nextLoaded,
        total: nextTotal,
        isMeta: existing?.isMeta ?? isMeta,
        isWeightCandidate: existing?.isWeightCandidate ?? isWeightCandidate,
      });
    } else if (typeof event.progress === "number" && Number.isFinite(event.progress)) {
      // Only update progress-percentage fallback if we don't already have real byte totals > 1 MB
      if (!existing || existing.total <= MIN_WEIGHT_FILE_BYTES) {
        const ratio = Math.min(1, Math.max(0, event.progress / 100));
        const baseTotal = existing && existing.total > 0 ? existing.total : 100;
        const nextLoaded = Math.min(baseTotal, Math.max(existing?.loaded ?? 0, baseTotal * ratio));
        fileMap.set(fileKey, {
          loaded: nextLoaded,
          total: baseTotal,
          isMeta: existing?.isMeta ?? isMeta,
          isWeightCandidate: existing?.isWeightCandidate ?? isWeightCandidate,
        });
      }
    }
  }

  let metaLoaded = 0;
  let metaTotal = 0;
  let metaFileCount = 0;

  let weightLoaded = 0;
  let weightTotal = 0;
  let realWeightCount = 0;

  for (const [key, entry] of fileMap.entries()) {
    if (entry.isWeightCandidate && (entry.total > MIN_WEIGHT_FILE_BYTES || isExternalDataFile(key))) {
      if (entry.total > MIN_WEIGHT_FILE_BYTES) {
        realWeightCount += 1;
        weightLoaded += Math.min(entry.total, Math.max(0, entry.loaded));
        weightTotal += entry.total;
      }
      continue;
    }

    if (entry.isMeta || (entry.isWeightCandidate && entry.total <= MIN_WEIGHT_FILE_BYTES)) {
      metaFileCount += 1;
      if (entry.total > 0) {
        metaLoaded += Math.min(entry.total, Math.max(0, entry.loaded));
        metaTotal += entry.total;
      }
    }
  }

  const hasRealWeights = realWeightCount > 0 && weightTotal > MIN_WEIGHT_FILE_BYTES;
  const weightsComplete = hasRealWeights && weightLoaded >= weightTotal * 0.995;

  if (!hasRealWeights) {
    const metaRatio =
      metaTotal > 0
        ? Math.min(1, Math.max(0, metaLoaded / metaTotal))
        : typeof event.progress === "number" && Number.isFinite(event.progress)
          ? Math.min(1, Math.max(0, event.progress / 100))
          : 0;
    const scaledMeta =
      metaFileCount > 0 || metaRatio > 0 ? Math.round(metaRatio * META_MAX_PERCENT) : safePrev;
    const percent = Math.min(META_MAX_PERCENT, Math.max(Math.min(META_MAX_PERCENT, safePrev), scaledMeta));
    return {
      percent,
      loadedBytes: 0,
      totalBytes: 0,
      hasRealWeights: false,
      weightsComplete: false,
    };
  }

  const weightRatio = Math.min(1, Math.max(0, weightLoaded / weightTotal));
  const scaledWeight = Math.round(
    WEIGHT_MIN_PERCENT + weightRatio * (FETCH_MAX_PERCENT - WEIGHT_MIN_PERCENT),
  );
  const percent = Math.min(FETCH_MAX_PERCENT, Math.max(safePrev, scaledWeight));

  return {
    percent,
    loadedBytes: weightLoaded,
    totalBytes: weightTotal,
    hasRealWeights: true,
    weightsComplete,
  };
}
