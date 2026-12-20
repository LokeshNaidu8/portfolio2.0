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
  "Namaste! I'm Tesseract, Lokeshwaran 'Loki' Naidu's 100% client-side browser assistant with instant grounded answers and optional Local AI (LFM2.5-350M or browser-native AI). Ask me about his Software Developer role at SearchIQ, his Python and AWS Kinesis/SQS stack, his personal story and hobbies, his projects, or say \"Drop the resume!\"";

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

test("buildFocusedSlmSystemPrompt injects compact top 1-2 fact cards without prompt bloat", () => {
  const expPrompt = buildFocusedSlmSystemPrompt("Tell me about his experience");
  assert.match(expPrompt, /SearchIQ/);
  assert.match(expPrompt, /Jeena & Company/);
  assert.doesNotMatch(expPrompt, /\{"identity":/);
  assert.ok(expPrompt.length < 1300, `Expected compact LFM2.5 prompt, got ${expPrompt.length} chars`);

  const funFacts = retrieveFocusedProfileFacts("Tell me a fun fact about him");
  assert.match(funFacts, /Yamaha XSR 155/);
  assert.match(funFacts, /Lew Music|SoundCloud/i);
});

test("cleanSlmOutput removes LFM2.5, ChatML, Gemma 3 special tokens, think blocks, loops, and emojis", () => {
  const gemmaRaw =
    "<bos><start_of_turn>model\nTesseract: Lokesh builds real-time pipelines at SearchIQ 🚀.<end_of_turn><eos>";
  assert.equal(cleanSlmOutput(gemmaRaw), "Lokesh builds real-time pipelines at SearchIQ.");

  const lfmRaw =
    "<|startoftext|><|im_start|>assistant\n<think>internal thought</think>Lokesh rides a Yamaha XSR 155 around Mumbai. Lokesh rides a Yamaha XSR 155 around Mumbai.<|im_end|><|endoftext|>";
  assert.equal(cleanSlmOutput(lfmRaw), "Lokesh rides a Yamaha XSR 155 around Mumbai.");
});

test("computeDownloadProgressPercent aggregates initiate/progress/done multi-file downloads monotonically up to 95%", () => {
  const fileMap = new Map<string, FileProgressEntry>();

  const pIgnore = computeDownloadProgressPercent(fileMap, { status: "initiate" });
  assert.equal(pIgnore, 0);
  assert.equal(fileMap.size, 0);

  const p0 = computeDownloadProgressPercent(fileMap, {
    status: "initiate",
    file: "onnx/model_q4.onnx",
  });
  assert.equal(p0, 0);

  const p1 = computeDownloadProgressPercent(
    fileMap,
    { status: "progress", file: "onnx/model_q4.onnx", loaded: 500, total: 1000 },
    p0,
  );
  assert.equal(p1, Math.round(0.5 * 95));

  const p2 = computeDownloadProgressPercent(
    fileMap,
    { status: "done", file: "onnx/model_q4.onnx" },
    p1,
  );
  assert.equal(p2, 95);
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

test("validateOrRepairSlmReply rejects duplicates, loops, garbled text, leaked rules, and stale open-to-work copy", () => {
  const verbatim = validateOrRepairSlmReply({
    rawReply: WELCOME,
    userPrompt: "Tell me about his experience",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(verbatim.engine, "grounded");
  assert.notEqual(verbatim.text, WELCOME);
  assert.match(verbatim.text, /SearchIQ/);

  const garbled = validateOrRepairSlmReply({
    rawReply: "###$$$%%%^^^&&&***((()))!!!",
    userPrompt: "ur bike",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(garbled.engine, "grounded");
  assert.match(garbled.text, /Yamaha XSR 155/);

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
    rawReply: "Never invent facts, never repeat the prompt, and never use emojis.",
    userPrompt: "Who is Lokesh?",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(leakedRule.engine, "grounded");
});

test("validateOrRepairSlmReply repairs off-topic output missing direct Contact info", () => {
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

test("grounded replies answer casual shorthand accurately and stay distinct across turns", () => {
  assert.equal(computeWordSimilarity(WELCOME, WELCOME), 1);
  assert.match(generateGroundedReply("ur wife").text, /Divya Moopanar/);
  assert.match(generateGroundedReply("whr u frm").text, /Trichy/);
  assert.match(generateGroundedReply("what u do").text, /SearchIQ/);
  assert.match(generateGroundedReply("ur bike").text, /Yamaha XSR 155/);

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
