import {
  COMPILE_END_PERCENT,
  COMPILE_START_PERCENT,
  COMPILE_WATCHDOG_MS,
  FETCH_MAX_PERCENT,
  GEMMA_MOBILE_MODEL_ID,
  READY_PERCENT,
  detectMobileUserAgent,
  getGemmaStageLabel,
  getModelBadgeLabel,
  type GemmaDeviceType,
  type GemmaLoadingStage,
  type GemmaModelPlanEntry,
  type GemmaModelTier,
} from "./gemma-pipeline";
import { stripEmojis } from "./lokiKnowledgeBase";

export type LokiBotStatus = "idle" | "downloading" | "ready" | "error";

export interface GemmaWorkerSnapshot {
  status: LokiBotStatus;
  phase: "idle" | "downloading" | "initializing" | "ready" | "error";
  stage: GemmaLoadingStage;
  stageLabel: string;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  device: GemmaDeviceType | null;
  tier: GemmaModelTier | null;
  model: string | null;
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
      device?: GemmaDeviceType;
      tier?: GemmaModelTier;
      model?: string;
    }
  | {
      type: "result";
      id: string;
      text: string;
      engine?: "grounded" | "slm";
      device?: GemmaDeviceType;
      tier?: GemmaModelTier;
      model?: string;
    }
  | { type: "generate-error"; id: string; message: string };

type GemmaEventListener = (event: GemmaSingletonEvent) => void;

export const INITIALIZATION_WATCHDOG_MS = COMPILE_WATCHDOG_MS;

const INITIAL_SNAPSHOT: GemmaWorkerSnapshot = {
  status: "idle",
  phase: "idle",
  stage: "idle",
  stageLabel: getGemmaStageLabel("idle"),
  progress: 0,
  loadedBytes: 0,
  totalBytes: 0,
  device: null,
  tier: null,
  model: null,
  badgeLabel: "GEMMA 3 · LOCAL AI",
  notice: "",
  errorMessage: null,
  fallbackAttempted: false,
};

let workerInstance: Worker | null = null;
let snapshot: GemmaWorkerSnapshot = { ...INITIAL_SNAPSHOT };
let compileWatchdogTimer: number | null = null;
let activeAttemptKind: "auto" | "mobile-auto" | "mobile-wasm" = "auto";
const listeners = new Set<GemmaEventListener>();

function collectClientHints() {
  if (typeof window === "undefined") {
    return { deviceMemoryGb: null, isCoarsePointer: false, isMobileUserAgent: false };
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
  const isMobileUserAgent = detectMobileUserAgent(nav.userAgent);
  return { deviceMemoryGb, isCoarsePointer, isMobileUserAgent };
}

function clearWatchdog(): void {
  if (compileWatchdogTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(compileWatchdogTimer);
  }
  compileWatchdogTimer = null;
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

function emit(event: GemmaSingletonEvent): void {
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Never let a single subscriber interrupt the singleton worker stream.
    }
  }
}

function updateSnapshot(patch: Partial<GemmaWorkerSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  emit({ type: "snapshot", snapshot });
}

function derivePhase(stage: GemmaLoadingStage): GemmaWorkerSnapshot["phase"] {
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

function startWorkerLoad(kind: "auto" | "mobile-auto" | "mobile-wasm"): void {
  activeAttemptKind = kind;
  const hints = collectClientHints();

  const worker = createFreshWorker();
  if (!worker) {
    failWorkerLoad("Web Worker unavailable on this browser — running instant grounded chat.");
    return;
  }

  try {
    if (kind === "mobile-wasm") {
      const wasmFallbackEntry: GemmaModelPlanEntry = {
        modelId: GEMMA_MOBILE_MODEL_ID,
        tier: "270m",
        device: "wasm",
        dtype: "q4",
        badgeLabel: "GEMMA 3 270M IT · MOBILE AI",
        shortLabel: "Gemma 3 270M IT",
      };
      worker.postMessage({
        type: "load",
        hints,
        preferredPlanEntry: wasmFallbackEntry,
      });
      return;
    }

    worker.postMessage({
      type: "load",
      hints,
      forceMobileTier: kind === "mobile-auto",
    });
  } catch {
    failWorkerLoad("Browser blocked local model loading — running instant grounded chat.");
  }
}

function triggerFallbackOrFail(reason: string): void {
  clearWatchdog();
  terminateWorkerInstance();

  if (activeAttemptKind === "auto" && snapshot.tier !== "270m") {
    updateSnapshot({
      status: "downloading",
      phase: "downloading",
      stage: "probing",
      stageLabel: "Switching to Gemma 3 270M IT",
      progress: 4,
      loadedBytes: 0,
      totalBytes: 0,
      tier: "270m",
      model: GEMMA_MOBILE_MODEL_ID,
      badgeLabel: "GEMMA 3 270M IT · MOBILE AI",
      notice: "Desktop 1B timed out — switching to lighter Gemma 3 270M IT...",
      errorMessage: null,
      fallbackAttempted: true,
    });
    startWorkerLoad("mobile-auto");
    return;
  }

  if (activeAttemptKind === "mobile-auto" && snapshot.device === "webgpu") {
    updateSnapshot({
      status: "downloading",
      phase: "downloading",
      stage: "probing",
      stageLabel: "Switching to WASM fallback",
      progress: 4,
      loadedBytes: 0,
      totalBytes: 0,
      device: "wasm",
      tier: "270m",
      model: GEMMA_MOBILE_MODEL_ID,
      badgeLabel: "GEMMA 3 270M IT · MOBILE AI",
      notice: "WebGPU compilation stalled — switching to safe WASM runtime...",
      errorMessage: null,
      fallbackAttempted: true,
    });
    startWorkerLoad("mobile-wasm");
    return;
  }

  failWorkerLoad(reason);
}

function armCompileWatchdog(): void {
  if (typeof window === "undefined") return;
  clearWatchdog();
  compileWatchdogTimer = window.setTimeout(() => {
    if (snapshot.status !== "downloading") return;
    if (snapshot.stage !== "compiling" && snapshot.stage !== "warmup") return;
    triggerFallbackOrFail(
      "Local runtime compilation timed out on this device. Retry Gemma Download or continue using instant grounded chat.",
    );
  }, COMPILE_WATCHDOG_MS);
}

function failWorkerLoad(rawMessage: string): void {
  clearWatchdog();
  terminateWorkerInstance();
  const cleanMsg = stripEmojis(
    rawMessage ||
      "Local Gemma model unavailable on this device — continuing with instant grounded knowledge mode.",
  );
  updateSnapshot({
    status: "error",
    phase: "error",
    stage: "error",
    stageLabel: getGemmaStageLabel("error"),
    notice: cleanMsg,
    errorMessage: cleanMsg,
  });
}

function attachWorkerHandlers(worker: Worker): void {
  worker.onmessage = (event: MessageEvent) => {
    if (worker !== workerInstance) return;
    const msg = event.data;
    if (!msg || typeof msg !== "object") return;

    if (msg.type === "probe-result") {
      const selected = msg.selected as GemmaModelPlanEntry | undefined;
      if (selected) {
        updateSnapshot({
          tier: selected.tier,
          device: selected.device,
          model: selected.modelId,
          badgeLabel: selected.badgeLabel,
        });
      }
      return;
    }

    if (msg.type === "stage") {
      const nextStage = (msg.stage as GemmaLoadingStage) || "fetching";
      const nextTier: GemmaModelTier | null =
        msg.tier === "1b" || msg.tier === "270m" ? msg.tier : snapshot.tier;
      const nextDevice: GemmaDeviceType | null =
        msg.device === "webgpu" || msg.device === "wasm" ? msg.device : snapshot.device;
      const nextPctRaw =
        typeof msg.percent === "number" && Number.isFinite(msg.percent)
          ? Math.round(msg.percent)
          : snapshot.progress;
      const ceiling =
        nextStage === "warmup"
          ? 99
          : nextStage === "compiling"
            ? COMPILE_END_PERCENT
            : nextStage === "tokenizer"
              ? 92
              : FETCH_MAX_PERCENT;
      const nextPct = Math.min(ceiling, Math.max(snapshot.progress, nextPctRaw));
      const badgeLabel =
        typeof msg.badgeLabel === "string" && msg.badgeLabel
          ? msg.badgeLabel
          : getModelBadgeLabel(nextTier, nextDevice);

      updateSnapshot({
        status: "downloading",
        phase: derivePhase(nextStage),
        stage: nextStage,
        stageLabel: getGemmaStageLabel(nextStage),
        progress: nextPct,
        loadedBytes:
          typeof msg.loadedBytes === "number" && Number.isFinite(msg.loadedBytes)
            ? msg.loadedBytes
            : snapshot.loadedBytes,
        totalBytes:
          typeof msg.totalBytes === "number" && Number.isFinite(msg.totalBytes)
            ? msg.totalBytes
            : snapshot.totalBytes,
        device: nextDevice,
        tier: nextTier,
        model: typeof msg.model === "string" ? msg.model : snapshot.model,
        badgeLabel,
        notice: stripEmojis(String(msg.message ?? snapshot.notice)),
        errorMessage: null,
      });

      if (nextStage === "compiling" || nextStage === "warmup") {
        armCompileWatchdog();
      } else {
        clearWatchdog();
      }
      return;
    }

    if (msg.type === "progress") {
      const nextStage: GemmaLoadingStage =
        msg.stage === "compiling" ? "compiling" : snapshot.stage === "compiling" ? "compiling" : "fetching";
      const nextTier: GemmaModelTier | null =
        msg.tier === "1b" || msg.tier === "270m" ? msg.tier : snapshot.tier;
      const nextDevice: GemmaDeviceType | null =
        msg.device === "webgpu" || msg.device === "wasm" ? msg.device : snapshot.device;
      const ceiling = nextStage === "compiling" ? COMPILE_START_PERCENT : FETCH_MAX_PERCENT;
      const reportedPct =
        typeof msg.percent === "number" && Number.isFinite(msg.percent)
          ? Math.round(msg.percent)
          : snapshot.progress;
      const nextPct = Math.min(ceiling, Math.max(snapshot.progress, reportedPct));

      updateSnapshot({
        status: "downloading",
        phase: derivePhase(nextStage),
        stage: nextStage,
        stageLabel: getGemmaStageLabel(nextStage),
        progress: nextPct,
        loadedBytes:
          typeof msg.loadedBytes === "number" && Number.isFinite(msg.loadedBytes)
            ? msg.loadedBytes
            : snapshot.loadedBytes,
        totalBytes:
          typeof msg.totalBytes === "number" && Number.isFinite(msg.totalBytes)
            ? msg.totalBytes
            : snapshot.totalBytes,
        device: nextDevice,
        tier: nextTier,
        model: typeof msg.model === "string" ? msg.model : snapshot.model,
        badgeLabel:
          typeof msg.badgeLabel === "string" && msg.badgeLabel
            ? msg.badgeLabel
            : snapshot.badgeLabel,
        errorMessage: null,
      });

      if (nextStage === "compiling") {
        armCompileWatchdog();
      }
      return;
    }

    if (msg.type === "ready") {
      clearWatchdog();
      const readyDevice: GemmaDeviceType =
        msg.device === "webgpu" || msg.device === "wasm" ? msg.device : snapshot.device ?? "wasm";
      const readyTier: GemmaModelTier =
        msg.tier === "1b" || msg.tier === "270m" ? msg.tier : snapshot.tier ?? "270m";
      const badgeLabel =
        typeof msg.badgeLabel === "string" && msg.badgeLabel
          ? msg.badgeLabel
          : getModelBadgeLabel(readyTier, readyDevice);
      updateSnapshot({
        status: "ready",
        phase: "ready",
        stage: "ready",
        stageLabel: getGemmaStageLabel("ready"),
        progress: READY_PERCENT,
        device: readyDevice,
        tier: readyTier,
        model: typeof msg.model === "string" ? msg.model : snapshot.model,
        badgeLabel,
        notice: stripEmojis(
          String(
            msg.message ??
              `${readyTier === "1b" ? "Gemma 3 1B IT" : "Gemma 3 270M IT"} active locally (${readyDevice.toUpperCase()})`,
          ),
        ),
        errorMessage: null,
      });
      return;
    }

    if (msg.type === "load-error") {
      triggerFallbackOrFail(
        String(
          msg.message ??
            "Local Gemma download unavailable on this device — continuing with instant grounded chat.",
        ),
      );
      return;
    }

    if (msg.type === "stream") {
      const partialText = stripEmojis(typeof msg.text === "string" ? msg.text : "");
      if (!partialText || typeof msg.id !== "string") return;
      emit({
        type: "stream",
        id: msg.id,
        text: partialText,
        device: msg.device === "webgpu" || msg.device === "wasm" ? msg.device : undefined,
        tier: msg.tier === "1b" || msg.tier === "270m" ? msg.tier : undefined,
        model: typeof msg.model === "string" ? msg.model : undefined,
      });
      return;
    }

    if (msg.type === "result") {
      if (typeof msg.id !== "string") return;
      emit({
        type: "result",
        id: msg.id,
        text: typeof msg.text === "string" ? msg.text : "",
        engine: msg.engine === "grounded" ? "grounded" : "slm",
        device: msg.device === "webgpu" || msg.device === "wasm" ? msg.device : undefined,
        tier: msg.tier === "1b" || msg.tier === "270m" ? msg.tier : undefined,
        model: typeof msg.model === "string" ? msg.model : undefined,
      });
      return;
    }

    if (msg.type === "generate-error") {
      if (typeof msg.id !== "string") return;
      emit({
        type: "generate-error",
        id: msg.id,
        message: stripEmojis(String(msg.message ?? "Gemma generation failed")),
      });
    }
  };

  worker.onerror = () => {
    if (worker !== workerInstance) return;
    triggerFallbackOrFail(
      "Web Worker crashed or was blocked — continuing with instant grounded knowledge mode.",
    );
  };

  worker.onmessageerror = () => {
    if (worker !== workerInstance) return;
    triggerFallbackOrFail(
      "Worker message error occurred — continuing with instant grounded knowledge mode.",
    );
  };
}

export function getGemmaSnapshot(): GemmaWorkerSnapshot {
  return snapshot;
}

export function subscribeGemmaEvents(listener: GemmaEventListener): () => void {
  listeners.add(listener);
  listener({ type: "snapshot", snapshot });
  return () => {
    listeners.delete(listener);
  };
}

export function startGemmaDownload(): void {
  if (typeof window === "undefined") return;
  if (snapshot.status === "downloading" || snapshot.status === "ready") return;

  clearWatchdog();
  terminateWorkerInstance();

  updateSnapshot({
    ...INITIAL_SNAPSHOT,
    status: "downloading",
    phase: "downloading",
    stage: "probing",
    stageLabel: getGemmaStageLabel("probing"),
    progress: 1,
    notice: "Checking device hardware and WebGPU limits...",
    errorMessage: null,
  });

  startWorkerLoad("auto");
}

export function stopGemmaDownload(): void {
  clearWatchdog();
  terminateWorkerInstance();
  activeAttemptKind = "auto";
  updateSnapshot({ ...INITIAL_SNAPSHOT });
}

export function generateWithGemma(payload: GemmaGeneratePayload): boolean {
  if (snapshot.status !== "ready" || !workerInstance) return false;
  try {
    workerInstance.postMessage({
      type: "generate",
      id: payload.id,
      welcomeText: payload.welcomeText,
      nowIso: payload.nowIso,
      history: payload.history,
    });
    return true;
  } catch {
    return false;
  }
}
