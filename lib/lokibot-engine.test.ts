import test from "node:test";
import assert from "node:assert/strict";
import {
  DOWNLOAD_ROTATING_MESSAGES,
  buildFocusedSlmSystemPrompt,
  cleanSlmOutput,
  computeDownloadProgressPercent,
  computeWordSimilarity,
  getNextRotatingMessageIndex,
  retrieveFocusedProfileFacts,
  sanitizeChatHistoryForSlm,
  validateOrRepairSlmReply,
  type FileProgressEntry,
} from "./lokibot-engine";
import { generateGroundedReply } from "./chat-fallback";
import { SITE } from "./site";

const WELCOME =
  "Namaste! I'm LokiBot, Lokeshwaran Naidu's 100% browser-only assistant powered by Gemma 3 1B IT (zero API keys, zero server costs). Ask me about his Software Developer role at SearchIQ, his Python and AWS Kinesis/SQS stack, his personal story and hobbies, his projects, or say \"Drop the resume!\"";

test("sanitizeChatHistoryForSlm strips welcome banner and ensures dialogue begins with user", () => {
  const sanitized = sanitizeChatHistoryForSlm(
    [
      { id: "welcome", role: "assistant", content: WELCOME },
      { id: "stale", role: "assistant", content: "Extra leading assistant message" },
      { id: "u1", role: "user", content: "Hey there" },
      { id: "a1", role: "assistant", content: "Hey! How can I help?" },
      { id: "a1-dup", role: "assistant", content: "Consecutive assistant turn" },
      { id: "u2", role: "user", content: "Tell me about his experience" },
    ],
    WELCOME,
    4,
  );

  assert.equal(sanitized.length, 3);
  assert.equal(sanitized[0].role, "user");
  assert.equal(sanitized[0].content, "Hey there");
  assert.equal(sanitized[1].role, "assistant");
  assert.equal(sanitized[2].role, "user");
  assert.equal(sanitized[2].content, "Tell me about his experience");
});

test("buildFocusedSlmSystemPrompt stays focused, injects personal bio + experience, and avoids raw JSON dumps", () => {
  const expPrompt = buildFocusedSlmSystemPrompt("Tell me about his experience");
  assert.match(expPrompt, /SearchIQ/);
  assert.match(expPrompt, /Jeena & Company/);
  assert.match(expPrompt, /Divya Moopanar/);
  assert.doesNotMatch(expPrompt, /\{"identity":/);

  const funFacts = retrieveFocusedProfileFacts("Tell me a fun fact about him");
  assert.match(funFacts, /Yamaha XSR 155/);
  assert.match(funFacts, /Lew Music|SoundCloud/i);
});

test("cleanSlmOutput removes Gemma 3 special tokens, role prefixes, and emojis", () => {
  const gemmaRaw =
    "<bos><start_of_turn>model\nLokiBot: Lokesh builds real-time pipelines at SearchIQ 🚀.<end_of_turn><eos>";
  assert.equal(cleanSlmOutput(gemmaRaw), "Lokesh builds real-time pipelines at SearchIQ.");
});

test("computeDownloadProgressPercent aggregates initiate/progress/done multi-file downloads monotonically up to 95%", () => {
  const fileMap = new Map<string, FileProgressEntry>();

  // initiate without file must be ignored cleanly
  const pIgnore = computeDownloadProgressPercent(fileMap, {
    status: "initiate",
  });
  assert.equal(pIgnore, 0);
  assert.equal(fileMap.size, 0);

  // initiate with unknown total must keep percent at 0 without distorting denominator
  const p0 = computeDownloadProgressPercent(fileMap, {
    status: "initiate",
    file: "onnx/model_q4f16.onnx",
  });
  assert.equal(p0, 0);

  const p1 = computeDownloadProgressPercent(
    fileMap,
    {
      status: "progress",
      file: "onnx/model_q4f16.onnx",
      loaded: 500,
      total: 1000,
    },
    p0,
  );
  assert.equal(p1, Math.round(0.5 * 95));

  // Adding a second smaller file must not jump progress backward
  const p2 = computeDownloadProgressPercent(
    fileMap,
    {
      status: "progress",
      file: "tokenizer.json",
      loaded: 10,
      total: 100,
    },
    p1,
  );
  assert.ok(p2 >= p1);

  // Missing/zero total falls back cleanly to event.progress
  const pFallback = computeDownloadProgressPercent(
    fileMap,
    {
      status: "progress",
      file: "generation_config.json",
      total: 0,
      progress: 50,
    },
    p2,
  );
  assert.ok(pFallback >= p2);

  // Done on an unknown file records loaded = total = 1 so it never stalls below 100%
  const pDoneUnknown = computeDownloadProgressPercent(
    fileMap,
    {
      status: "done",
      file: "special_tokens_map.json",
    },
    pFallback,
  );
  assert.deepEqual(fileMap.get("special_tokens_map.json"), { loaded: 1, total: 1 });
  assert.ok(pDoneUnknown >= pFallback);

  // Completing remaining files reaches the 95% download-phase cap
  const p3 = computeDownloadProgressPercent(
    fileMap,
    {
      status: "done",
      file: "tokenizer.json",
    },
    pDoneUnknown,
  );
  assert.ok(p3 >= pDoneUnknown);

  const p4 = computeDownloadProgressPercent(
    fileMap,
    {
      status: "done",
      file: "generation_config.json",
    },
    p3,
  );
  const p5 = computeDownloadProgressPercent(
    fileMap,
    {
      status: "done",
      file: "onnx/model_q4f16.onnx",
    },
    p4,
  );
  assert.equal(p5, 95);
});

test("DOWNLOAD_ROTATING_MESSAGES contains all 7 emoji-free strings and wraps cleanly", () => {
  assert.equal(DOWNLOAD_ROTATING_MESSAGES.length, 7);
  for (const msg of DOWNLOAD_ROTATING_MESSAGES) {
    assert.ok(msg.length > 20);
    assert.doesNotMatch(msg, /\p{Extended_Pictographic}/u);
  }
  assert.equal(getNextRotatingMessageIndex(0), 1);
  assert.equal(getNextRotatingMessageIndex(6), 0);
  assert.equal(getNextRotatingMessageIndex(5, 7), 6);
});

test("validateOrRepairSlmReply rejects duplicates, loops, leaked rules, and stale open-to-work copy", () => {
  const verbatim = validateOrRepairSlmReply({
    rawReply: WELCOME,
    userPrompt: "Tell me about his experience",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(verbatim.engine, "grounded");
  assert.notEqual(verbatim.text, WELCOME);
  assert.match(verbatim.text, /SearchIQ/);

  const loop = validateOrRepairSlmReply({
    rawReply: "Python and Django and Python and Django and Python and Django and Python and Django.",
    userPrompt: "What's Lokesh's tech stack?",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(loop.engine, "grounded");

  const staleOpenToWork = validateOrRepairSlmReply({
    rawReply: "Lokesh is currently open to work and actively looking for roles in Mumbai.",
    userPrompt: "Tell me about his experience",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(staleOpenToWork.engine, "grounded");
  assert.doesNotMatch(staleOpenToWork.text, /open to work/i);

  const leakedRule = validateOrRepairSlmReply({
    rawReply: "CRITICAL RULES: CONTACT FALLBACK RULE: always answer carefully.",
    userPrompt: "Who is Lokesh?",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(leakedRule.engine, "grounded");
});

test("validateOrRepairSlmReply repairs off-topic Gemma output missing direct Contact info", () => {
  const repaired = validateOrRepairSlmReply({
    rawReply: "Sorry, I am not sure what Bitcoin will trade for in 2032.",
    userPrompt: "What will Bitcoin price be in 2032?",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(repaired.engine, "grounded");
  assert.equal(repaired.includeContactLinks, true);
  assert.match(repaired.text, new RegExp(SITE.email));
  assert.match(repaired.text, /\+91 9619330780/);
});

test("validateOrRepairSlmReply preserves clean Gemma output and attaches Resume & July 8 Chai links", () => {
  const validResume = validateOrRepairSlmReply({
    rawReply: "You can download Lokesh's latest resume PDF right below or reach him via email anytime!",
    userPrompt: "Drop the resume!",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(validResume.engine, "slm");
  assert.equal(validResume.includeResumeCard, true);

  const validBirthday = validateOrRepairSlmReply({
    rawReply:
      "Happy birthday to Lokesh! Today he turns 27, so feel free to treat him to a Masala Chai in Buy Me a Chai!",
    userPrompt: "When is his birthday?",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
    now: new Date("2026-07-08T10:00:00"),
  });
  assert.equal(validBirthday.engine, "slm");
  assert.equal(validBirthday.includeChaiLink, true);
});

test("computeWordSimilarity and grounded replies remain distinct across conversation turns", () => {
  assert.equal(computeWordSimilarity(WELCOME, WELCOME), 1);
  const r1 = generateGroundedReply("Hey there");
  const r2 = generateGroundedReply("Tell me about his experience", { previousReplies: [r1.text] });
  const r3 = generateGroundedReply("Who is Lokesh outside work?", {
    previousReplies: [r1.text, r2.text],
  });
  assert.notEqual(r1.text, r2.text);
  assert.notEqual(r2.text, r3.text);
  assert.match(r3.text, /Divya Moopanar/);
  assert.match(r3.text, /Yamaha XSR 155/);
});
