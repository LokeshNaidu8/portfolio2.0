import test from "node:test";
import assert from "node:assert/strict";
import { generateGroundedReply } from "./chat-fallback";
import { buildSystemPrompt, LOKESH_PROFILE } from "./lokeshProfile";
import { SITE } from "./site";

const HAS_EMOJI_RE = /\p{Extended_Pictographic}/u;

test("system prompt embeds strict anti-hallucination rules, email/phone fallback, and Lokesh bio", () => {
  const prompt = buildSystemPrompt();
  assert.match(prompt, /STRICT GROUNDING RULES/);
  assert.match(prompt, /Lokeshwaran Naidu/);
  assert.match(prompt, /Divya Moopanar/);
  assert.match(prompt, /Yamaha XSR 155/);
  assert.match(prompt, /SearchIQ/);
  assert.match(prompt, new RegExp(SITE.email));
});

test("personal bio questions return Divya Moopanar, Yamaha XSR 155, Bhandup/Trichy, and nickname without emojis", () => {
  const wife = generateGroundedReply("Is Lokesh married? Tell me about his wife");
  assert.match(wife.text, /Divya Moopanar/);
  assert.match(wife.text, /2012/);
  assert.equal(HAS_EMOJI_RE.test(wife.text), false);

  const bike = generateGroundedReply("What motorcycle does he ride?");
  assert.match(bike.text, /Yamaha XSR 155/);
  assert.equal(HAS_EMOJI_RE.test(bike.text), false);

  const roots = generateGroundedReply("Where does he live and where is his native place?");
  assert.match(roots.text, /Bhandup, Mumbai Suburban/);
  assert.match(roots.text, /Trichy, Tamil Nadu/);

  const name = generateGroundedReply("What is his full name and nickname?");
  assert.match(name.text, /Lokeshwaran Naidu/);
  assert.match(name.text, /Avengers 'Loki'/);
});

test("dynamic July 8 birthday check celebrates on July 8 with Chai link and shares age normally otherwise", () => {
  const onBday = generateGroundedReply("When is his birthday?", {
    now: new Date("2026-07-08T11:00:00"),
  });
  assert.equal(onBday.includeChaiLink, true);
  assert.match(onBday.text, /birthday/i);
  assert.match(onBday.text, /27/);
  assert.match(onBday.text, /Buy Me a Chai/i);

  const onOtherDay = generateGroundedReply("When is his birthday?", {
    now: new Date("2026-12-18T11:00:00"),
  });
  assert.equal(onOtherDay.includeChaiLink, undefined);
  assert.match(onOtherDay.text, /8th July 1999/);
  assert.match(onOtherDay.text, /27 years old/);
});

test("resume query returns resume card flag, SearchIQ status, and real contact links", () => {
  const res = generateGroundedReply("Drop the resume!");
  assert.equal(res.includeResumeCard, true);
  assert.equal(res.includeContactLinks, true);
  assert.match(res.text, /SearchIQ/);
  assert.match(res.text, /Software Developer/);
  assert.equal(/open to|looking for/i.test(res.text), false);
  assert.match(res.text, new RegExp(LOKESH_PROFILE.identity.email));
});

test("projects, chai, tech stack, and experience queries match verified portfolio data cleanly", () => {
  const proj = generateGroundedReply("Tell me about his personal projects");
  assert.match(proj.text, /NotionCraft/);
  assert.doesNotMatch(proj.text, /Logistics ERP|People's Portal/i);

  const chai = generateGroundedReply("What's his favorite chai?");
  assert.equal(chai.includeChaiLink, true);
  assert.match(chai.text, /Masala Chai/i);

  const stack = generateGroundedReply("What's Lokesh's tech stack?");
  assert.match(stack.text, /Python/);
  assert.match(stack.text, /AWS Kinesis\/SQS/);
  assert.match(stack.text, /PostgreSQL/);

  const exp = generateGroundedReply("Tell me about his experience");
  assert.match(exp.text, /SearchIQ/);
  assert.match(exp.text, /Jeena & Company/);
  assert.match(exp.text, /Mirats Insights/);
});

test("off-topic query triggers strict Contact fallback with email & phone links and zero emojis", () => {
  const res = generateGroundedReply("What will Bitcoin price be in 2032?");
  assert.equal(res.includeContactLinks, true);
  assert.equal(res.isOutOfScopeFallback, true);
  assert.equal(res.includeResumeCard, undefined);
  assert.match(res.text, new RegExp(SITE.email));
  assert.match(res.text, /\+91 9619330780/);
  assert.equal(HAS_EMOJI_RE.test(res.text), false);
});
