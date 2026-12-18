export const GEMMA_DESKTOP_MODEL_ID = "onnx-community/gemma-3-1b-it-ONNX-GQA";
export const GEMMA_MOBILE_MODEL_ID = "onnx-community/gemma-3-270m-it-ONNX";

export const MIN_DESKTOP_BUFFER_BYTES = 512 * 1024 * 1024; // 512 MB
export const MIN_DESKTOP_DEVICE_MEMORY_GB = 4;
export const COMPILE_WATCHDOG_MS = 20_000;

export const FETCH_MAX_PERCENT = 85;
export const TOKENIZER_START_PERCENT = 86;
export const TOKENIZER_END_PERCENT = 92;
export const COMPILE_START_PERCENT = 93;
export const COMPILE_END_PERCENT = 98;
export const WARMUP_PERCENT = 99;
export const READY_PERCENT = 100;

export type GemmaModelTier = "1b" | "270m";
export type GemmaDeviceType = "webgpu" | "wasm";
export type GemmaDtype = "q4";

export type GemmaLoadingStage =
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
  isCoarsePointer: boolean;
  isMobileUserAgent: boolean;
}

export interface GemmaModelPlanEntry {
  modelId: string;
  tier: GemmaModelTier;
  device: GemmaDeviceType;
  dtype: GemmaDtype;
  badgeLabel: string;
  shortLabel: string;
}

export interface FetchFileProgress {
  loaded: number;
  total: number;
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
}

export function isOnnxWeightFile(fileName: string | null | undefined): boolean {
  if (!fileName) return false;
  return /\.onnx(_data)?$/i.test(fileName.trim()) || fileName.includes("model_q4");
}

export function getGemmaStageLabel(stage: GemmaLoadingStage): string {
  switch (stage) {
    case "probing":
      return "Checking device hardware";
    case "fetching":
      return "Fetching Gemma weights";
    case "tokenizer":
      return "Loading tokenizer";
    case "compiling":
      return "Compiling local runtime";
    case "warmup":
      return "Running warm-up check";
    case "ready":
      return "Ready";
    case "error":
      return "Local runtime unavailable";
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

export function formatByteProgressReadout(loadedBytes: number, totalBytes: number): string {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
    return loadedBytes > 0 ? formatBytesMb(loadedBytes) : "";
  }
  const safeLoaded = Math.min(totalBytes, Math.max(0, loadedBytes));
  return `${formatBytesMb(safeLoaded)} / ${formatBytesMb(totalBytes)}`;
}

export function getModelBadgeLabel(
  tier: GemmaModelTier | null,
  device: GemmaDeviceType | null,
  isMobile = false,
): string {
  if (tier === "270m") {
    if (isMobile || device === "wasm") return "GEMMA 3 270M IT · MOBILE AI";
    return "GEMMA 3 270M IT · WEBGPU";
  }
  if (tier === "1b") {
    if (device === "webgpu") return "GEMMA 3 1B IT · WEBGPU";
    return "GEMMA 3 1B IT · WASM";
  }
  return "GEMMA 3 · LOCAL AI";
}

export function isDesktopHighMemWebGpu(probe: HardwareProbe): boolean {
  if (!probe.hasWebGpu) return false;
  if (probe.isMobileUserAgent || probe.isCoarsePointer) return false;
  if (probe.maxBufferSize < MIN_DESKTOP_BUFFER_BYTES) return false;
  if (
    typeof probe.deviceMemoryGb === "number" &&
    Number.isFinite(probe.deviceMemoryGb) &&
    probe.deviceMemoryGb < MIN_DESKTOP_DEVICE_MEMORY_GB
  ) {
    return false;
  }
  return true;
}

export function selectGemmaModelPlan(probe: HardwareProbe): GemmaModelPlanEntry[] {
  const isMobile = probe.isMobileUserAgent || probe.isCoarsePointer;
  const plan: GemmaModelPlanEntry[] = [];

  if (isDesktopHighMemWebGpu(probe)) {
    plan.push({
      modelId: GEMMA_DESKTOP_MODEL_ID,
      tier: "1b",
      device: "webgpu",
      dtype: "q4",
      badgeLabel: "GEMMA 3 1B IT · WEBGPU",
      shortLabel: "Gemma 3 1B IT",
    });
    plan.push({
      modelId: GEMMA_MOBILE_MODEL_ID,
      tier: "270m",
      device: "webgpu",
      dtype: "q4",
      badgeLabel: "GEMMA 3 270M IT · WEBGPU",
      shortLabel: "Gemma 3 270M IT",
    });
    plan.push({
      modelId: GEMMA_MOBILE_MODEL_ID,
      tier: "270m",
      device: "wasm",
      dtype: "q4",
      badgeLabel: "GEMMA 3 270M IT · MOBILE AI",
      shortLabel: "Gemma 3 270M IT",
    });
    return plan;
  }

  if (probe.hasWebGpu) {
    plan.push({
      modelId: GEMMA_MOBILE_MODEL_ID,
      tier: "270m",
      device: "webgpu",
      dtype: "q4",
      badgeLabel: isMobile ? "GEMMA 3 270M IT · MOBILE AI" : "GEMMA 3 270M IT · WEBGPU",
      shortLabel: "Gemma 3 270M IT",
    });
  }

  plan.push({
    modelId: GEMMA_MOBILE_MODEL_ID,
    tier: "270m",
    device: "wasm",
    dtype: "q4",
    badgeLabel: "GEMMA 3 270M IT · MOBILE AI",
    shortLabel: "Gemma 3 270M IT",
  });

  return plan;
}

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
  const existing = fileKey ? fileMap.get(fileKey) : undefined;

  if (event.status === "initiate") {
    if (fileKey && !existing) {
      const initialTotal = typeof event.total === "number" && event.total > 0 ? event.total : 0;
      fileMap.set(fileKey, { loaded: 0, total: initialTotal });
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
      });
    }
  } else if (fileKey) {
    if (typeof event.loaded === "number" && typeof event.total === "number" && event.total > 0) {
      const nextTotal = Math.max(existing?.total ?? 0, event.total);
      const nextLoaded = Math.min(nextTotal, Math.max(existing?.loaded ?? 0, event.loaded));
      fileMap.set(fileKey, { loaded: nextLoaded, total: nextTotal });
    } else if (typeof event.progress === "number" && Number.isFinite(event.progress)) {
      const ratio = Math.min(1, Math.max(0, event.progress / 100));
      const baseTotal = existing && existing.total > 0 ? existing.total : 100;
      const nextLoaded = Math.min(baseTotal, Math.max(existing?.loaded ?? 0, baseTotal * ratio));
      fileMap.set(fileKey, { loaded: nextLoaded, total: baseTotal });
    }
  }

  let loadedBytes = 0;
  let totalBytes = 0;
  let realLoadedBytes = 0;
  let realTotalBytes = 0;
  let fileCount = 0;
  let hasWeightFile = false;

  for (const [key, entry] of fileMap.entries()) {
    fileCount += 1;
    if (isOnnxWeightFile(key)) hasWeightFile = true;
    if (entry.total > 0) {
      loadedBytes += Math.min(entry.total, Math.max(0, entry.loaded));
      totalBytes += entry.total;
      if (entry.total >= 1024) {
        realLoadedBytes += Math.min(entry.total, Math.max(0, entry.loaded));
        realTotalBytes += entry.total;
      }
    }
  }

  let rawRatio = 0;
  if (totalBytes > 0) {
    rawRatio = Math.min(1, Math.max(0, loadedBytes / totalBytes));
  } else if (typeof event.progress === "number" && Number.isFinite(event.progress)) {
    rawRatio = Math.min(1, Math.max(0, event.progress / 100));
  }

  // Keep config-only phase capped gently below 10% so small JSON configs never appear stuck at 85%/93%
  const maxAllowed = hasWeightFile ? FETCH_MAX_PERCENT : 8;
  const scaled = fileCount > 0 || rawRatio > 0 ? Math.round(rawRatio * maxAllowed) : safePrev;
  const percent = Math.min(maxAllowed, Math.max(safePrev, scaled));

  return {
    percent,
    loadedBytes: realLoadedBytes,
    totalBytes: realTotalBytes,
  };
}

export function detectMobileUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return false;
  return /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
}
