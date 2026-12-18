import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGemmaSystemPrompt,
  buildInitialGreeting,
  buildKnowledgeSections,
  computeAgeFromBirthDate,
  getBirthdayContext,
  isLokeshBirthday,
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
  assert.match(regularGreeting.text, /Gemma 3/i);
  assert.match(regularGreeting.text, /SearchIQ/);
  assert.equal(HAS_EMOJI_RE.test(regularGreeting.text), false);
});

test("buildKnowledgeSections merges updated personal bio with site portfolio and excludes company ERP/Peoples Portal showcase entries", () => {
  const sections = buildKnowledgeSections(new Date("2026-12-18T10:00:00"));
  const combined = sections.map((s) => s.content).join("\n");

  assert.match(combined, /Lokeshwaran Naidu/);
  assert.match(combined, /Avengers 'Loki'/);
  assert.match(combined, /8th July 1999/);
  assert.match(combined, /currently 27 years old/i);
  assert.match(combined, /Bhandup, Mumbai Suburban/);
  assert.match(combined, /Trichy, Tamil Nadu/);
  assert.match(combined, /Divya Moopanar/);
  assert.match(combined, /2012/);
  assert.match(combined, /Yamaha XSR 155/);
  assert.match(combined, /Software Developer/);
  assert.match(combined, /SearchIQ/);
  assert.match(combined, /NotionCraft/);
  assert.equal(combined.includes(SITE.email), true);
  assert.equal(combined.includes(SITE.phone), true);
  assert.equal(HAS_EMOJI_RE.test(combined), false);
  for (const project of FEATURED_PROJECTS) {
    assert.ok(combined.includes(project.title), `Missing project ${project.title}`);
  }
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

  const stackPrompt = buildGemmaSystemPrompt(
    "What is his tech stack?",
    new Date("2026-12-18T10:00:00"),
  );
  assert.ok(stackPrompt.length < 4800, `Expected compact prompt, got ${stackPrompt.length} chars`);
  assert.doesNotMatch(stackPrompt, /SPECIAL BIRTHDAY MODE/);
  assert.match(stackPrompt, /BIRTHDAY REFERENCE/);
  assert.equal(HAS_EMOJI_RE.test(stackPrompt), false);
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
