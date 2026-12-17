import { LOKESH_PROFILE } from "./lokeshProfile";
import { generateGroundedReply } from "./chat-fallback";

export interface SlmChatMessage {
  role: "user" | "assistant";
  content: string;
  id?: string;
}

/**
 * Normalizes text into lowercase alphanumeric word tokens for overlap comparison.
 */
function tokenizeForSimilarity(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

/**
 * Computes word-level Jaccard similarity in [0, 1] between two strings.
 */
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

/**
 * Strips the static UI welcome greeting and any leading assistant messages so the
 * small browser SLM always receives a clean alternating user -> assistant -> user dialogue.
 */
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

  // Trim any leading assistant messages so chat always begins with a user turn
  let startIdx = 0;
  while (startIdx < filtered.length && filtered[startIdx].role !== "user") {
    startIdx += 1;
  }
  const cleaned = filtered.slice(startIdx);

  // Deduplicate consecutive identical assistant turns if any exist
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

/**
 * Retrieves compact, query-relevant plain-text facts from LOKESH_PROFILE (~80-160 tokens)
 * instead of feeding 6.5KB of raw JSON to a 360M-parameter browser model.
 */
export function retrieveFocusedProfileFacts(userQuery: string): string {
  const q = userQuery.toLowerCase();
  const { identity, professional, personal } = LOKESH_PROFILE;
  const grounded = generateGroundedReply(userQuery);

  const lines: string[] = [
    `Identity: ${identity.name} (${identity.nickname}), ${identity.headline}, based in ${identity.location}. ${identity.yearsOfExperience} years of experience. ${identity.availability}`,
  ];

  let matchedTopic = false;

  if (/(experience|career|work|company|searchiq|jeena|mirats|job|role|background|journey|project|built)/.test(q)) {
    matchedTopic = true;
    const cur = professional.currentRole;
    lines.push(
      `Current Role: ${cur.title} at ${cur.company} (${cur.period}, ${cur.location}) — ${cur.highlights[0]} ${cur.highlights[1]}`,
    );
    lines.push(
      `Previous Roles: ${professional.previousRoles
        .map((r) => `${r.title} at ${r.company} (${r.period}): ${r.highlights}`)
        .join(" | ")}`,
    );
  }

  if (/(stack|skill|tech|python|django|fastapi|flask|kinesis|sqs|pinot|react|vue|docker|aws|sql|postgres|unity|c#|claude|ai)/.test(q)) {
    matchedTopic = true;
    const s = professional.coreSkills;
    lines.push(
      `Skills: Backend (${s.backend.join(", ")}), Data Streaming (${s.dataStreaming.join(", ")}), Databases (${s.databases.join(", ")}), Frontend (${s.frontend.join(", ")}), Cloud/DevOps (${s.cloudDevOps.join(", ")}), AI (${s.aiIntegration.join(", ")}), Game Dev (${s.gameEngine.join(", ")}).`,
    );
  }

  if (/(fun fact|quirk|interesting|personality|origin|pre-ai|hobby|hobbies|music|soundcloud|photo|sketch|poem|art)/.test(q)) {
    matchedTopic = true;
    lines.push(`Fun Facts: ${personal.funFacts.join(" ")}`);
    lines.push(`Hobbies: ${personal.hobbies.join("; ")}.`);
    lines.push(`Origin Story: ${professional.codingOriginStory}`);
  }

  if (/(chai|tea|coffee|tapri|darjeeling|ooty|masala|drink)/.test(q)) {
    matchedTopic = true;
    lines.push(`Favorite Chai: ${personal.favoriteChai}`);
  }

  if (/(education|degree|college|university|ratnam|certif|microsoft|vedant)/.test(q)) {
    matchedTopic = true;
    lines.push(`Education: ${professional.education} Certifications: ${professional.certifications.join("; ")}.`);
  }

  if (/(resume|cv|pdf|download|contact|email|phone|reach|github|linkedin|connect)/.test(q)) {
    matchedTopic = true;
    lines.push(
      `Contact & Resume: Email ${identity.email}, Phone ${identity.phone}, GitHub ${identity.github}, LinkedIn ${identity.linkedin}. Resume PDF available via the chat card.`,
    );
  }

  if (!matchedTopic) {
    lines.push(`Direct Verified Answer Reference: ${grounded.text}`);
  }
  return lines.join("\n");
}

/**
 * Builds a compact, high-signal system prompt tailored to tiny browser SLMs (SmolLM2-360M).
 */
export function buildFocusedSlmSystemPrompt(userQuery: string): string {
  return [
    `You are LokiBot, Lokesh Naidu's concise, witty AI assistant.`,
    `RULES: Answer ONLY the user's latest question in 2-3 friendly sentences using ONLY the FACTS below. Never repeat earlier greetings or copy JSON. If the question is outside these facts, politely say it's outside Lokesh's profile and suggest asking about his Python/AWS stack, SearchIQ career, hobbies, or chai.`,
    `FACTS:`,
    retrieveFocusedProfileFacts(userQuery),
  ].join("\n");
}

/**
 * Removes residual chat-template/special tokens and surrounding quotes from SLM output.
 */
export function cleanSlmOutput(raw: string): string {
  return raw
    .replace(/<\|im_start\|>(?:system|user|assistant)?/gi, "")
    .replace(/<\|im_end\|>/gi, "")
    .replace(/<\|endoftext\|>/gi, "")
    .trim()
    .replace(/^(?:assistant|lokibot)\s*:\s*/i, "")
    .trim();
}

/**
 * Detects n-gram repetition loops typical of small quantized SLMs.
 */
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
}

export interface ValidatedBotReply {
  text: string;
  engine: "slm" | "grounded";
  includeResumeCard?: boolean;
  includeChaiLink?: boolean;
}

/**
 * Ensures the browser SLM never repeats the welcome greeting, repeats an earlier answer,
 * leaks prompt internals, produces malformed gibberish, or contradicts verified facts.
 * Falls back seamlessly to `generateGroundedReply` whenever quality checks fail.
 */
export function validateOrRepairSlmReply({
  rawReply,
  userPrompt,
  previousAssistantReplies,
  welcomeText,
}: ValidateSlmReplyInput): ValidatedBotReply {
  const grounded = generateGroundedReply(userPrompt, {
    previousReplies: previousAssistantReplies,
  });

  const cleaned = cleanSlmOutput(rawReply);

  const reject = (): ValidatedBotReply => ({
    text: grounded.text,
    engine: "grounded",
    includeResumeCard: grounded.includeResumeCard,
    includeChaiLink: grounded.includeChaiLink,
  });

  if (cleaned.length < 14) {
    return reject();
  }

  // Reject leaked prompt/template markers or raw JSON dumps
  if (
    /STRICT GROUNDING RULES|PROFILE JSON|Direct Verified Answer Reference:|FACTS:\s*\nIdentity:/i.test(
      cleaned,
    ) ||
    /\{"identity":\s*\{/.test(cleaned) ||
    /<\|im_|assistant\n/i.test(cleaned)
  ) {
    return reject();
  }

  // Reject repetitive generation loops or stale "open to work" hallucinations
  if (hasRepetitionLoop(cleaned) || /\b(open to work|looking for roles|job hunting)\b/i.test(cleaned)) {
    return reject();
  }

  // Reject verbatim or near-identical repetition of the welcome message or any prior reply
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

  // If grounded fallback specifically flagged an off-topic query, keep strict grounding
  if (/outside Lokesh's verified JSON knowledge base/i.test(grounded.text)) {
    if (!/(outside|knowledge base|profile|cannot|can't|only answer|lokesh)/i.test(cleaned)) {
      return reject();
    }
  }

  return {
    text: cleaned,
    engine: "slm",
    includeResumeCard: grounded.includeResumeCard,
    includeChaiLink: grounded.includeChaiLink,
  };
}
