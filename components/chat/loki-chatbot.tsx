"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TransitionLink } from "@/components/transition/transition-link";
import { ResumeDownloadLink } from "@/components/ui/resume-download-link";
import { Progress } from "@heroui/react";
import {
  Bot,
  Coffee,
  Cpu,
  Download,
  FileText,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { CHAT_STARTER_PROMPTS } from "@/lib/lokeshProfile";
import { generateGroundedReply } from "@/lib/chat-fallback";
import {
  sanitizeChatHistoryForSlm,
  validateOrRepairSlmReply,
} from "@/lib/lokibot-engine";
import { triggerHaptic } from "@/lib/haptics";
import { SITE } from "@/lib/site";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: "grounded" | "slm";
  includeResumeCard?: boolean;
  includeChaiLink?: boolean;
};

type SlmState = "idle" | "loading" | "ready" | "error";

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "welcome",
    role: "assistant",
    engine: "grounded",
    content:
      "Namaste! I'm LokiBot — Lokesh Naidu's 100% client-side AI sidekick (zero API keys, zero server costs, and strictly allergic to hallucinations). Ask me about his Python & AWS Kinesis/SQS stack, his 5-year career, his hobbies, or hit \"Drop the resume!\"",
  },
];

const LOADING_QUIPS = [
  "Steeping fresh Masala Chai while downloading SmolLM2-360M weights...",
  "Warming up WebGPU / WASM tensors right inside your browser...",
  "Double-checking zero hallucinations against Lokesh's profile JSON...",
  "Almost ready — faster than waiting for a Mumbai local train!",
];

export function LokiChatbot() {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [slmState, setSlmState] = useState<SlmState>("idle");
  const [slmProgress, setSlmProgress] = useState(0);
  const [slmDevice, setSlmDevice] = useState<"webgpu" | "wasm" | null>(null);
  const [slmNotice, setSlmNotice] = useState("");

  const workerRef = useRef<Worker | null>(null);
  const pendingFallbackRef = useRef<
    Map<string, { prompt: string; previousReplies: string[] }>
  >(new Map());
  const listRef = useRef<HTMLDivElement>(null);

  // Auto-scroll chat feed cleanly inside its own container
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isTyping]);

  // Clean up Web Worker on unmount
  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const initLocalSlm = () => {
    if (slmState === "loading" || slmState === "ready") return;
    triggerHaptic("micro");
    setSlmState("loading");
    setSlmProgress(6);
    setSlmNotice(LOADING_QUIPS[0]);

    try {
      const worker = new Worker(new URL("../../lib/slm-worker.ts", import.meta.url), {
        type: "module",
      });
      workerRef.current = worker;

      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data;
        if (msg.type === "status") {
          setSlmProgress(msg.percent ?? 8);
          setSlmDevice(msg.device ?? null);
          setSlmNotice(msg.message ?? LOADING_QUIPS[1]);
        } else if (msg.type === "progress") {
          const pct = Number(msg.percent ?? 10);
          setSlmProgress(pct);
          setSlmDevice(msg.device ?? null);
          const quipIdx = Math.min(LOADING_QUIPS.length - 1, Math.floor(pct / 26));
          setSlmNotice(LOADING_QUIPS[quipIdx]);
        } else if (msg.type === "ready") {
          setSlmState("ready");
          setSlmProgress(100);
          setSlmDevice(msg.device ?? "wasm");
          setSlmNotice(`SmolLM2-360M active locally (${String(msg.device ?? "wasm").toUpperCase()})`);
        } else if (msg.type === "load-error") {
          setSlmState("error");
          setSlmNotice("Local SLM download unavailable here — staying on instant grounded mode!");
        } else if (msg.type === "result") {
          const pending = pendingFallbackRef.current.get(msg.id);
          pendingFallbackRef.current.delete(msg.id);
          const rawPrompt = pending?.prompt ?? "";
          const previousReplies = pending?.previousReplies ?? [];
          const verified = validateOrRepairSlmReply({
            rawReply: typeof msg.text === "string" ? msg.text : "",
            userPrompt: rawPrompt,
            previousAssistantReplies: previousReplies,
            welcomeText: INITIAL_MESSAGES[0].content,
          });
          setIsTyping(false);
          triggerHaptic("micro");
          setMessages((prev) => [
            ...prev,
            {
              id: msg.id,
              role: "assistant",
              content: verified.text,
              engine: msg.engine === "grounded" ? "grounded" : verified.engine,
              includeResumeCard: verified.includeResumeCard,
              includeChaiLink: verified.includeChaiLink,
            },
          ]);
        } else if (msg.type === "generate-error") {
          const pending = pendingFallbackRef.current.get(msg.id);
          pendingFallbackRef.current.delete(msg.id);
          const rawPrompt = pending?.prompt ?? "";
          const previousReplies = pending?.previousReplies ?? [];
          const fallback = generateGroundedReply(rawPrompt, { previousReplies });
          setIsTyping(false);
          triggerHaptic("micro");
          setMessages((prev) => [
            ...prev,
            {
              id: msg.id,
              role: "assistant",
              content: fallback.text,
              engine: "grounded",
              includeResumeCard: fallback.includeResumeCard,
              includeChaiLink: fallback.includeChaiLink,
            },
          ]);
        }
      };

      worker.onerror = () => {
        setSlmState("error");
        setSlmNotice("Web Worker unavailable on this browser — instant grounded mode is active!");
      };

      worker.postMessage({ type: "load" });
    } catch {
      setSlmState("error");
      setSlmNotice("Browser blocked local weights — instant grounded mode is active!");
    }
  };

  const sendMessage = (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isTyping) return;

    triggerHaptic("nav");
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setIsTyping(true);

    const replyId = `a-${Date.now() + 1}`;
    const previousReplies = messages
      .filter((m) => m.role === "assistant" && m.id !== "welcome")
      .map((m) => m.content);

    // If the open-source browser SLM is loaded and ready, run inference inside the Web Worker!
    if (slmState === "ready" && workerRef.current) {
      pendingFallbackRef.current.set(replyId, { prompt: trimmed, previousReplies });
      const cleanHistory = sanitizeChatHistoryForSlm(
        nextHistory,
        INITIAL_MESSAGES[0].content,
        4,
      );
      workerRef.current.postMessage({
        type: "generate",
        id: replyId,
        welcomeText: INITIAL_MESSAGES[0].content,
        history: cleanHistory,
      });
      return;
    }

    // Instant grounded responder while SLM is idle/loading (short natural typing beat)
    window.setTimeout(() => {
      const grounded = generateGroundedReply(trimmed, { previousReplies });
      setIsTyping(false);
      triggerHaptic("micro");
      setMessages((prev) => [
        ...prev,
        {
          id: replyId,
          role: "assistant",
          content: grounded.text,
          engine: "grounded",
          includeResumeCard: grounded.includeResumeCard,
          includeChaiLink: grounded.includeChaiLink,
        },
      ]);
    }, 360);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_28px_64px_-28px_rgba(15,23,42,0.22)]">
      {/* Chat App Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-gradient-to-r from-accent/12 via-surface to-accent-2/12 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-ink shadow-md shadow-accent/25">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold tracking-tight text-ink">LokiBot</h2>
              <span className="rounded-md bg-accent/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent-text">
                {slmState === "ready"
                  ? `SmolLM2-360M · ${slmDevice?.toUpperCase() ?? "LOCAL"}`
                  : "100% Client-Side AI"}
              </span>
            </div>
            <p className="text-xs text-muted">
              Grounded strictly in Lokesh Naidu&apos;s profile · Zero API keys
            </p>
          </div>
        </div>

        {/* Header Actions: Load Local SLM + Prominent Download Resume PDF */}
        <div className="flex flex-wrap items-center gap-2.5">
          {slmState !== "ready" && (
            <button
              type="button"
              onClick={initLocalSlm}
              disabled={slmState === "loading"}
              className="tactile-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-bg px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:border-accent hover:text-accent-text disabled:opacity-60"
            >
              <Cpu className="h-3.5 w-3.5 text-accent-text" />
              <span>{slmState === "loading" ? `Loading ${slmProgress}%` : "Load Browser SLM"}</span>
            </button>
          )}

          <ResumeDownloadLink
            filename={SITE.resumeDownloadName}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-accent px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-ink shadow-md shadow-accent/25 transition-transform hover:-translate-y-0.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Resume (PDF)</span>
          </ResumeDownloadLink>
        </div>
      </div>

      {/* Fun Model Loading Progress Bar when Local SLM is downloading */}
      <AnimatePresence>
        {(slmState === "loading" || slmNotice) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-line bg-bg/70 px-5 py-3 sm:px-6"
          >
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="flex items-center gap-2 font-medium text-ink">
                <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                <span>{slmNotice}</span>
              </span>
              {slmState === "loading" && (
                <span className="font-mono text-[11px] font-semibold text-accent-text">
                  {slmProgress}%
                </span>
              )}
            </div>
            {slmState === "loading" && (
              <Progress
                aria-label="Local SmolLM2 model loading progress"
                value={slmProgress}
                size="sm"
                color="primary"
                className="mt-2"
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Chat Viewport */}
      <div
        ref={listRef}
        data-scroll-prevent
        data-testid="loki-chat-feed"
        className="h-[420px] space-y-4 overflow-y-auto bg-bg/40 p-5 sm:h-[460px] sm:p-6"
      >
        <AnimatePresence initial={false}>
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    isUser
                      ? "bg-accent-2 text-white"
                      : "border border-line bg-surface text-accent-text"
                  }`}
                >
                  {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                </div>

                <div
                  className={`max-w-[82%] space-y-3 rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[75%] ${
                    isUser
                      ? "rounded-tr-sm bg-accent text-accent-ink shadow-md shadow-accent/20"
                      : "rounded-tl-sm border border-line bg-surface text-ink shadow-sm"
                  }`}
                >
                  <p>{msg.content}</p>

                  {/* Inline Resume Download Card */}
                  {msg.includeResumeCard && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/10 p-3">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-accent-text" />
                        <div>
                          <p className="text-xs font-semibold text-ink">Lokesh_Naidu_Resume.pdf</p>
                          <p className="text-[11px] text-muted">5 Years · Python, AWS Kinesis/SQS, Django</p>
                        </div>
                      </div>
                      <ResumeDownloadLink
                        filename={SITE.resumeDownloadName}
                        className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent-ink"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download</span>
                      </ResumeDownloadLink>
                    </div>
                  )}

                  {/* Inline 3D Chai Tapri Shortcut */}
                  {msg.includeChaiLink && (
                    <div>
                      <TransitionLink
                        href="/chai"
                        className="tactile-press inline-flex items-center gap-1.5 rounded-full bg-accent-2/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold text-ink transition-colors hover:bg-accent-2/25"
                      >
                        <Coffee className="h-3.5 w-3.5 text-accent-text" />
                        <span>Visit the 3D Chai Tapri →</span>
                      </TransitionLink>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {/* Animated Typing Indicator */}
        {isTyping && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-accent-text">
              <Bot className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-line bg-surface px-4 py-3">
              {[0, 1, 2].map((dot) => (
                <motion.span
                  key={dot}
                  animate={{ y: [0, -4, 0] }}
                  transition={{
                    duration: 0.65,
                    repeat: Infinity,
                    delay: dot * 0.14,
                    ease: "easeInOut",
                  }}
                  className="h-2 w-2 rounded-full bg-accent"
                />
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* Starter Prompt Chips */}
      <div className="border-t border-line bg-surface/90 px-5 pt-3.5 pb-2 sm:px-6">
        <div className="flex flex-wrap gap-2">
          {CHAT_STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              disabled={isTyping}
              className="tactile-press whitespace-nowrap rounded-full border border-line bg-bg px-3.5 py-1.5 text-xs font-medium text-ink transition-all hover:-translate-y-0.5 hover:border-accent hover:text-accent-text disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Message Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-3 border-t border-line bg-surface px-5 py-4 sm:px-6"
      >
        <label htmlFor="lokibot-input" className="sr-only">
          Ask LokiBot about Lokesh Naidu
        </label>
        <input
          id="lokibot-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about Lokesh's AWS Kinesis/SQS stack, hobbies, favorite chai, or type 'Drop the resume!'"
          className="h-11 flex-1 rounded-full border border-line bg-bg px-4 text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-accent"
        />
        <button
          type="submit"
          disabled={!input.trim() || isTyping}
          aria-label="Send message to LokiBot"
          className="tactile-press inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink shadow-md shadow-accent/25 transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
