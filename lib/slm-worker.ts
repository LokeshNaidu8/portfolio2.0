/// <reference lib="webworker" />

import { env, pipeline } from "@huggingface/transformers";
import { buildSystemPrompt } from "./lokeshProfile";

// Always fetch quantized ONNX weights from Hugging Face Hub in browser cache (zero server keys)
env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = "onnx-community/SmolLM2-360M-Instruct-ONNX";

type WorkerInMessage =
  | { type: "load" }
  | {
      type: "generate";
      id: string;
      history: Array<{ role: "user" | "assistant"; content: string }>;
    };

type TextGenPipe = (
  input: Array<{ role: string; content: string }>,
  options?: Record<string, unknown>,
) => Promise<Array<{ generated_text?: Array<{ role: string; content: string }> | string }>>;

let generator: TextGenPipe | null = null;
let loadingPromise: Promise<TextGenPipe> | null = null;
let activeDevice: "webgpu" | "wasm" = "wasm";

async function detectPreferredDevice(): Promise<"webgpu" | "wasm"> {
  try {
    const nav = self.navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (nav?.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return "webgpu";
    }
  } catch {
    // Fallback cleanly to WASM
  }
  return "wasm";
}

async function ensureModel(): Promise<TextGenPipe> {
  if (generator) return generator;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    activeDevice = await detectPreferredDevice();
    self.postMessage({
      type: "status",
      device: activeDevice,
      model: MODEL_ID,
      percent: 4,
      message: `Brewing Masala Chai while loading SmolLM2-360M (${activeDevice.toUpperCase()})...`,
    });

    const loadWithDevice = async (device: "webgpu" | "wasm") => {
      const pipe = await pipeline("text-generation", MODEL_ID, {
        device,
        dtype: "q4",
        progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
          if (typeof info.progress === "number") {
            self.postMessage({
              type: "progress",
              device,
              percent: Math.min(99, Math.max(5, Math.round(info.progress))),
              file: info.file ?? "",
              status: info.status ?? "downloading",
            });
          }
        },
      });
      return pipe as unknown as TextGenPipe;
    };

    try {
      generator = await loadWithDevice(activeDevice);
    } catch {
      // Automatic fallback from WebGPU to CPU/WASM
      activeDevice = "wasm";
      self.postMessage({
        type: "status",
        device: "wasm",
        model: MODEL_ID,
        percent: 12,
        message: "Switching to CPU/WASM backend for universal compatibility...",
      });
      generator = await loadWithDevice("wasm");
    }

    self.postMessage({
      type: "ready",
      device: activeDevice,
      model: MODEL_ID,
    });
    return generator;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}

self.addEventListener("message", async (event: MessageEvent<WorkerInMessage>) => {
  const data = event.data;

  if (data.type === "load") {
    try {
      await ensureModel();
    } catch (err) {
      self.postMessage({
        type: "load-error",
        message: err instanceof Error ? err.message : "Could not load local SLM weights.",
      });
    }
    return;
  }

  if (data.type === "generate") {
    try {
      const pipe = await ensureModel();
      const recentHistory = data.history.slice(-4);
      const messages = [
        { role: "system", content: buildSystemPrompt() },
        ...recentHistory,
      ];

      const output = await pipe(messages, {
        max_new_tokens: 130,
        temperature: 0.35,
        do_sample: true,
        top_p: 0.9,
      });

      const first = output?.[0]?.generated_text;
      let reply = "";
      if (Array.isArray(first)) {
        const lastMsg = first[first.length - 1];
        reply = typeof lastMsg?.content === "string" ? lastMsg.content.trim() : "";
      } else if (typeof first === "string") {
        reply = first.trim();
      }

      if (!reply) {
        throw new Error("Empty local SLM generation");
      }

      self.postMessage({
        type: "result",
        id: data.id,
        text: reply,
        device: activeDevice,
      });
    } catch (err) {
      self.postMessage({
        type: "generate-error",
        id: data.id,
        message: err instanceof Error ? err.message : "SLM generation failed",
      });
    }
  }
});
