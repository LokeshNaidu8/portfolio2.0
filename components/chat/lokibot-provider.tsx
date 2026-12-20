"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  generateWithGemma,
  getGemmaSnapshot,
  probeBrowserNativeAi,
  setLocalModelChoice,
  startGemmaDownload,
  stopGemmaDownload,
  subscribeGemmaEvents,
  subscribeLokiBotSnapshot,
  unloadLocalAi,
  type GemmaWorkerSnapshot,
  type LokiBotStatus,
} from "@/lib/gemmaWorkerSingleton";
import type {
  LocalDeviceType,
  LocalLoadingStage,
  LocalModelChoice,
  LocalModelTier,
} from "@/lib/gemma-pipeline";
import { generateGroundedReply } from "@/lib/chat-fallback";
import { buildInitialGreeting } from "@/lib/lokiKnowledgeBase";
import {
  sanitizeChatHistoryForSlm,
  validateOrRepairSlmReply,
} from "@/lib/lokibot-engine";
import { triggerHaptic } from "@/lib/haptics";

export interface LokiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  engine?: "grounded" | "slm";
  isStreaming?: boolean;
  includeResumeCard?: boolean;
  includeChaiLink?: boolean;
  includeContactLinks?: boolean;
}

export interface LokiBotChatState {
  chatMessages: LokiChatMessage[];
  isTyping: boolean;
  lastReplyAt: number;
}

export interface LokiBotContextValue {
  status: LokiBotStatus;
  phase: GemmaWorkerSnapshot["phase"];
  stage: LocalLoadingStage;
  stageLabel: string;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  device: LocalDeviceType | null;
  tier: LocalModelTier | null;
  selectedModelChoice: LocalModelChoice;
  canToggleDesktopModel: boolean;
  isBusy: boolean;
  isGenerating: boolean;
  nativeAiAvailable: boolean;
  badgeLabel: string;
  notice: string;
  errorMessage: string | null;
  chatMessages: LokiChatMessage[];
  isTyping: boolean;
  lastReplyAt: number;
  startDownload: () => void;
  stopDownload: () => void;
  unloadAi: () => void;
  setModelChoice: (choice: LocalModelChoice) => void;
  sendMessage: (text: string) => void;
}

const SSR_DEFAULT_GREETING =
  'Namaste! I\'m Tesseract, Lokeshwaran \'Loki\' Naidu\'s 100% client-side browser assistant with instant grounded answers and optional Local AI (LFM2.5-350M or browser-native AI). Ask me about his Software Developer role at SearchIQ, his Python and AWS Kinesis/SQS stack, his personal story and hobbies, his projects, or say "Drop the resume!"';

// Isolated module-level chat store so token streaming only re-renders LokiChatbot
let chatState: LokiBotChatState = {
  chatMessages: [
    {
      id: "welcome",
      role: "assistant",
      engine: "grounded",
      content: SSR_DEFAULT_GREETING,
    },
  ],
  isTyping: false,
  lastReplyAt: 0,
};

let welcomeText = SSR_DEFAULT_GREETING;
let welcomeInitialized = false;
let singletonAttached = false;
const chatListeners = new Set<() => void>();
const pendingFallbackMap = new Map<
  string,
  { prompt: string; previousReplies: string[]; nowIso: string }
>();

function emitChat(): void {
  for (const listener of chatListeners) {
    try {
      listener();
    } catch {
      // Keep store updates isolated.
    }
  }
}

function updateChat(updater: (prev: LokiBotChatState) => LokiBotChatState): void {
  const next = updater(chatState);
  if (next === chatState) return;
  chatState = next;
  emitChat();
}

function subscribeChat(listener: () => void): () => void {
  chatListeners.add(listener);
  return () => {
    chatListeners.delete(listener);
  };
}

function getChatSnapshot(): LokiBotChatState {
  return chatState;
}

const SSR_CHAT_SNAPSHOT: LokiBotChatState = {
  chatMessages: [
    {
      id: "welcome",
      role: "assistant",
      engine: "grounded",
      content: SSR_DEFAULT_GREETING,
    },
  ],
  isTyping: false,
  lastReplyAt: 0,
};

const SSR_WORKER_SNAPSHOT: GemmaWorkerSnapshot = {
  status: "idle",
  phase: "idle",
  stage: "idle",
  stageLabel: "Idle",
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
  badgeLabel: "INSTANT GROUNDED",
  notice: "",
  errorMessage: null,
  fallbackAttempted: false,
};

function attachSingletonBridge(): void {
  if (singletonAttached || typeof window === "undefined") return;
  singletonAttached = true;

  subscribeGemmaEvents((event) => {
    if (event.type === "stream") {
      updateChat((prev) => {
        const exists = prev.chatMessages.some((m) => m.id === event.id);
        const chatMessages = exists
          ? prev.chatMessages.map((m) =>
              m.id === event.id ? { ...m, content: event.text, isStreaming: true } : m,
            )
          : [
              ...prev.chatMessages,
              {
                id: event.id,
                role: "assistant" as const,
                content: event.text,
                engine: "slm" as const,
                isStreaming: true,
              },
            ];
        return { ...prev, isTyping: false, chatMessages };
      });
      return;
    }

    if (event.type === "result") {
      const pending = pendingFallbackMap.get(event.id);
      pendingFallbackMap.delete(event.id);
      const rawPrompt = pending?.prompt ?? "";
      const previousReplies = pending?.previousReplies ?? [];
      const replyNow = pending?.nowIso ? new Date(pending.nowIso) : new Date();
      const verified = validateOrRepairSlmReply({
        rawReply: event.text,
        userPrompt: rawPrompt,
        previousAssistantReplies: previousReplies,
        welcomeText,
        now: replyNow,
      });
      triggerHaptic("micro");
      const finalizedMsg: LokiChatMessage = {
        id: event.id,
        role: "assistant",
        content: verified.text,
        engine: event.engine === "grounded" ? "grounded" : verified.engine,
        isStreaming: false,
        includeResumeCard: verified.includeResumeCard,
        includeChaiLink: verified.includeChaiLink,
        includeContactLinks: verified.includeContactLinks,
      };
      updateChat((prev) => {
        const exists = prev.chatMessages.some((m) => m.id === event.id);
        const chatMessages = exists
          ? prev.chatMessages.map((m) => (m.id === event.id ? finalizedMsg : m))
          : [...prev.chatMessages, finalizedMsg];
        return { ...prev, isTyping: false, lastReplyAt: Date.now(), chatMessages };
      });
      return;
    }

    if (event.type === "generate-error") {
      const pending = pendingFallbackMap.get(event.id);
      pendingFallbackMap.delete(event.id);
      const rawPrompt = pending?.prompt ?? "";
      const previousReplies = pending?.previousReplies ?? [];
      const replyNow = pending?.nowIso ? new Date(pending.nowIso) : new Date();
      const fallback = generateGroundedReply(rawPrompt, {
        previousReplies,
        now: replyNow,
      });
      triggerHaptic("micro");
      const fallbackMsg: LokiChatMessage = {
        id: event.id,
        role: "assistant",
        content: fallback.text,
        engine: "grounded",
        isStreaming: false,
        includeResumeCard: fallback.includeResumeCard,
        includeChaiLink: fallback.includeChaiLink,
        includeContactLinks: fallback.includeContactLinks,
      };
      updateChat((prev) => {
        const exists = prev.chatMessages.some((m) => m.id === event.id);
        const chatMessages = exists
          ? prev.chatMessages.map((m) => (m.id === event.id ? fallbackMsg : m))
          : [...prev.chatMessages, fallbackMsg];
        return { ...prev, isTyping: false, lastReplyAt: Date.now(), chatMessages };
      });
    }
  });
}

function sendLokiMessage(textToSend: string): void {
  const trimmed = textToSend.trim();
  if (!trimmed || chatState.isTyping) return;

  triggerHaptic("nav");
  const currentMessages = chatState.chatMessages;
  const userMsg: LokiChatMessage = {
    id: `u-${Date.now()}`,
    role: "user",
    content: trimmed,
  };
  const nextHistory = [...currentMessages, userMsg];
  updateChat((prev) => ({
    ...prev,
    chatMessages: nextHistory,
    isTyping: true,
  }));

  const replyId = `a-${Date.now() + 1}`;
  const now = new Date();
  const nowIso = now.toISOString();
  const previousReplies = currentMessages
    .filter((m) => m.role === "assistant" && m.id !== "welcome")
    .map((m) => m.content);

  const workerSnap = getGemmaSnapshot();
  // Only invoke Tier 0 Browser Native AI or loaded Tier 1 Local AI; otherwise respond instantly via Tier 2!
  if (workerSnap.status === "ready") {
    pendingFallbackMap.set(replyId, {
      prompt: trimmed,
      previousReplies,
      nowIso,
    });
    const cleanHistory = sanitizeChatHistoryForSlm(nextHistory, welcomeText, 4);
    const dispatched = generateWithGemma({
      id: replyId,
      welcomeText,
      nowIso,
      history: cleanHistory,
    });
    if (dispatched) return;
    pendingFallbackMap.delete(replyId);
  }

  window.setTimeout(() => {
    const grounded = generateGroundedReply(trimmed, { previousReplies, now });
    triggerHaptic("micro");
    updateChat((prev) => ({
      ...prev,
      isTyping: false,
      lastReplyAt: Date.now(),
      chatMessages: [
        ...prev.chatMessages,
        {
          id: replyId,
          role: "assistant",
          content: grounded.text,
          engine: "grounded",
          includeResumeCard: grounded.includeResumeCard,
          includeChaiLink: grounded.includeChaiLink,
          includeContactLinks: grounded.includeContactLinks,
        },
      ],
    }));
  }, 180);
}

/**
 * Zero-re-render root initializer: mounts the singleton worker bridge and silently checks
 * for Tier 0 Chrome Built-in AI (`LanguageModel`) once without holding React state at root level.
 */
export function LokiBotProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    attachSingletonBridge();
    if (!welcomeInitialized) {
      welcomeInitialized = true;
      const initial = buildInitialGreeting(new Date());
      welcomeText = initial.text;
      updateChat((prev) => {
        if (prev.chatMessages.length !== 1 || prev.chatMessages[0].id !== "welcome") return prev;
        if (
          prev.chatMessages[0].content === initial.text &&
          Boolean(prev.chatMessages[0].includeChaiLink) === initial.includeChaiLink
        ) {
          return prev;
        }
        return {
          ...prev,
          chatMessages: [
            {
              id: "welcome",
              role: "assistant",
              engine: "grounded",
              content: initial.text,
              includeChaiLink: initial.includeChaiLink,
            },
          ],
        };
      });
    }
    void probeBrowserNativeAi();
  }, []);

  return <>{children}</>;
}

/**
 * Narrow external-store subscription for the navbar pill: ONLY re-renders when
 * download status, integer progress, or busy flag changes — never on token streaming.
 */
export function useLokiBotStatus(): {
  status: LokiBotStatus;
  progress: number;
  isBusy: boolean;
} {
  const snap = useSyncExternalStore(
    subscribeLokiBotSnapshot,
    getGemmaSnapshot,
    () => SSR_WORKER_SNAPSHOT,
  );
  return {
    status: snap.status,
    progress: snap.progress,
    isBusy: snap.isBusy,
  };
}

/**
 * Full LokiBot subscription for the chat widget via `useSyncExternalStore`.
 */
export function useLokiBot(): LokiBotContextValue {
  const snap = useSyncExternalStore(
    subscribeLokiBotSnapshot,
    getGemmaSnapshot,
    () => SSR_WORKER_SNAPSHOT,
  );
  const chat = useSyncExternalStore(
    subscribeChat,
    getChatSnapshot,
    () => SSR_CHAT_SNAPSHOT,
  );

  const startDownload = useCallback(() => {
    if (getGemmaSnapshot().status === "downloading") return;
    triggerHaptic("micro");
    startGemmaDownload();
  }, []);

  const stopDownload = useCallback(() => {
    triggerHaptic("micro");
    stopGemmaDownload();
  }, []);

  const unloadAi = useCallback(() => {
    triggerHaptic("micro");
    unloadLocalAi();
  }, []);

  const setModelChoice = useCallback((choice: LocalModelChoice) => {
    triggerHaptic("micro");
    setLocalModelChoice(choice);
  }, []);

  const sendMessage = useCallback((text: string) => {
    sendLokiMessage(text);
  }, []);

  return {
    status: snap.status,
    phase: snap.phase,
    stage: snap.stage,
    stageLabel: snap.stageLabel,
    progress: snap.progress,
    loadedBytes: snap.loadedBytes,
    totalBytes: snap.totalBytes,
    device: snap.device,
    tier: snap.tier,
    selectedModelChoice: snap.selectedModelChoice,
    canToggleDesktopModel: snap.canToggleDesktopModel,
    isBusy: snap.isBusy,
    isGenerating: snap.isGenerating,
    nativeAiAvailable: snap.nativeAiAvailable,
    badgeLabel: snap.badgeLabel,
    notice: snap.notice,
    errorMessage: snap.errorMessage,
    chatMessages: chat.chatMessages,
    isTyping: chat.isTyping,
    lastReplyAt: chat.lastReplyAt,
    startDownload,
    stopDownload,
    unloadAi,
    setModelChoice,
    sendMessage,
  };
}
