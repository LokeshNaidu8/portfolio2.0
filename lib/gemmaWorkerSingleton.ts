import {
  COMPILE_END_PERCENT,
  COMPILE_START_PERCENT,
  COMPILE_WATCHDOG_MS,
  DOWNLOAD_STALL_TIMEOUT_MS,
  FETCH_MAX_PERCENT,
  FIRST_TOKEN_WATCHDOG_MS,
  GENERATE_WATCHDOG_MS,
  LFM25_MODEL_ID,
  READY_PERCENT,
  SMOLLM2_MODEL_ID,
  canOfferDesktopModelToggle,
  detectMobileUserAgent,
  formatLocalAiError,
  getLocalStageLabel,
  getModelBadgeLabel,
  type HardwareProbe,
  type LocalDeviceType,
  type LocalLoadingStage,
  type LocalModelChoice,
  type LocalModelPlanEntry,
  type LocalModelTier,
} from "./gemma-pipeline";
import { buildFactCardSystemPrompt, stripEmojis } from "./lokiKnowledgeBase";
import { cleanSlmOutput } from "./lokibot-engine";

export type LokiBotStatus = "idle" | "downloading" | "ready" | "error";

export interface GemmaWorkerSnapshot {
  status: LokiBotStatus;
  phase: "idle" | "downloading" | "initializing" | "ready" | "error";
  stage: LocalLoadingStage;
  stageLabel: string;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  device: LocalDeviceType | null;
  tier: LocalModelTier | null;
  model: string | null;
  selectedModelChoice: LocalModelChoice;
  canToggleDesktopModel: boolean;
  isBusy: boolean;
  isGenerating: boolean;
  nativeAiAvailable: boolean;
  badgeLabel: string;
  notice: string;
  errorMessage: string | null;
  fallbackAttempted: boolean;
}

export interface GemmaGeneratePayload {
  id: string;
  welcomeText?: string;
  nowIso?: string;
  history: Array<{ id?: string; role: "user" | "assistant"; content: string }>;
}

export type GemmaSingletonEvent =
  | { type: "snapshot"; snapshot: GemmaWorkerSnapshot }
  | {
      type: "stream";
      id: string;
      text: string;
      device?: LocalDeviceType;
      tier?: LocalModelTier;
      model?: string;
    }
  | {
      type: "result";
      id: string;
      text: string;
      engine?: "grounded" | "slm";
      device?: LocalDeviceType;
      tier?: LocalModelTier;
      model?: string;
    }
  | { type: "generate-error"; id: string; message: string };

type GemmaEventListener = (event: GemmaSingletonEvent) => void;
type StoreListener = () => void;

type BrowserLanguageModelSession = {
  prompt: (input: string) => Promise<string>;
  destroy?: () => void;
};

type BrowserLanguageModelApi = {
  availability: () => Promise<string>;
  create: (options?: {
    initialPrompts?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
    systemPrompt?: string;
  }) => Promise<BrowserLanguageModelSession>;
};

export const INITIALIZATION_WATCHDOG_MS = COMPILE_WATCHDOG_MS;
const STALL_POLL_INTERVAL_MS = 2_000;

const INITIAL_SNAPSHOT: GemmaWorkerSnapshot = {
  status: "idle",
  phase: "idle",
  stage: "idle",
  stageLabel: getLocalStageLabel("idle"),
  progress: 0,
  loadedBytes: 0,
  totalBytes: 0,
  device: null,
  tier: null,
  model: null,
  selectedModelChoice: "lfm2.5",
  canToggleDesktopModel: false,
  isBusy: false,
  isGenerating: false,
  nativeAiAvailable: false,
  badgeLabel: getModelBadgeLabel(null, null),
  notice: "",
  errorMessage: null,
  fallbackAttempted: false,
};

let workerInstance: Worker | null = null;
let nativeSession: BrowserLanguageModelSession | null = null;
let nativeProbeStarted = false;
let nativeAvailableCached = false;
let snapshot: GemmaWorkerSnapshot = { ...INITIAL_SNAPSHOT };
let stallWatchdogInterval: number | null = null;
let generateWatchdogTimer: number | null = null;
let activeGenerationId: string | null = null;
let activeAttemptKind: "primary" | "smollm2-wasm-fallback" = "primary";
let lastBytesTimestamp = 0;
let lastCompileActivityTimestamp = 0;
let lastSeenLoadedBytes = 0;

const eventListeners = new Set<GemmaEventListener>();
const snapshotListeners = new Set<StoreListener>();
const busyListeners = new Set<StoreListener>();
let lastNotifiedBusy = false;

function collectClientHints() {
  if (typeof window === "undefined") {
    return {
      deviceMemoryGb: null,
      hardwareConcurrency: null,
      isCoarsePointer: false,
      isMobileUserAgent: false,
    };
  }
  const nav = window.navigator as Navigator & { deviceMemory?: number };
  const isCoarsePointer =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(pointer: coarse)").matches
      : false;
  const deviceMemoryGb =
    typeof nav.deviceMemory === "number" && Number.isFinite(nav.deviceMemory)
      ? nav.deviceMemory
      : null;
  const hardwareConcurrency =
    typeof nav.hardwareConcurrency === "number" && Number.isFinite(nav.hardwareConcurrency)
      ? nav.hardwareConcurrency
      : null;
  const isMobileUserAgent = detectMobileUserAgent(nav.userAgent);
  return { deviceMemoryGb, hardwareConcurrency, isCoarsePointer, isMobileUserAgent };
}

function getBrowserLanguageModelApi(): BrowserLanguageModelApi | null {
  if (typeof globalThis === "undefined") return null;
  const api = (globalThis as { LanguageModel?: BrowserLanguageModelApi }).LanguageModel;
  if (!api || typeof api.availability !== "function" || typeof api.create !== "function") {
    return null;
  }
  return api;
}

function clearStallWatchdog(): void {
  if (stallWatchdogInterval !== null && typeof window !== "undefined") {
    window.clearInterval(stallWatchdogInterval);
  }
  stallWatchdogInterval = null;
}

function clearGenerateWatchdog(): void {
  if (generateWatchdogTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(generateWatchdogTimer);
  }
  generateWatchdogTimer = null;
}

function markDownloadActivity(loadedBytes?: number): void {
  const now = Date.now();
  if (typeof loadedBytes === "number" && Number.isFinite(loadedBytes)) {
    if (loadedBytes > lastSeenLoadedBytes) {
      lastSeenLoadedBytes = loadedBytes;
      lastBytesTimestamp = now;
    }
    return;
  }
  lastBytesTimestamp = now;
}

function markCompileActivity(): void {
  lastCompileActivityTimestamp = Date.now();
}

function startStallWatchdog(): void {
  if (typeof window === "undefined") return;
  clearStallWatchdog();
  const now = Date.now();
  lastBytesTimestamp = now;
  lastCompileActivityTimestamp = now;
  lastSeenLoadedBytes = 0;

  stallWatchdogInterval = window.setInterval(() => {
    if (snapshot.status !== "downloading") {
      clearStallWatchdog();
      return;
    }

    const elapsedMs = Date.now();
    const isCompilingPhase =
      snapshot.stage === "tokenizer" ||
      snapshot.stage === "compiling" ||
      snapshot.stage === "warmup";

    if (isCompilingPhase) {
      if (elapsedMs - lastCompileActivityTimestamp >= COMPILE_WATCHDOG_MS) {
        triggerFallbackOrFail("Connection stalled during setup — tap Retry");
      }
      return;
    }

    if (elapsedMs - lastBytesTimestamp >= DOWNLOAD_STALL_TIMEOUT_MS) {
      triggerFallbackOrFail("Connection stalled — tap Retry");
    }
  }, STALL_POLL_INTERVAL_MS);
}

function destroyNativeSession(): void {
  if (nativeSession) {
    try {
      nativeSession.destroy?.();
    } catch {
      // Ignore cleanup errors on browser native session.
    }
    nativeSession = null;
  }
}

function terminateWorkerInstance(): void {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // Ignore termination errors on stalled workers.
    }
    workerInstance = null;
  }
}

function computeIsBusy(next: GemmaWorkerSnapshot): boolean {
  return next.stage === "compiling" || next.stage === "warmup" || next.isGenerating;
}

function emitEvent(event: GemmaSingletonEvent): void {
  for (const listener of eventListeners) {
    try {
      listener(event);
    } catch {
      // Never let one subscriber break the singleton stream.
    }
  }
}

function updateSnapshot(patch: Partial<GemmaWorkerSnapshot>): void {
  const merged: GemmaWorkerSnapshot = { ...snapshot, ...patch };
  merged.isBusy = computeIsBusy(merged);
  snapshot = merged;

  for (const listener of snapshotListeners) {
    try {
      listener();
    } catch {
      // Keep external store isolated from subscriber faults.
    }
  }
  if (merged.isBusy !== lastNotifiedBusy) {
    lastNotifiedBusy = merged.isBusy;
    for (const listener of busyListeners) {
      try {
        listener();
      } catch {
        // Ignore busy subscriber errors.
      }
    }
  }
  emitEvent({ type: "snapshot", snapshot });
}

function derivePhase(stage: LocalLoadingStage): GemmaWorkerSnapshot["phase"] {
  if (stage === "idle") return "idle";
  if (stage === "ready") return "ready";
  if (stage === "error") return "error";
  if (stage === "tokenizer" || stage === "compiling" || stage === "warmup") {
    return "initializing";
  }
  return "downloading";
}

function createFreshWorker(): Worker | null {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return null;
  }
  terminateWorkerInstance();
  const worker = new Worker(new URL("./gemmaWorker.ts", import.meta.url), {
    type: "module",
  });
  workerInstance = worker;
  attachWorkerHandlers(worker);
  return worker;
}

function startWorkerLoad(kind: "primary" | "smollm2-wasm-fallback", choice: LocalModelChoice): void {
  activeAttemptKind = kind;
  const hints = collectClientHints();

  const worker = createFreshWorker();
  if (!worker) {
    failWorkerLoad("Web Worker unavailable — continuing with instant grounded replies.");
    return;
  }

  startStallWatchdog();

  try {
    if (kind === "smollm2-wasm-fallback") {
      const safeThreads: 1 | 2 =
        hints.isMobileUserAgent ||
        hints.isCoarsePointer ||
        (typeof hints.deviceMemoryGb === "number" && hints.deviceMemoryGb <= 4) ||
        (typeof hints.hardwareConcurrency === "number" && hints.hardwareConcurrency <= 4)
          ? 1
          : 2;

      const smolEntry: LocalModelPlanEntry = {
        modelId: SMOLLM2_MODEL_ID,
        tier: "smollm2",
        device: "wasm",
        numThreads: safeThreads,
        dtype: "q4",
        useExternalData: false,
        badgeLabel: getModelBadgeLabel("smollm2", "wasm"),
        shortLabel: "SmolLM2-360M",
        approxSizeLabel: "~370 MB",
      };
      worker.postMessage({
        type: "load",
        hints,
        preferredPlanEntry: smolEntry,
      });
      return;
    }

    worker.postMessage({
      type: "load",
      hints,
      preferredModel: choice,
    });
  } catch {
    failWorkerLoad("Browser blocked Local AI loading — continuing with instant grounded replies.");
  }
}

function triggerFallbackOrFail(reason: string): void {
  clearStallWatchdog();
  clearGenerateWatchdog();
  activeGenerationId = null;
  terminateWorkerInstance();

  if (activeAttemptKind === "primary") {
    updateSnapshot({
      status: "downloading",
      phase: "downloading",
      stage: "probing",
      stageLabel: "Fetching fallback model",
      progress: 2,
      loadedBytes: 0,
      totalBytes: 0,
      device: "wasm",
      tier: "smollm2",
      model: SMOLLM2_MODEL_ID,
      isGenerating: false,
      badgeLabel: getModelBadgeLabel("smollm2", "wasm"),
      notice: "Primary model stalled — retrying with single-file SmolLM2-360M...",
      errorMessage: null,
      fallbackAttempted: true,
    });
    startWorkerLoad("smollm2-wasm-fallback", "lfm2.5");
    return;
  }

  failWorkerLoad(reason);
}

function armGenerateWatchdog(genId: string, timeoutMs = GENERATE_WATCHDOG_MS): void {
  if (typeof window === "undefined") return;
  clearGenerateWatchdog();
  generateWatchdogTimer = window.setTimeout(() => {
    if (activeGenerationId !== genId) return;
    activeGenerationId = null;
    terminateWorkerInstance();
    destroyNativeSession();
    updateSnapshot({
      status: "idle",
      phase: "idle",
      stage: "idle",
      stageLabel: getLocalStageLabel("idle"),
      progress: 0,
      device: null,
      tier: null,
      model: null,
      isGenerating: false,
      badgeLabel: getModelBadgeLabel(null, null),
      notice: "Local AI generation stalled — switched back to instant grounded replies.",
    });
    emitEvent({
      type: "generate-error",
      id: genId,
      message: "Local AI generation stalled.",
    });
  }, timeoutMs);
}

function failWorkerLoad(rawMessage: string): void {
  clearStallWatchdog();
  clearGenerateWatchdog();
  activeGenerationId = null;
  terminateWorkerInstance();
  const cleanMsg = stripEmojis(
    rawMessage || "Connection stalled — tap Retry",
  );
  updateSnapshot({
    status: "error",
    phase: "error",
    stage: "error",
    stageLabel: getLocalStageLabel("error"),
    isGenerating: false,
    badgeLabel: getModelBadgeLabel(null, null),
    notice: cleanMsg,
    errorMessage: cleanMsg,
  });
}

function attachWorkerHandlers(worker: Worker): void {
  worker.onmessage = (event: MessageEvent) => {
    if (worker !== workerInstance) return;
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;

    // Silent byte heartbeat from worker — resets download stall timer with zero React re-renders!
    if (msg.type === "bytes-tick") {
      if (typeof msg.loadedBytes === "number") {
        markDownloadActivity(msg.loadedBytes);
      } else {
        markDownloadActivity();
      }
      return;
    }

    if (msg.type === "probe-result") {
      const selected = msg.selected as LocalModelPlanEntry | undefined;
      const probe = msg.probe as HardwareProbe | undefined;
      markDownloadActivity();
      updateSnapshot({
        tier: selected?.tier ?? snapshot.tier,
        device: selected?.device ?? snapshot.device,
        model: selected?.modelId ?? snapshot.model,
        badgeLabel: selected?.badgeLabel ?? snapshot.badgeLabel,
        canToggleDesktopModel: probe ? canOfferDesktopModelToggle(probe) : snapshot.canToggleDesktopModel,
      });
      return;
    }

    if (msg.type === "stage") {
      const nextStage = (msg.stage as LocalLoadingStage) || "fetching";
      const nextTier: LocalModelTier | null =
        msg.tier === "lfm2.5" || msg.tier === "smollm2" || msg.tier === "qwen2.5"
          ? msg.tier
          : snapshot.tier;
      const nextDevice: LocalDeviceType | null =
        msg.device === "webgpu" || msg.device === "wasm" ? msg.device : snapshot.device;
      const nextPctRaw =
        typeof msg.percent === "number" && Number.isFinite(msg.percent)
          ? Math.round(msg.percent)
          : snapshot.progress;
      const ceiling =
        nextStage === "warmup" || nextStage === "compiling"
          ? COMPILE_END_PERCENT
          : nextStage === "tokenizer"
            ? COMPILE_END_PERCENT
            : FETCH_MAX_PERCENT;

      // Reset progress cleanly when falling back from LFM2.5 to SmolLM2 inside the same worker
      const modelSwitched =
        typeof msg.model === "string" &&
        snapshot.model !== null &&
        msg.model !== snapshot.model;
      if (modelSwitched) {
        lastSeenLoadedBytes = 0;
        markDownloadActivity();
      }

      const baseProgress = modelSwitched ? 0 : snapshot.progress;
      const nextPct = Math.min(ceiling, Math.max(baseProgress, nextPctRaw));
      const badgeLabel =
        typeof msg.badgeLabel === "string" && msg.badgeLabel
          ? msg.badgeLabel
          : getModelBadgeLabel(nextTier, nextDevice);

      if (nextStage === "tokenizer" || nextStage === "compiling" || nextStage === "warmup") {
        markCompileActivity();
      } else {
        markDownloadActivity();
      }

      updateSnapshot({
        status: "downloading",
        phase: derivePhase(nextStage),
        stage: nextStage,
        stageLabel: getLocalStageLabel(nextStage),
        progress: nextPct,
        loadedBytes: modelSwitched
          ? 0
          : typeof msg.loadedBytes === "number" && Number.isFinite(msg.loadedBytes)
            ? msg.loadedBytes
            : snapshot.loadedBytes,
        totalBytes: modelSwitched
          ? 0
          : typeof msg.totalBytes === "number" && Number.isFinite(msg.totalBytes)
            ? msg.totalBytes
            : snapshot.totalBytes,
        device: nextDevice,
        tier: nextTier,
        model: typeof msg.model === "string" ? msg.model : snapshot.model,
        badgeLabel,
        notice: stripEmojis(String(msg.message ?? snapshot.notice)),
        errorMessage: null,
      });
      return;
    }

    if (msg.type === "progress") {
      const nextStage: LocalLoadingStage =
        msg.stage === "compiling"
          ? "compiling"
          : snapshot.stage === "compiling"
            ? "compiling"
            : "fetching";
      const ceiling = nextStage === "compiling" ? COMPILE_START_PERCENT : FETCH_MAX_PERCENT;
      const reportedPct =
        typeof msg.percent === "number" && Number.isFinite(msg.percent)
          ? Math.round(msg.percent)
          : snapshot.progress;
      const nextPct = Math.min(ceiling, Math.max(snapshot.progress, reportedPct));

      if (nextStage === "compiling") {
        markCompileActivity();
      } else {
        markDownloadActivity(typeof msg.loadedBytes === "number" ? msg.loadedBytes : undefined);
      }

      updateSnapshot({
        status: "downloading",
        phase: derivePhase(nextStage),
        stage: nextStage,
        stageLabel: getLocalStageLabel(nextStage),
        progress: nextPct,
        loadedBytes:
          typeof msg.loadedBytes === "number" && Number.isFinite(msg.loadedBytes)
            ? msg.loadedBytes
            : snapshot.loadedBytes,
        totalBytes:
          typeof msg.totalBytes === "number" && Number.isFinite(msg.totalBytes)
            ? msg.totalBytes
            : snapshot.totalBytes,
        device: msg.device === "webgpu" || msg.device === "wasm" ? msg.device : snapshot.device,
        tier:
          msg.tier === "lfm2.5" || msg.tier === "smollm2" || msg.tier === "qwen2.5"
            ? msg.tier
            : snapshot.tier,
        model: typeof msg.model === "string" ? msg.model : snapshot.model,
        badgeLabel:
          typeof msg.badgeLabel === "string" && msg.badgeLabel
            ? msg.badgeLabel
            : snapshot.badgeLabel,
        errorMessage: null,
      });
      return;
    }

    if (msg.type === "attempt-failed") {
      // Worker is moving smoothly to the next fallback entry in its plan
      lastSeenLoadedBytes = 0;
      markDownloadActivity();
      markCompileActivity();
      return;
    }

    if (msg.type === "ready") {
      clearStallWatchdog();
      const readyDevice: LocalDeviceType =
        msg.device === "webgpu" || msg.device === "wasm" ? msg.device : snapshot.device ?? "wasm";
      const readyTier: LocalModelTier =
        msg.tier === "lfm2.5" || msg.tier === "smollm2" || msg.tier === "qwen2.5"
          ? msg.tier
          : snapshot.tier ?? "lfm2.5";
      const badgeLabel =
        typeof msg.badgeLabel === "string" && msg.badgeLabel
          ? msg.badgeLabel
          : getModelBadgeLabel(readyTier, readyDevice);
      const shortName =
        readyTier === "qwen2.5"
          ? "Qwen2.5-0.5B"
          : readyTier === "smollm2"
            ? "SmolLM2-360M"
            : "LFM2.5-350M";
      updateSnapshot({
        status: "ready",
        phase: "ready",
        stage: "ready",
        stageLabel: getLocalStageLabel("ready"),
        progress: READY_PERCENT,
        device: readyDevice,
        tier: readyTier,
        model: typeof msg.model === "string" ? msg.model : snapshot.model,
        isGenerating: false,
        badgeLabel,
        notice: stripEmojis(
          String(
            msg.message ??
              `${shortName} active locally (${readyDevice === "wasm" ? "CPU WASM" : "WEBGPU"})`,
          ),
        ),
        errorMessage: null,
      });
      return;
    }

    if (msg.type === "load-error") {
      const formatted = formatLocalAiError(msg.detail || msg.message);
      failWorkerLoad(formatted);
      return;
    }

    if (msg.type === "stream") {
      const partialText = stripEmojis(typeof msg.text === "string" ? msg.text : "");
      if (!partialText || typeof msg.id !== "string") return;
      if (activeGenerationId === msg.id) {
        armGenerateWatchdog(msg.id, GENERATE_WATCHDOG_MS);
      }
      emitEvent({
        type: "stream",
        id: msg.id,
        text: partialText,
        device: msg.device === "webgpu" || msg.device === "wasm" ? msg.device : undefined,
        tier:
          msg.tier === "lfm2.5" || msg.tier === "smollm2" || msg.tier === "qwen2.5"
            ? msg.tier
            : undefined,
        model: typeof msg.model === "string" ? msg.model : undefined,
      });
      return;
    }

    if (msg.type === "result") {
      if (typeof msg.id !== "string") return;
      if (activeGenerationId === msg.id) {
        clearGenerateWatchdog();
        activeGenerationId = null;
        updateSnapshot({ isGenerating: false });
      }
      emitEvent({
        type: "result",
        id: msg.id,
        text: typeof msg.text === "string" ? msg.text : "",
        engine: msg.engine === "grounded" ? "grounded" : "slm",
        device: msg.device === "webgpu" || msg.device === "wasm" ? msg.device : undefined,
        tier:
          msg.tier === "lfm2.5" || msg.tier === "smollm2" || msg.tier === "qwen2.5"
            ? msg.tier
            : undefined,
        model: typeof msg.model === "string" ? msg.model : undefined,
      });
      return;
    }

    if (msg.type === "generate-error") {
      if (typeof msg.id !== "string") return;
      if (activeGenerationId === msg.id) {
        clearGenerateWatchdog();
        activeGenerationId = null;
        updateSnapshot({ isGenerating: false });
      }
      emitEvent({
        type: "generate-error",
        id: msg.id,
        message: stripEmojis(String(msg.message ?? "Local AI generation failed")),
      });
    }
  };

  worker.onerror = () => {
    if (worker !== workerInstance) return;
    if (activeGenerationId) {
      const failedGenId = activeGenerationId;
      clearGenerateWatchdog();
      activeGenerationId = null;
      terminateWorkerInstance();
      updateSnapshot({
        status: "idle",
        phase: "idle",
        stage: "idle",
        stageLabel: getLocalStageLabel("idle"),
        progress: 0,
        device: null,
        tier: null,
        model: null,
        isGenerating: false,
        badgeLabel: getModelBadgeLabel(null, null),
        notice: "Local AI worker encountered an error — continuing with instant grounded replies.",
      });
      emitEvent({
        type: "generate-error",
        id: failedGenId,
        message: "Local AI worker crashed.",
      });
      return;
    }
    triggerFallbackOrFail("Connection stalled — tap Retry");
  };

  worker.onmessageerror = () => {
    if (worker !== workerInstance) return;
    triggerFallbackOrFail("Connection stalled — tap Retry");
  };
}

/**
 * Tier 0 silent check for Chrome Built-in Prompt API (`LanguageModel`).
 * Runs zero downloads and instantly unlocks `LOCAL AI · BROWSER NATIVE` when available.
 */
export async function probeBrowserNativeAi(): Promise<boolean> {
  if (typeof window === "undefined" || nativeProbeStarted) {
    return nativeAvailableCached;
  }
  nativeProbeStarted = true;

  const hints = collectClientHints();
  const canToggleDesktopModel = canOfferDesktopModelToggle({
    hasWebGpu: false,
    maxBufferSize: 0,
    maxStorageBufferBindingSize: 0,
    deviceMemoryGb: hints.deviceMemoryGb,
    hardwareConcurrency: hints.hardwareConcurrency,
    isCoarsePointer: hints.isCoarsePointer,
    isMobileUserAgent: hints.isMobileUserAgent,
  });

  const api = getBrowserLanguageModelApi();
  if (!api) {
    updateSnapshot({ canToggleDesktopModel });
    return false;
  }

  try {
    const availability = await api.availability();
    if (availability === "available" || availability === "readily") {
      nativeAvailableCached = true;
      updateSnapshot({
        status: "ready",
        phase: "ready",
        stage: "ready",
        stageLabel: getLocalStageLabel("ready"),
        progress: READY_PERCENT,
        device: "native",
        tier: "native",
        model: "browser-native",
        nativeAiAvailable: true,
        canToggleDesktopModel,
        badgeLabel: getModelBadgeLabel("native", "native"),
        notice: "Zero-download Browser Native AI is ready.",
        errorMessage: null,
      });
      return true;
    }
  } catch {
    // Silently fall through to Tier 3 instant grounded mode.
  }

  updateSnapshot({ canToggleDesktopModel, nativeAiAvailable: false });
  return false;
}

export function getGemmaSnapshot(): GemmaWorkerSnapshot {
  return snapshot;
}

export function subscribeLokiBotSnapshot(listener: StoreListener): () => void {
  snapshotListeners.add(listener);
  return () => {
    snapshotListeners.delete(listener);
  };
}

export function isLokiBotBusy(): boolean {
  return snapshot.isBusy;
}

export function subscribeLokiBotBusy(listener: StoreListener): () => void {
  busyListeners.add(listener);
  return () => {
    busyListeners.delete(listener);
  };
}

export function subscribeGemmaEvents(listener: GemmaEventListener): () => void {
  eventListeners.add(listener);
  listener({ type: "snapshot", snapshot });
  return () => {
    eventListeners.delete(listener);
  };
}

export function setLocalModelChoice(choice: LocalModelChoice): void {
  if (snapshot.selectedModelChoice === choice) return;
  if (snapshot.status === "downloading") return;
  updateSnapshot({ selectedModelChoice: choice });
}

export function startGemmaDownload(overrideModel?: LocalModelChoice): void {
  if (typeof window === "undefined") return;
  if (snapshot.status === "downloading") return;
  if (snapshot.status === "ready" && snapshot.tier === "native") return;

  const chosenModel: LocalModelChoice = overrideModel ?? snapshot.selectedModelChoice;

  clearStallWatchdog();
  clearGenerateWatchdog();
  activeGenerationId = null;
  destroyNativeSession();
  terminateWorkerInstance();

  updateSnapshot({
    ...INITIAL_SNAPSHOT,
    status: "downloading",
    phase: "downloading",
    stage: "probing",
    stageLabel: getLocalStageLabel("probing"),
    progress: 0,
    selectedModelChoice: chosenModel,
    model: LFM25_MODEL_ID,
    canToggleDesktopModel: snapshot.canToggleDesktopModel,
    nativeAiAvailable: nativeAvailableCached,
    badgeLabel: getModelBadgeLabel(chosenModel, "wasm"),
    notice: `Preparing ${chosenModel === "qwen2.5" ? "Qwen2.5-0.5B" : "LFM2.5-350M"} in your browser...`,
    errorMessage: null,
  });

  startWorkerLoad("primary", chosenModel);
}

export function stopGemmaDownload(): void {
  clearStallWatchdog();
  clearGenerateWatchdog();
  activeGenerationId = null;
  terminateWorkerInstance();
  activeAttemptKind = "primary";
  updateSnapshot({
    ...INITIAL_SNAPSHOT,
    selectedModelChoice: snapshot.selectedModelChoice,
    canToggleDesktopModel: snapshot.canToggleDesktopModel,
    nativeAiAvailable: nativeAvailableCached,
  });
}

/**
 * Cleanly frees device memory (terminates Web Worker / destroys Browser Native session)
 * and drops back to zero-memory Tier 3 instant grounded mode.
 */
export function unloadLocalAi(): void {
  clearStallWatchdog();
  clearGenerateWatchdog();
  activeGenerationId = null;
  terminateWorkerInstance();
  destroyNativeSession();
  activeAttemptKind = "primary";
  updateSnapshot({
    ...INITIAL_SNAPSHOT,
    selectedModelChoice: snapshot.selectedModelChoice,
    canToggleDesktopModel: snapshot.canToggleDesktopModel,
    nativeAiAvailable: nativeAvailableCached,
    notice: "Local AI unloaded — memory freed. Instant grounded replies stay active.",
  });
}

async function generateWithBrowserNative(payload: GemmaGeneratePayload): Promise<void> {
  const api = getBrowserLanguageModelApi();
  const latestUserMsg =
    [...payload.history].reverse().find((m) => m.role === "user")?.content ?? "";
  const now = payload.nowIso ? new Date(payload.nowIso) : new Date();
  const { systemPrompt, retrieval } = buildFactCardSystemPrompt(latestUserMsg, now);

  if (retrieval.isOutOfScope) {
    if (activeGenerationId === payload.id) {
      clearGenerateWatchdog();
      activeGenerationId = null;
      updateSnapshot({ isGenerating: false });
    }
    emitEvent({
      type: "result",
      id: payload.id,
      text: "",
      engine: "grounded",
      device: "native",
      tier: "native",
      model: "browser-native",
    });
    return;
  }

  if (!api) {
    throw new Error("Browser Native AI unavailable.");
  }

  destroyNativeSession();
  const session = await api.create({
    initialPrompts: [{ role: "system", content: systemPrompt }],
  });
  nativeSession = session;

  const rawText = await session.prompt(latestUserMsg);
  if (activeGenerationId !== payload.id) return;

  clearGenerateWatchdog();
  activeGenerationId = null;
  updateSnapshot({ isGenerating: false });

  emitEvent({
    type: "result",
    id: payload.id,
    text: cleanSlmOutput(String(rawText ?? "")),
    engine: "slm",
    device: "native",
    tier: "native",
    model: "browser-native",
  });
}

export function generateWithGemma(payload: GemmaGeneratePayload): boolean {
  if (snapshot.status !== "ready") return false;

  if (snapshot.tier === "native") {
    activeGenerationId = payload.id;
    updateSnapshot({ isGenerating: true });
    armGenerateWatchdog(payload.id, GENERATE_WATCHDOG_MS);
    void generateWithBrowserNative(payload).catch(() => {
      if (activeGenerationId !== payload.id) return;
      clearGenerateWatchdog();
      activeGenerationId = null;
      updateSnapshot({ isGenerating: false });
      emitEvent({
        type: "generate-error",
        id: payload.id,
        message: "Browser Native AI generation failed.",
      });
    });
    return true;
  }

  if (!workerInstance) return false;
  try {
    activeGenerationId = payload.id;
    updateSnapshot({ isGenerating: true });
    armGenerateWatchdog(payload.id, FIRST_TOKEN_WATCHDOG_MS);
    workerInstance.postMessage({
      type: "generate",
      id: payload.id,
      welcomeText: payload.welcomeText,
      nowIso: payload.nowIso,
      history: payload.history,
    });
    return true;
  } catch {
    clearGenerateWatchdog();
    activeGenerationId = null;
    updateSnapshot({ isGenerating: false });
    return false;
  }
}
