import test from "node:test";
import assert from "node:assert/strict";
import {
  CERTIFICATIONS,
  CHAI_TIERS,
  CONNECT_PLATFORMS,
  CREATIVE_PURSUITS,
  EDUCATION,
  EXPERIENCE,
  FEATURED_PROJECTS,
  getAvailableProjectCategories,
  LANGUAGES,
  NAV,
  SITE,
  STACK,
} from "./site";

test("SITE uses Lokesh Naidu branding and preserves real contact/resume details", () => {
  assert.equal(SITE.name, "Lokesh Naidu");
  assert.equal(SITE.email, "lokeshwaran8799@gmail.com");
  assert.equal(SITE.phone, "+91 9619330780");
  assert.equal(SITE.resumeUrl, "/assets/aistudio/LokeshwaranResume_81d10868.pdf");
  assert.match(SITE.availabilityLabel, /Currently at SearchIQ/i);
  assert.match(SITE.availabilityLabel, /Software Developer/i);
  assert.equal(/open to/i.test(SITE.availabilityLabel), false);
  assert.ok(SITE.wittyHooks.length >= 4);
  for (const hook of SITE.wittyHooks) {
    assert.ok(hook.length <= 42, `Hero wittyHook too long (${hook.length} chars): ${hook}`);
  }
});

test("NAV includes all 5 V2 pages in order", () => {
  assert.deepEqual(
    NAV.map((n) => n.href),
    ["/", "/work", "/about", "/connect", "/chai"],
  );
  assert.deepEqual(
    NAV.map((n) => n.label),
    ["Home", "Work", "About Me", "Connect Me", "Buy me a Chai"],
  );
});

test("EXPERIENCE contains all 3 verified roles from resume", () => {
  assert.equal(EXPERIENCE.length, 3);
  assert.deepEqual(
    EXPERIENCE.map((e) => e.company),
    ["SearchIQ", "Jeena & Company", "Mirats Insights"],
  );
});

test("FEATURED_PROJECTS contains only personal projects and excludes company-owned projects", () => {
  assert.equal(FEATURED_PROJECTS.length, 4);
  assert.equal(
    FEATURED_PROJECTS.some(
      (p) => p.id === "enterprise-logistics-erp" || /Logistics ERP/i.test(p.title),
    ),
    false,
  );
  assert.equal(
    FEATURED_PROJECTS.some(
      (p) => p.id === "people-and-job-portals" || /People's Portal/i.test(p.title),
    ),
    false,
  );

  const availableCategories = getAvailableProjectCategories();
  assert.deepEqual(availableCategories, ["All", "Full-Stack", "AI & 3D"]);
  for (const cat of availableCategories) {
    if (cat === "All") continue;
    assert.ok(
      FEATURED_PROJECTS.some((p) => p.category === cat),
      `Category tab ${cat} must have at least one project`,
    );
  }

  const flagship = FEATURED_PROJECTS[0];
  assert.equal(flagship.id, "notion-craft");
  assert.equal(flagship.title, "NotionCraft");
  assert.equal(flagship.liveUrl, "https://notion-craft.vercel.app/");
  assert.equal(flagship.githubUrl, "https://github.com/LokeshNaidu8/NotionCraft");
  assert.equal(flagship.status, "Under Development");
  assert.equal(flagship.featured, true);
  assert.ok(flagship.highlights && flagship.highlights.length >= 3);
  assert.equal(
    FEATURED_PROJECTS.some((p) => p.id === "adstream-realtime"),
    false,
  );
});

test("CONNECT_PLATFORMS contains all 8 requested platforms including Arratai", () => {
  assert.equal(CONNECT_PLATFORMS.length, 8);
  const names = CONNECT_PLATFORMS.map((p) => p.name);
  for (const required of [
    "LinkedIn",
    "GitHub",
    "Instagram",
    "Facebook",
    "X (Twitter)",
    "Telegram",
    "WhatsApp",
    "Arratai",
  ]) {
    assert.ok(names.includes(required), `Missing platform: ${required}`);
  }
  const linkedinSocial = SITE.socials.find((s) => s.label === "LinkedIn");
  assert.equal(linkedinSocial?.href, "https://www.linkedin.com/in/lokeshwaran-naidu");
  const linkedinCard = CONNECT_PLATFORMS.find((p) => p.id === "linkedin");
  assert.equal(linkedinCard?.href, "https://www.linkedin.com/in/lokeshwaran-naidu");
  assert.equal(linkedinCard?.handle, "in/lokeshwaran-naidu");
});

test("CHAI_TIERS defines exact 4 INR tiers (20, 29, 49, 99)", () => {
  assert.equal(CHAI_TIERS.length, 4);
  assert.deepEqual(
    CHAI_TIERS.map((t) => t.id),
    ["chai", "masala-chai", "ooty-chai", "glenburn-chai"],
  );
  assert.deepEqual(
    CHAI_TIERS.map((t) => t.priceInr),
    [20, 29, 49, 99],
  );
  assert.equal(CHAI_TIERS[0].name, "Chai");
  assert.equal(CHAI_TIERS[1].name, "Masala Chai");
  assert.equal(CHAI_TIERS[2].name, "Special Ooty Chai");
  assert.equal(CHAI_TIERS[3].name, "Glenburn Chai from Darjeeling");
});

test("Education, Certifications, Creative Pursuits, Stack, and Languages are intact", () => {
  assert.equal(EDUCATION.length, 1);
  assert.equal(CERTIFICATIONS.length, 4);
  assert.equal(CREATIVE_PURSUITS.length, 3);
  assert.equal(STACK.length, 8);
  assert.deepEqual(LANGUAGES, ["English", "Tamil", "Hindi", "Marathi"]);
});
