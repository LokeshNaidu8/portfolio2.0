/// <reference lib="webworker" />

import { env, pipeline } from "@huggingface/transformers";
import {
  buildFocusedSlmSystemPrompt,
  cleanSlmOutput,
  sanitizeChatHistoryForSlm,
  validateOrRepairSlmReply,
} from "./lokibot-engine";

// Always fetch quantized ONNX weights from Hugging Face Hub in browser cache (zero server keys)
env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL_ID = "onnx-community/SmolLM2-360M-Instruct-ONNX";

type WorkerInMessage =
  | { type: "load" }
  | {
      type: "generate";
      id: string;
      welcomeText?: string;
      history: Array<{ id?: string; role: "user" | "assistant"; content: string }>;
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
      const sanitizedHistory = sanitizeChatHistoryForSlm(data.history, data.welcomeText, 4);
      const latestUserMsg =
        [...sanitizedHistory].reverse().find((m) => m.role === "user")?.content ??
        data.history[data.history.length - 1]?.content ??
        "";

      const previousAssistantReplies = sanitizedHistory
        .filter((m) => m.role === "assistant")
        .map((m) => m.content);

      const messages = [
        { role: "system", content: buildFocusedSlmSystemPrompt(latestUserMsg) },
        ...(sanitizedHistory.length > 0
          ? sanitizedHistory
          : [{ role: "user" as const, content: latestUserMsg }]),
      ];

      const output = await pipe(messages, {
        max_new_tokens: 140,
        temperature: 0.45,
        do_sample: true,
        top_p: 0.9,
        repetition_penalty: 1.18,
        return_full_text: false,
      });

      const first = output?.[0]?.generated_text;
      let rawReply = "";
      if (Array.isArray(first)) {
        const lastMsg = first[first.length - 1];
        if (lastMsg?.role === "assistant" && typeof lastMsg?.content === "string") {
          rawReply = lastMsg.content;
        }
      } else if (typeof first === "string") {
        rawReply = first;
      }

      const validated = validateOrRepairSlmReply({
        rawReply: cleanSlmOutput(rawReply),
        userPrompt: latestUserMsg,
        previousAssistantReplies,
        welcomeText: data.welcomeText,
      });

      self.postMessage({
        type: "result",
        id: data.id,
        text: validated.text,
        engine: validated.engine,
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
