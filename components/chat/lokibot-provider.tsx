"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  generateWithGemma,
  getGemmaSnapshot,
  startGemmaDownload,
  stopGemmaDownload,
  subscribeGemmaEvents,
  type GemmaWorkerSnapshot,
  type LokiBotStatus,
} from "@/lib/gemmaWorkerSingleton";
import type {
  GemmaDeviceType,
  GemmaLoadingStage,
  GemmaModelTier,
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

export interface LokiBotContextValue {
  status: LokiBotStatus;
  phase: GemmaWorkerSnapshot["phase"];
  stage: GemmaLoadingStage;
  stageLabel: string;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  device: GemmaDeviceType | null;
  tier: GemmaModelTier | null;
  badgeLabel: string;
  notice: string;
  errorMessage: string | null;
  chatMessages: LokiChatMessage[];
  isTyping: boolean;
  lastReplyAt: number;
  startDownload: () => void;
  stopDownload: () => void;
  sendMessage: (text: string) => void;
}

const SSR_DEFAULT_GREETING =
  "Namaste! I'm LokiBot, Lokeshwaran Naidu's 100% browser-only assistant powered by Gemma 3 (zero API keys, zero server costs). Ask me about his Software Developer role at SearchIQ, his Python and AWS Kinesis/SQS stack, his personal story and hobbies, his projects, or say \"Drop the resume!\"";

const LokiBotContext = createContext<LokiBotContextValue | null>(null);

export function LokiBotProvider({ children }: { children: React.ReactNode }) {
  const [snap, setSnap] = useState<GemmaWorkerSnapshot>(() => getGemmaSnapshot());
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [lastReplyAt, setLastReplyAt] = useState<number>(0);
  const [chatMessages, setChatMessages] = useState<LokiChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      engine: "grounded",
      content: SSR_DEFAULT_GREETING,
    },
  ]);

  const statusRef = useRef<LokiBotStatus>(snap.status);
  const isTypingRef = useRef<boolean>(isTyping);
  const messagesRef = useRef<LokiChatMessage[]>(chatMessages);
  const welcomeTextRef = useRef<string>(SSR_DEFAULT_GREETING);
  const pendingFallbackRef = useRef<
    Map<string, { prompt: string; previousReplies: string[]; nowIso: string }>
  >(new Map());

  statusRef.current = snap.status;
  isTypingRef.current = isTyping;
  messagesRef.current = chatMessages;

  useEffect(() => {
    const initial = buildInitialGreeting(new Date());
    welcomeTextRef.current = initial.text;
    setChatMessages((prev) => {
      if (prev.length !== 1 || prev[0].id !== "welcome") return prev;
      if (
        prev[0].content === initial.text &&
        Boolean(prev[0].includeChaiLink) === initial.includeChaiLink
      ) {
        return prev;
      }
      return [
        {
          id: "welcome",
          role: "assistant",
          engine: "grounded",
          content: initial.text,
          includeChaiLink: initial.includeChaiLink,
        },
      ];
    });
  }, []);

  useEffect(() => {
    return subscribeGemmaEvents((event) => {
      if (event.type === "snapshot") {
        setSnap(event.snapshot);
        return;
      }

      if (event.type === "stream") {
        setIsTyping(false);
        setChatMessages((prev) => {
          const exists = prev.some((m) => m.id === event.id);
          if (exists) {
            return prev.map((m) =>
              m.id === event.id ? { ...m, content: event.text, isStreaming: true } : m,
            );
          }
          return [
            ...prev,
            {
              id: event.id,
              role: "assistant",
              content: event.text,
              engine: "slm",
              isStreaming: true,
            },
          ];
        });
        return;
      }

      if (event.type === "result") {
        const pending = pendingFallbackRef.current.get(event.id);
        pendingFallbackRef.current.delete(event.id);
        const rawPrompt = pending?.prompt ?? "";
        const previousReplies = pending?.previousReplies ?? [];
        const replyNow = pending?.nowIso ? new Date(pending.nowIso) : new Date();
        const verified = validateOrRepairSlmReply({
          rawReply: event.text,
          userPrompt: rawPrompt,
          previousAssistantReplies: previousReplies,
          welcomeText: welcomeTextRef.current,
          now: replyNow,
        });
        setIsTyping(false);
        setLastReplyAt(Date.now());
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
        setChatMessages((prev) => {
          const exists = prev.some((m) => m.id === event.id);
          if (exists) {
            return prev.map((m) => (m.id === event.id ? finalizedMsg : m));
          }
          return [...prev, finalizedMsg];
        });
        return;
      }

      if (event.type === "generate-error") {
        const pending = pendingFallbackRef.current.get(event.id);
        pendingFallbackRef.current.delete(event.id);
        const rawPrompt = pending?.prompt ?? "";
        const previousReplies = pending?.previousReplies ?? [];
        const replyNow = pending?.nowIso ? new Date(pending.nowIso) : new Date();
        const fallback = generateGroundedReply(rawPrompt, {
          previousReplies,
          now: replyNow,
        });
        setIsTyping(false);
        setLastReplyAt(Date.now());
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
        setChatMessages((prev) => {
          const exists = prev.some((m) => m.id === event.id);
          if (exists) {
            return prev.map((m) => (m.id === event.id ? fallbackMsg : m));
          }
          return [...prev, fallbackMsg];
        });
      }
    });
  }, []);

  const startDownload = useCallback(() => {
    if (statusRef.current === "downloading" || statusRef.current === "ready") return;
    triggerHaptic("micro");
    startGemmaDownload();
  }, []);

  const stopDownload = useCallback(() => {
    triggerHaptic("micro");
    stopGemmaDownload();
  }, []);

  const sendMessage = useCallback((textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || isTypingRef.current) return;

    triggerHaptic("nav");
    const currentMessages = messagesRef.current;
    const userMsg: LokiChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const nextHistory = [...currentMessages, userMsg];
    setChatMessages(nextHistory);
    setIsTyping(true);

    if (statusRef.current === "idle") {
      startGemmaDownload();
    }

    const replyId = `a-${Date.now() + 1}`;
    const now = new Date();
    const nowIso = now.toISOString();
    const previousReplies = currentMessages
      .filter((m) => m.role === "assistant" && m.id !== "welcome")
      .map((m) => m.content);

    if (statusRef.current === "ready") {
      pendingFallbackRef.current.set(replyId, {
        prompt: trimmed,
        previousReplies,
        nowIso,
      });
      const cleanHistory = sanitizeChatHistoryForSlm(
        nextHistory,
        welcomeTextRef.current,
        4,
      );
      const dispatched = generateWithGemma({
        id: replyId,
        welcomeText: welcomeTextRef.current,
        nowIso,
        history: cleanHistory,
      });
      if (dispatched) return;
      pendingFallbackRef.current.delete(replyId);
    }

    window.setTimeout(() => {
      const grounded = generateGroundedReply(trimmed, { previousReplies, now });
      setIsTyping(false);
      setLastReplyAt(Date.now());
      triggerHaptic("micro");
      setChatMessages((prev) => [
        ...prev,
        {
          id: replyId,
          role: "assistant",
          content: grounded.text,
          engine: "grounded",
          includeResumeCard: grounded.includeResumeCard,
          includeChaiLink: grounded.includeChaiLink,
          includeContactLinks: grounded.includeContactLinks,
        },
      ]);
    }, 320);
  }, []);

  const value = useMemo<LokiBotContextValue>(
    () => ({
      status: snap.status,
      phase: snap.phase,
      stage: snap.stage,
      stageLabel: snap.stageLabel,
      progress: snap.progress,
      loadedBytes: snap.loadedBytes,
      totalBytes: snap.totalBytes,
      device: snap.device,
      tier: snap.tier,
      badgeLabel: snap.badgeLabel,
      notice: snap.notice,
      errorMessage: snap.errorMessage,
      chatMessages,
      isTyping,
      lastReplyAt,
      startDownload,
      stopDownload,
      sendMessage,
    }),
    [snap, chatMessages, isTyping, lastReplyAt, startDownload, stopDownload, sendMessage],
  );

  return <LokiBotContext.Provider value={value}>{children}</LokiBotContext.Provider>;
}

export function useLokiBot(): LokiBotContextValue {
  const ctx = useContext(LokiBotContext);
  if (!ctx) {
    throw new Error("useLokiBot must be used within a LokiBotProvider");
  }
  return ctx;
}
