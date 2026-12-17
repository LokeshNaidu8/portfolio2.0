import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFocusedSlmSystemPrompt,
  cleanSlmOutput,
  computeWordSimilarity,
  retrieveFocusedProfileFacts,
  sanitizeChatHistoryForSlm,
  validateOrRepairSlmReply,
} from "./lokibot-engine";
import { generateGroundedReply } from "./chat-fallback";

const WELCOME =
  "Namaste! I'm LokiBot — Lokesh Naidu's 100% client-side AI sidekick (zero API keys, zero server costs, and strictly allergic to hallucinations). Ask me about his Python & AWS Kinesis/SQS stack, his 5-year career, his hobbies, or hit \"Drop the resume!\"";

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

test("sanitizeChatHistoryForSlm strips welcome text even when id is missing", () => {
  const sanitized = sanitizeChatHistoryForSlm(
    [
      { role: "assistant", content: WELCOME },
      { role: "user", content: "What's his favorite chai?" },
    ],
    WELCOME,
  );
  assert.deepEqual(sanitized, [{ role: "user", content: "What's his favorite chai?" }]);
});

test("buildFocusedSlmSystemPrompt is dramatically smaller than 6.5KB JSON and stays query-focused", () => {
  const expPrompt = buildFocusedSlmSystemPrompt("Tell me about his experience");
  assert.ok(expPrompt.length < 1800, `Expected compact prompt, got ${expPrompt.length} chars`);
  assert.match(expPrompt, /SearchIQ/);
  assert.match(expPrompt, /Jeena & Company/);
  assert.doesNotMatch(expPrompt, /\{"identity":/);

  const funPrompt = retrieveFocusedProfileFacts("Tell me a fun fact about him");
  assert.match(funPrompt, /Fun Facts:/);
  assert.match(funPrompt, /Lew Music|SoundCloud|pre-AI/i);
});

test("cleanSlmOutput removes SmolLM2 chat template tokens and role prefixes", () => {
  const raw = "<|im_start|>assistant\nLokiBot: Lokesh builds real-time pipelines at SearchIQ.<|im_end|>";
  assert.equal(cleanSlmOutput(raw), "Lokesh builds real-time pipelines at SearchIQ.");
});

test("validateOrRepairSlmReply rejects verbatim or near-duplicate welcome message replies", () => {
  const verbatim = validateOrRepairSlmReply({
    rawReply: WELCOME,
    userPrompt: "Tell me about his experience",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(verbatim.engine, "grounded");
  assert.notEqual(verbatim.text, WELCOME);
  assert.match(verbatim.text, /SearchIQ/);

  const paraphrasedWelcome = validateOrRepairSlmReply({
    rawReply:
      "Namaste! I'm LokiBot — Lokesh Naidu's client-side AI sidekick, zero API keys and allergic to hallucinations. Ask me about his Python & AWS Kinesis/SQS stack, 5-year career, hobbies!",
    userPrompt: "Tell me a fun fact about him",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(paraphrasedWelcome.engine, "grounded");
  assert.match(paraphrasedWelcome.text, /Fun fact:/);
});

test("validateOrRepairSlmReply rejects repeats of earlier assistant turns, loops, and leaks", () => {
  const prevReply =
    "Hey! Good to have you here. Lokesh works at SearchIQ as a Software Developer in Mumbai.";

  const repeated = validateOrRepairSlmReply({
    rawReply: prevReply,
    userPrompt: "What's Lokesh's tech stack?",
    previousAssistantReplies: [prevReply],
    welcomeText: WELCOME,
  });
  assert.equal(repeated.engine, "grounded");
  assert.match(repeated.text, /AWS Kinesis\/SQS/);

  const loop = validateOrRepairSlmReply({
    rawReply: "Python and Django and Python and Django and Python and Django and Python and Django.",
    userPrompt: "What's Lokesh's tech stack?",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(loop.engine, "grounded");

  const leakedJson = validateOrRepairSlmReply({
    rawReply: '{"identity": {"name": "Lokesh Naidu"}}',
    userPrompt: "Who is Lokesh?",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(leakedJson.engine, "grounded");

  const staleOpenToWork = validateOrRepairSlmReply({
    rawReply: "Lokesh is currently open to work and actively looking for roles in Mumbai.",
    userPrompt: "Tell me about his experience",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(staleOpenToWork.engine, "grounded");
  assert.doesNotMatch(staleOpenToWork.text, /open to work/i);
});

test("validateOrRepairSlmReply preserves distinct, valid SLM output and attaches UI card flags", () => {
  const valid = validateOrRepairSlmReply({
    rawReply: "You can grab Lokesh's latest resume PDF right below or reach him via email anytime!",
    userPrompt: "Drop the resume!",
    previousAssistantReplies: [],
    welcomeText: WELCOME,
  });
  assert.equal(valid.engine, "slm");
  assert.equal(valid.includeResumeCard, true);
  assert.match(valid.text, /resume PDF/i);
});

test("computeWordSimilarity accurately separates distinct responses from duplicates", () => {
  assert.ok(computeWordSimilarity(WELCOME, WELCOME) === 1);
  const exp = generateGroundedReply("Tell me about his experience").text;
  assert.ok(computeWordSimilarity(WELCOME, exp) < 0.25);
});

test("grounded replies for Hey there, experience, and fun fact are all distinct", () => {
  const r1 = generateGroundedReply("Hey there");
  const r2 = generateGroundedReply("Tell me about his experience", {
    previousReplies: [r1.text],
  });
  const r3 = generateGroundedReply("Tell me a fun fact about him", {
    previousReplies: [r1.text, r2.text],
  });
  const r4 = generateGroundedReply("Tell me another fun fact", {
    previousReplies: [r1.text, r2.text, r3.text],
  });

  assert.notEqual(r1.text, WELCOME);
  assert.notEqual(r1.text, r2.text);
  assert.notEqual(r2.text, r3.text);
  assert.notEqual(r3.text, r4.text);
  assert.match(r1.text, /SearchIQ/);
  assert.match(r2.text, /Jeena & Company/);
  assert.match(r3.text, /Fun fact:/);
  assert.match(r4.text, /Another fun fact:/);
});
