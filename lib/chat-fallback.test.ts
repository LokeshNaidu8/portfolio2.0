import test from "node:test";
import assert from "node:assert/strict";
import { generateGroundedReply } from "./chat-fallback";
import { buildSystemPrompt, LOKESH_PROFILE } from "./lokeshProfile";

test("system prompt embeds strict anti-hallucination rules and Lokesh profile", () => {
  const prompt = buildSystemPrompt();
  assert.match(prompt, /STRICT GROUNDING RULES/);
  assert.match(prompt, /Lokesh Naidu/);
  assert.match(prompt, /SearchIQ/);
});

test("resume query returns resume card flag, SearchIQ status, and real contact info", () => {
  const res = generateGroundedReply("Drop the resume!");
  assert.equal(res.includeResumeCard, true);
  assert.match(res.text, /SearchIQ/);
  assert.match(res.text, /Software Developer/);
  assert.equal(/open to|looking for/i.test(res.text), false);
  assert.match(res.text, new RegExp(LOKESH_PROFILE.identity.email));
});

test("chai query triggers 3D chai link flag", () => {
  const res = generateGroundedReply("What's his favorite chai?");
  assert.equal(res.includeChaiLink, true);
  assert.match(res.text, /Masala Chai/i);
});

test("tech stack query returns real skills without inventing unrelated ones", () => {
  const res = generateGroundedReply("What's Lokesh's tech stack?");
  assert.match(res.text, /Python/);
  assert.match(res.text, /AWS Kinesis\/SQS/);
  assert.match(res.text, /PostgreSQL/);
});

test("experience query mentions all three employers", () => {
  const res = generateGroundedReply("Tell me about his experience");
  assert.match(res.text, /SearchIQ/);
  assert.match(res.text, /Jeena & Company/);
  assert.match(res.text, /Mirats Insights/);
});

test("off-topic query triggers strict anti-hallucination deflection", () => {
  const res = generateGroundedReply("What will Bitcoin price be in 2032?");
  assert.match(res.text, /outside Lokesh's verified JSON knowledge base/i);
  assert.equal(res.includeResumeCard, undefined);
});
