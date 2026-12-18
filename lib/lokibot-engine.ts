import { generateGroundedReply } from "./chat-fallback";
import {
  buildGemmaSystemPrompt,
  isLokeshBirthday,
  retrieveRelevantKnowledgeSections,
  stripEmojis,
} from "./lokiKnowledgeBase";
import { SITE } from "./site";

export interface SlmChatMessage {
  role: "user" | "assistant";
  content: string;
  id?: string;
}

export interface FileProgressEntry {
  loaded: number;
  total: number;
}

export interface ProgressCallbackPayload {
  status?: string;
  file?: string;
  loaded?: number;
  total?: number;
  progress?: number;
}

function tokenizeForSimilarity(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

export function computeWordSimilarity(a: string, b: string): number {
  const tokensA = new Set(tokenizeForSimilarity(a));
  const tokensB = new Set(tokenizeForSimilarity(b));
  if (tokensA.size === 0 && tokensB.size === 0) return 1;
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export const DOWNLOAD_ROTATING_MESSAGES = [
  "Downloading the model directly in your browser — you can freely switch pages while it runs.",
  "Feel free to explore other pages and look around — the download will not stop.",
  "Visit the Work section to see Lokesh's featured projects while this finishes.",
  "You can track live download progress along the border of the Lokesh Naidu pill at the top left.",
  "Check out the Buy Me a Chai page while your browser finishes setting up the model.",
  "Once downloaded, your browser caches the model locally so it loads much faster next time.",
  "Keep exploring — everything will be ready for you when you return here.",
] as const;

export const ROTATING_MESSAGE_INTERVAL_MS = 3800;

export function getNextRotatingMessageIndex(
  currentIndex: number,
  total: number = DOWNLOAD_ROTATING_MESSAGES.length,
): number {
  if (total <= 0) return 0;
  return ((Math.floor(currentIndex) % total) + total + 1) % total;
}

export const DOWNLOAD_PHASE_MAX_PERCENT = 95;
export const INITIALIZING_PHASE_MIN_PERCENT = 96;
export const INITIALIZING_PHASE_MAX_PERCENT = 99;

/**
 * Aggregates multi-file Hugging Face download progress monotonically in [0, 95]
 * from Transformers.js `initiate`, `progress`, and `done` events so completed
 * files never remain slightly below 100% and 96-99% is reserved for ONNX session compilation.
 */
export function computeDownloadProgressPercent(
  fileMap: Map<string, FileProgressEntry>,
  payload: ProgressCallbackPayload,
  prevPercent = 0,
): number {
  const safePrev = Math.min(
    DOWNLOAD_PHASE_MAX_PERCENT,
    Math.max(0, Number.isFinite(prevPercent) ? prevPercent : 0),
  );
  const fileKey = typeof payload.file === "string" && payload.file.trim() ? payload.file : "";
  const existing = fileKey ? fileMap.get(fileKey) : undefined;

  if (payload.status === "initiate") {
    if (fileKey && !existing) {
      fileMap.set(fileKey, {
        loaded: 0,
        total: typeof payload.total === "number" && payload.total > 0 ? payload.total : 0,
      });
    }
  } else if (payload.status === "done") {
    if (fileKey) {
      const resolvedTotal =
        (typeof payload.total === "number" && payload.total > 0 ? payload.total : 0) ||
        (existing && existing.total > 0 ? existing.total : 0) ||
        1;
      fileMap.set(fileKey, {
        loaded: resolvedTotal,
        total: resolvedTotal,
      });
    }
  } else if (fileKey) {
    if (
      typeof payload.loaded === "number" &&
      typeof payload.total === "number" &&
      payload.total > 0
    ) {
      const nextTotal = Math.max(existing?.total ?? 0, payload.total);
      fileMap.set(fileKey, {
        loaded: Math.min(nextTotal, Math.max(existing?.loaded ?? 0, payload.loaded)),
        total: nextTotal,
      });
    } else if (typeof payload.progress === "number" && Number.isFinite(payload.progress)) {
      const normalizedTotal = existing && existing.total > 0 ? existing.total : 100;
      const approxLoaded = (Math.min(100, Math.max(0, payload.progress)) / 100) * normalizedTotal;
      fileMap.set(fileKey, {
        loaded: Math.min(normalizedTotal, Math.max(existing?.loaded ?? 0, approxLoaded)),
        total: normalizedTotal,
      });
    }
  }

  let totalBytes = 0;
  let loadedBytes = 0;
  for (const entry of fileMap.values()) {
    if (entry.total > 0) {
      totalBytes += entry.total;
      loadedBytes += Math.min(entry.total, Math.max(0, entry.loaded));
    }
  }

  if (totalBytes <= 0) {
    if (typeof payload.progress === "number" && Number.isFinite(payload.progress)) {
      const scaled = Math.round((Math.min(100, Math.max(0, payload.progress)) / 100) * DOWNLOAD_PHASE_MAX_PERCENT);
      return Math.min(DOWNLOAD_PHASE_MAX_PERCENT, Math.max(safePrev, scaled));
    }
    return safePrev;
  }

  const ratio = Math.min(1, Math.max(0, loadedBytes / totalBytes));
  const scaled = Math.round(ratio * DOWNLOAD_PHASE_MAX_PERCENT);
  return Math.min(DOWNLOAD_PHASE_MAX_PERCENT, Math.max(safePrev, scaled));
}

export function sanitizeChatHistoryForSlm(
  history: SlmChatMessage[],
  welcomeText?: string,
  maxTurns = 4,
): Array<{ role: "user" | "assistant"; content: string }> {
  const normalizedWelcome = welcomeText?.trim().toLowerCase() ?? "";

  const filtered = history
    .filter((m) => {
      const trimmed = m.content.trim();
      if (!trimmed) return false;
      if (m.id === "welcome") return false;
      if (normalizedWelcome && trimmed.toLowerCase() === normalizedWelcome) return false;
      return true;
    })
    .map((m) => ({ role: m.role, content: m.content.trim() }));

  let startIdx = 0;
  while (startIdx < filtered.length && filtered[startIdx].role !== "user") {
    startIdx += 1;
  }
  const cleaned = filtered.slice(startIdx);

  const deduped: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const msg of cleaned) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.role === "assistant" && msg.role === "assistant") {
      continue;
    }
    deduped.push(msg);
  }

  const sliced = deduped.slice(-maxTurns);
  while (sliced.length > 0 && sliced[0].role !== "user") {
    sliced.shift();
  }
  return sliced;
}

export function retrieveFocusedProfileFacts(userQuery: string, now = new Date()): string {
  return retrieveRelevantKnowledgeSections(userQuery, now)
    .map((section) => `[${section.title}]\n${section.content}`)
    .join("\n\n");
}

export function buildFocusedSlmSystemPrompt(userQuery: string, now = new Date()): string {
  return buildGemmaSystemPrompt(userQuery, now);
}

/**
 * Removes residual Gemma 3 / chat-template special tokens, role prefixes, and any emojis.
 */
export function cleanSlmOutput(raw: string): string {
  const cleanedTokens = raw
    .replace(/<start_of_turn>(?:user|model|system)?\s*/gi, "")
    .replace(/<end_of_turn>/gi, "")
    .replace(/<\/?(?:bos|eos|pad)>/gi, "")
    .replace(/<\|im_start\|>(?:system|user|assistant)?/gi, "")
    .replace(/<\|im_end\|>/gi, "")
    .replace(/<\|endoftext\|>/gi, "")
    .trim()
    .replace(/^(?:assistant|model|lokibot)\s*:\s*/i, "")
    .trim();

  return stripEmojis(cleanedTokens);
}

function hasRepetitionLoop(text: string): boolean {
  const words = tokenizeForSimilarity(text);
  if (words.length < 12) return false;
  const trigramCounts = new Map<string, number>();
  for (let i = 0; i <= words.length - 3; i += 1) {
    const tri = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    const count = (trigramCounts.get(tri) ?? 0) + 1;
    if (count >= 3) return true;
    trigramCounts.set(tri, count);
  }
  return false;
}

export interface ValidateSlmReplyInput {
  rawReply: string;
  userPrompt: string;
  previousAssistantReplies: string[];
  welcomeText?: string;
  now?: Date;
}

export interface ValidatedBotReply {
  text: string;
  engine: "slm" | "grounded";
  includeResumeCard?: boolean;
  includeChaiLink?: boolean;
  includeContactLinks?: boolean;
}

export function validateOrRepairSlmReply({
  rawReply,
  userPrompt,
  previousAssistantReplies,
  welcomeText,
  now = new Date(),
}: ValidateSlmReplyInput): ValidatedBotReply {
  const grounded = generateGroundedReply(userPrompt, {
    previousReplies: previousAssistantReplies,
    now,
  });

  const cleaned = cleanSlmOutput(rawReply);

  const reject = (): ValidatedBotReply => ({
    text: grounded.text,
    engine: "grounded",
    includeResumeCard: grounded.includeResumeCard,
    includeChaiLink: grounded.includeChaiLink,
    includeContactLinks: grounded.includeContactLinks,
  });

  if (cleaned.length < 14) {
    return reject();
  }

  if (
    /CRITICAL RULES:|VERIFIED KNOWLEDGE:|CONTACT FALLBACK RULE:|SPECIAL BIRTHDAY MODE|STRICT GROUNDING RULES|PROFILE JSON/i.test(
      cleaned,
    ) ||
    /\{"identity":\s*\{/.test(cleaned) ||
    /<start_of_turn>|<end_of_turn>|<\|im_|(?:^|\n)(?:assistant|model)\n/i.test(cleaned)
  ) {
    return reject();
  }

  if (
    hasRepetitionLoop(cleaned) ||
    /\b(open to work|open to roles|looking for roles|job hunting)\b/i.test(cleaned)
  ) {
    return reject();
  }

  const comparisonPool = welcomeText
    ? [welcomeText, ...previousAssistantReplies]
    : previousAssistantReplies;

  for (const prior of comparisonPool) {
    const trimmedPrior = prior.trim();
    if (!trimmedPrior) continue;
    if (cleaned.toLowerCase() === trimmedPrior.toLowerCase()) {
      return reject();
    }
    if (computeWordSimilarity(cleaned, trimmedPrior) >= 0.65) {
      return reject();
    }
  }

  if (grounded.isOutOfScopeFallback) {
    const mentionsDirectContact =
      cleaned.includes(SITE.email) || cleaned.includes(SITE.phone) || /9619330780/.test(cleaned);
    if (!mentionsDirectContact) {
      return reject();
    }
  }

  if (
    isLokeshBirthday(now) &&
    /(birthday|bday|age|how old|born|who is|about lokesh|about him|hello|hi|hey)/i.test(userPrompt) &&
    !/(birthday|chai)/i.test(cleaned)
  ) {
    return reject();
  }

  return {
    text: cleaned,
    engine: "slm",
    includeResumeCard: grounded.includeResumeCard,
    includeChaiLink: grounded.includeChaiLink,
    includeContactLinks: grounded.includeContactLinks,
  };
}
