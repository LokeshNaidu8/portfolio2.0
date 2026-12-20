"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TransitionLink } from "@/components/transition/transition-link";
import { ResumeDownloadLink } from "@/components/ui/resume-download-link";
import { useLokiBot } from "@/components/chat/lokibot-provider";
import { GemmaDownloadVisualizer } from "@/components/chat/gemma-download-visualizer";
import { LokiBotMascot, type LokiBotMascotMode } from "@/components/LokiBotMascot";
import {
  Coffee,
  Cpu,
  Download,
  FileText,
  Mail,
  Phone,
  Power,
  Send,
  Square,
  User,
} from "lucide-react";
import { CHAT_STARTER_PROMPTS } from "@/lib/lokeshProfile";
import { formatByteProgressReadout } from "@/lib/gemma-pipeline";
import {
  DOWNLOAD_ROTATING_MESSAGES,
  ROTATING_MESSAGE_INTERVAL_MS,
  getNextRotatingMessageIndex,
} from "@/lib/lokibot-engine";
import { SITE } from "@/lib/site";

export function LokiChatbot() {
  const {
    status,
    stage,
    stageLabel,
    progress,
    loadedBytes,
    totalBytes,
    tier,
    selectedModelChoice,
    canToggleDesktopModel,
    badgeLabel,
    notice,
    chatMessages,
    isTyping,
    lastReplyAt,
    startDownload,
    stopDownload,
    unloadAi,
    setModelChoice,
    sendMessage,
  } = useLokiBot();

  const [input, setInput] = useState("");
  const [inputFocused, setInputFocused] = useState(false);
  const [guidanceIndex, setGuidanceIndex] = useState(0);
  const [showReadyWave, setShowReadyWave] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const prevStatusRef = useRef(status);

  const isDownloading = status === "downloading";
  const isReady = status === "ready";
  const roundedProgress = Math.round(Math.min(100, Math.max(0, progress)));
  const mbReadout = formatByteProgressReadout(loadedBytes, totalBytes);
  const isStreamingReply = chatMessages.some((m) => m.isStreaming);

  const mascotMode: LokiBotMascotMode = isDownloading
    ? "downloading"
    : isTyping || isStreamingReply
      ? "thinking"
      : isReady
        ? "ready"
        : "idle";

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = status;
    if (status === "ready" && prev === "downloading") {
      setShowReadyWave(true);
      const t = window.setTimeout(() => setShowReadyWave(false), 3200);
      return () => window.clearTimeout(t);
    }
    if (status === "idle" || status === "error") {
      setShowReadyWave(false);
    }
  }, [status]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chatMessages, isTyping]);

  useEffect(() => {
    if (!isDownloading) {
      setGuidanceIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setGuidanceIndex((prev) =>
        getNextRotatingMessageIndex(prev, DOWNLOAD_ROTATING_MESSAGES.length),
      );
    }, ROTATING_MESSAGE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isDownloading]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isTyping) return;
    setInput("");
    sendMessage(trimmed);
  };

  const statusBadgeText = isReady
    ? badgeLabel
    : isDownloading
      ? badgeLabel
      : "INSTANT GROUNDED";

  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_28px_64px_-28px_rgba(15,23,42,0.22)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-gradient-to-r from-accent/12 via-surface to-accent-2/12 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3.5">
          <LokiBotMascot
            mode={mascotMode}
            progress={roundedProgress}
            inputFocused={inputFocused}
            lastReplyAt={lastReplyAt}
            size="lg"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold tracking-tight text-ink">Tesseract</h2>
              {isReady ? (
                <span
                  data-testid="gemma-ready-badge"
                  className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent-text"
                >
                  <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none">
                    <path d="M3.25 8.5L6.5 11.75L12.75 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>{statusBadgeText}</span>
                </span>
              ) : (
                <span
                  data-testid="gemma-tier-label"
                  className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent-text"
                >
                  {statusBadgeText}
                </span>
              )}
            </div>
            <p className="text-xs text-muted">
              100% Client-Side Browser LLM · Runs directly on your device with zero backend server or API keys.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canToggleDesktopModel && !isDownloading && !isReady && (
            <div
              role="group"
              aria-label="Choose local AI model"
              data-testid="desktop-model-toggle"
              className="inline-flex items-center rounded-full border border-line bg-bg p-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em]"
            >
              <button
                type="button"
                onClick={() => setModelChoice("lfm2.5")}
                aria-pressed={selectedModelChoice === "lfm2.5"}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  selectedModelChoice === "lfm2.5"
                    ? "bg-accent text-accent-ink"
                    : "text-muted hover:text-ink"
                }`}
              >
                LFM2.5-350M
              </button>
              <button
                type="button"
                onClick={() => setModelChoice("qwen2.5")}
                aria-pressed={selectedModelChoice === "qwen2.5"}
                className={`rounded-full px-2.5 py-1 transition-colors ${
                  selectedModelChoice === "qwen2.5"
                    ? "bg-accent text-accent-ink"
                    : "text-muted hover:text-ink"
                }`}
              >
                Qwen2.5-0.5B
              </button>
            </div>
          )}

          {isReady ? (
            <button
              type="button"
              onClick={unloadAi}
              data-testid="unload-ai-btn"
              className="tactile-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-bg px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:border-accent hover:text-accent-text"
            >
              <Power className="h-3.5 w-3.5 text-accent-text" />
              <span>Unload AI</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={startDownload}
              disabled={isDownloading}
              data-testid="load-gemma-btn"
              className="tactile-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-bg px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:border-accent hover:text-accent-text disabled:opacity-65"
            >
              <Cpu className="h-3.5 w-3.5 text-accent-text" />
              <span className="tabular-nums">
                {isDownloading
                  ? `${stageLabel} ${roundedProgress}%`
                  : status === "error"
                    ? "Retry Local AI"
                    : "Enable Local AI"}
              </span>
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

      <AnimatePresence>
        {(isDownloading || showReadyWave || notice) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-line bg-bg/70 px-5 py-3.5 sm:px-6"
          >
            {isDownloading || showReadyWave ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <GemmaDownloadVisualizer
                  progress={showReadyWave ? 100 : roundedProgress}
                  isReady={showReadyWave}
                  isDownloading={isDownloading}
                />

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-0.5">
                      <span
                        data-testid="gemma-stage-label"
                        className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-accent-text"
                      >
                        {showReadyWave ? (
                          <>
                            <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
                              <path d="M3.25 8.5L6.5 11.75L12.75 4.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            <span>Local AI Ready</span>
                          </>
                        ) : (
                          stageLabel
                        )}
                      </span>
                      {isDownloading && mbReadout && (
                        <span
                          data-testid="gemma-mb-readout"
                          className="font-mono text-[11px] tabular-nums text-muted"
                        >
                          {mbReadout}
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        data-testid="loki-download-percent"
                        className="font-mono text-xs font-bold tabular-nums text-accent-text"
                      >
                        {showReadyWave ? 100 : roundedProgress}%
                      </span>
                      {isDownloading && (
                        <button
                          type="button"
                          onClick={stopDownload}
                          data-testid="stop-gemma-btn"
                          className="tactile-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-ink transition-colors hover:border-accent hover:text-accent-text"
                        >
                          <Square className="h-2.5 w-2.5 fill-current" />
                          <span>Stop Download</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div
                    role="progressbar"
                    aria-label="Local AI browser download progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={showReadyWave ? 100 : roundedProgress}
                    className="relative h-2 w-full overflow-hidden rounded-full bg-accent/15"
                  >
                    <motion.div
                      initial={false}
                      animate={{ scaleX: (showReadyWave ? 100 : roundedProgress) / 100 }}
                      transition={{ duration: 0.28, ease: "easeOut" }}
                      style={{ transformOrigin: "left center" }}
                      className="relative h-full w-full overflow-hidden rounded-full bg-gradient-to-r from-accent via-accent-2 to-accent-3 will-change-transform"
                    />
                    {isDownloading && (
                      <motion.span
                        aria-hidden="true"
                        animate={{ x: ["-100%", "220%"] }}
                        transition={{ duration: 1.75, repeat: Infinity, ease: "easeInOut" }}
                        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent will-change-transform"
                      />
                    )}
                  </div>

                  <div className="relative min-h-[1.15rem] overflow-hidden text-[11.5px] text-muted">
                    <AnimatePresence mode="wait">
                      <motion.span
                        key={showReadyWave ? "ready" : stage === "compiling" || stage === "warmup" ? stage : guidanceIndex}
                        data-testid="loki-rotating-guidance"
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.28, ease: "easeOut" }}
                        className="block truncate leading-snug will-change-[transform,opacity]"
                      >
                        {showReadyWave
                          ? notice || "Local AI is ready in your browser."
                          : stage === "compiling" || stage === "warmup"
                            ? notice || stageLabel
                            : DOWNLOAD_ROTATING_MESSAGES[guidanceIndex]}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span data-testid="loki-status-notice">
                  {notice}
                  {tier === "native" ? " Zero download used." : ""}
                </span>
                {status === "error" && (
                  <button
                    type="button"
                    onClick={startDownload}
                    className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent-text underline-offset-4 hover:underline"
                  >
                    Retry Local AI
                  </button>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div
        ref={listRef}
        data-scroll-prevent
        data-testid="loki-chat-feed"
        className="h-[420px] space-y-4 overflow-y-auto bg-bg/40 p-5 sm:h-[460px] sm:p-6"
      >
        <AnimatePresence initial={false}>
          {chatMessages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 360, damping: 28 }}
                className={`flex items-start gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
              >
                {isUser ? (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-2 text-white">
                    <User className="h-4 w-4" />
                  </div>
                ) : (
                  <LokiBotMascot
                    size="sm"
                    interactive={false}
                    mode={msg.isStreaming ? "thinking" : isReady ? "ready" : "idle"}
                  />
                )}

                <div
                  className={`max-w-[82%] space-y-3 rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[75%] ${
                    isUser
                      ? "rounded-tr-sm bg-accent text-accent-ink shadow-md shadow-accent/20"
                      : "rounded-tl-sm border border-line bg-surface text-ink shadow-sm"
                  }`}
                >
                  <p>
                    {msg.content}
                    {msg.isStreaming && (
                      <span
                        aria-hidden="true"
                        className="ml-1 inline-block h-3.5 w-1.5 animate-pulse rounded-sm bg-accent align-middle"
                      />
                    )}
                  </p>

                  {msg.includeResumeCard && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/10 p-3">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 shrink-0 text-accent-text" />
                        <div>
                          <p className="text-xs font-semibold text-ink">Lokesh_Naidu_Resume.pdf</p>
                          <p className="text-[11px] text-muted">
                            5 Years · Software Developer at SearchIQ
                          </p>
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

                  {msg.includeChaiLink && (
                    <div>
                      <TransitionLink
                        href="/chai"
                        className="tactile-press inline-flex items-center gap-1.5 rounded-full bg-accent-2/15 px-3.5 py-1.5 font-mono text-[11px] font-semibold text-ink transition-colors hover:bg-accent-2/25"
                      >
                        <Coffee className="h-3.5 w-3.5 text-accent-text" />
                        <span>Treat Lokesh on Buy Me a Chai →</span>
                      </TransitionLink>
                    </div>
                  )}

                  {msg.includeContactLinks && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <a
                        href={`mailto:${SITE.email}`}
                        className="tactile-press inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-3 py-1.5 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-accent hover:text-accent-text"
                      >
                        <Mail className="h-3.5 w-3.5 text-accent-text" />
                        <span>{SITE.email}</span>
                      </a>
                      <a
                        href={SITE.phoneHref}
                        className="tactile-press inline-flex items-center gap-1.5 rounded-full border border-line bg-bg px-3 py-1.5 font-mono text-[11px] font-semibold text-ink transition-colors hover:border-accent hover:text-accent-text"
                      >
                        <Phone className="h-3.5 w-3.5 text-accent-text" />
                        <span>{SITE.phone}</span>
                      </a>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {isTyping && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3"
          >
            <LokiBotMascot size="sm" interactive={false} mode="thinking" />
            <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-line bg-surface px-4 py-3">
              {[0, 1, 2].map((dot) => (
                <motion.span
                  key={dot}
                  animate={{ y: [0, -4, 0] }}
                  transition={{ duration: 0.65, repeat: Infinity, delay: dot * 0.14, ease: "easeInOut" }}
                  className="h-2 w-2 rounded-full bg-accent"
                />
              ))}
            </div>
          </motion.div>
        )}
      </div>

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

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-3 border-t border-line bg-surface px-5 py-4 sm:px-6"
      >
        <label htmlFor="lokibot-input" className="sr-only">
          Ask Tesseract about Lokeshwaran Naidu
        </label>
        <input
          id="lokibot-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={() => setInputFocused(true)}
          onBlur={() => setInputFocused(false)}
          placeholder="Ask about SearchIQ, his Yamaha XSR 155, birthday, NotionCraft, or 'Drop the resume!'"
          className="h-11 flex-1 rounded-full border border-line bg-bg px-4 text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-accent"
        />
        <button
          type="submit"
          disabled={!input.trim() || isTyping}
          aria-label="Send message to Tesseract"
          className="tactile-press inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-accent-ink shadow-md shadow-accent/25 transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
