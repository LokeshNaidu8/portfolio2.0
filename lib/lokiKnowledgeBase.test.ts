import test from "node:test";
import assert from "node:assert/strict";
import {
  COMPACT_LFM_SYSTEM_PROMPT,
  MAX_RAG_TOKEN_BUDGET,
  buildFactCardSystemPrompt,
  buildFactCards,
  buildGemmaSystemPrompt,
  buildInitialGreeting,
  buildKnowledgeSections,
  computeAgeFromBirthDate,
  getBirthdayContext,
  isLokeshBirthday,
  retrieveFactCards,
  retrieveRelevantKnowledgeSections,
  stripEmojis,
} from "./lokiKnowledgeBase";
import { FEATURED_PROJECTS, SITE } from "./site";

const HAS_EMOJI_RE = /\p{Extended_Pictographic}/u;

test("computeAgeFromBirthDate calculates exact age relative to July 8, 1999", () => {
  assert.equal(computeAgeFromBirthDate("1999-07-08", new Date("2026-07-07T12:00:00")), 26);
  assert.equal(computeAgeFromBirthDate("1999-07-08", new Date("2026-07-08T00:05:00")), 27);
  assert.equal(computeAgeFromBirthDate("1999-07-08", new Date("2026-12-18T12:00:00")), 27);
});

test("isLokeshBirthday triggers strictly on July 8", () => {
  assert.equal(isLokeshBirthday(new Date("2026-07-08T09:00:00")), true);
  assert.equal(isLokeshBirthday(new Date("2026-07-07T23:59:00")), false);
  assert.equal(isLokeshBirthday(new Date("2026-07-09T00:01:00")), false);
  assert.equal(isLokeshBirthday(new Date("2026-12-18T09:00:00")), false);
});

test("buildInitialGreeting adapts dynamically on July 8 with Buy Me a Chai invite and zero emojis", () => {
  const bdayGreeting = buildInitialGreeting(new Date("2026-07-08T10:00:00"));
  assert.equal(bdayGreeting.includeChaiLink, true);
  assert.match(bdayGreeting.text, /Happy Birthday/i);
  assert.match(bdayGreeting.text, /27/);
  assert.match(bdayGreeting.text, /Buy Me a Chai/i);
  assert.equal(HAS_EMOJI_RE.test(bdayGreeting.text), false);

  const regularGreeting = buildInitialGreeting(new Date("2026-12-18T10:00:00"));
  assert.equal(regularGreeting.includeChaiLink, false);
  assert.match(regularGreeting.text, /LFM2\.5/i);
  assert.match(regularGreeting.text, /Local AI/i);
  assert.match(regularGreeting.text, /SearchIQ/);
  assert.equal(HAS_EMOJI_RE.test(regularGreeting.text), false);
});

test("buildFactCards organizes all 9 atomic emoji-free topic cards with Lokesh's exact details", () => {
  const cards = buildFactCards(new Date("2026-12-18T10:00:00"));
  assert.deepEqual(
    cards.map((c) => c.id),
    [
      "identity",
      "current_role",
      "experience_resume",
      "tech_stack",
      "projects",
      "personal_family",
      "bike_hobbies",
      "birthday_chai",
      "contact",
    ],
  );
  const combined = cards.map((c) => `${c.content}\n${c.directReply}`).join("\n");
  assert.match(combined, /Lokeshwaran Naidu/);
  assert.match(combined, /Avengers 'Loki'/);
  assert.match(combined, /8th July 1999/);
  assert.match(combined, /Bhandup, Mumbai Suburban/);
  assert.match(combined, /Trichy, Tamil Nadu/);
  assert.match(combined, /Divya Moopanar/);
  assert.match(combined, /2012/);
  assert.match(combined, /Yamaha XSR 155/);
  assert.match(combined, /SearchIQ/);
  assert.match(combined, /NotionCraft/);
  assert.equal(combined.includes(SITE.email), true);
  assert.equal(combined.includes(SITE.phone), true);
  assert.equal(HAS_EMOJI_RE.test(combined), false);
});

test("retrieveFactCards handles casual slang, typos, keeps <= 2 cards and <= 220 tokens, and flags out-of-scope", () => {
  const now = new Date("2026-12-18T10:00:00");

  const wifeRes = retrieveFactCards("ur wife", now);
  assert.equal(wifeRes.isOutOfScope, false);
  assert.ok(wifeRes.cards.length >= 1 && wifeRes.cards.length <= 2);
  assert.equal(wifeRes.cards[0].id, "personal_family");
  assert.ok(wifeRes.estimatedTokens <= MAX_RAG_TOKEN_BUDGET);

  const fromRes = retrieveFactCards("whr u frm", now);
  assert.equal(fromRes.isOutOfScope, false);
  assert.equal(fromRes.cards[0].id, "identity");
  assert.match(fromRes.contextText, /Trichy/);

  const doRes = retrieveFactCards("what u do", now);
  assert.equal(doRes.isOutOfScope, false);
  assert.equal(doRes.cards[0].id, "current_role");
  assert.match(doRes.contextText, /SearchIQ/);

  const bikeRes = retrieveFactCards("ur bike", now);
  assert.equal(bikeRes.isOutOfScope, false);
  assert.equal(bikeRes.cards[0].id, "bike_hobbies");
  assert.match(bikeRes.contextText, /Yamaha XSR 155/);

  const typoExp = retrieveFactCards("tell me expereince", now);
  assert.equal(typoExp.isOutOfScope, false);
  assert.equal(typoExp.cards[0].id, "experience_resume");

  const outOfScope = retrieveFactCards("What will Bitcoin price be in 2032?", now);
  assert.equal(outOfScope.isOutOfScope, true);
  assert.equal(outOfScope.cards.length, 0);
});

test("buildFactCardSystemPrompt uses compact system prompt, <= 220 fact tokens, and Contact fallback", () => {
  const { systemPrompt, retrieval } = buildFactCardSystemPrompt(
    "ur bike",
    new Date("2026-12-18T10:00:00"),
  );
  assert.ok(systemPrompt.startsWith(COMPACT_LFM_SYSTEM_PROMPT));
  assert.ok(retrieval.estimatedTokens <= MAX_RAG_TOKEN_BUDGET);
  assert.match(systemPrompt, /Yamaha XSR 155/);
  assert.equal(HAS_EMOJI_RE.test(systemPrompt), false);

  const oos = buildFactCardSystemPrompt("Quantum gravity equations please", new Date("2026-12-18T10:00:00"));
  assert.equal(oos.retrieval.isOutOfScope, true);
  assert.match(oos.systemPrompt, new RegExp(SITE.email));
  assert.match(oos.systemPrompt, /\+91 9619330780/);
});

test("buildKnowledgeSections preserves full portfolio data and excludes stale availability wording", () => {
  const sections = buildKnowledgeSections(new Date("2026-12-18T10:00:00"));
  const combined = sections.map((s) => s.content).join("\n");
  assert.match(combined, /currently 27 years old/i);
  assert.match(combined, /Software Developer/);
  assert.match(combined, /SearchIQ/);
  for (const project of FEATURED_PROJECTS) {
    assert.ok(combined.includes(project.title), `Missing project ${project.title}`);
  }
  assert.equal(HAS_EMOJI_RE.test(combined), false);
});

test("buildGemmaSystemPrompt stays compact, emoji-free, birthday-aware, and enforces Contact fallback", () => {
  const bdayPrompt = buildGemmaSystemPrompt(
    "When is his birthday?",
    new Date("2026-07-08T10:00:00"),
  );
  assert.match(bdayPrompt, /SPECIAL BIRTHDAY MODE/);
  assert.match(bdayPrompt, /Buy Me a Chai/);
  assert.match(bdayPrompt, new RegExp(SITE.email));
  assert.match(bdayPrompt, /\+91 9619330780/);
  assert.equal(HAS_EMOJI_RE.test(bdayPrompt), false);
});

test("retrieveRelevantKnowledgeSections includes projects when asked about built work", () => {
  const sections = retrieveRelevantKnowledgeSections(
    "What personal projects has he built?",
    new Date("2026-12-18T10:00:00"),
  );
  assert.ok(sections.some((s) => s.id === "projects"));
});

test("stripEmojis removes pictographs while keeping INR currency and dashes intact", () => {
  assert.equal(
    stripEmojis("Chai costs ₹29 — zero API keys 🚀🔥🇮🇳!"),
    "Chai costs ₹29 — zero API keys!",
  );
  const bday = getBirthdayContext(new Date("2026-07-08T08:00:00"));
  assert.equal(bday.isBirthday, true);
});
