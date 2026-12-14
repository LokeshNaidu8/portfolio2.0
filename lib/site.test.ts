import test from "node:test";
import assert from "node:assert/strict";
import {
  CERTIFICATIONS,
  CREATIVE_PURSUITS,
  EDUCATION,
  EXPERIENCE,
  LANGUAGES,
  PORTFOLIOS,
  PRINCIPLES,
  SITE,
  STACK,
} from "./site";

test("SITE uses Lokesh Naidu branding and verified contact & social links", () => {
  assert.equal(SITE.name, "Lokesh Naidu");
  assert.equal(SITE.firstName, "Lokesh");
  assert.equal(SITE.lastName, "Naidu");
  assert.equal(SITE.email, "lokeshwaran8799@gmail.com");
  assert.equal(SITE.phone, "+91 9619330780");
  assert.equal(SITE.whatsappHref, "https://wa.me/+919619330780");
  assert.equal(SITE.telegramHref, "https://t.me/Lokesh_warren");
  assert.ok(SITE.socials.some((s) => s.href === "https://github.com/LokeshNaidu8"));
  assert.ok(SITE.socials.some((s) => s.href === "https://www.linkedin.com/in/lokesh-naidu-001735184/"));
  assert.ok(SITE.socials.some((s) => s.href === "https://twitter.com/Lokesh_WN"));
  assert.ok(SITE.socials.some((s) => s.href === "https://www.instagram.com/lokesh_warren/"));
  assert.ok(SITE.socials.some((s) => s.href === "https://soundcloud.com/lew-naidu"));
});

test("EXPERIENCE includes all three resume roles with locations and company links", () => {
  assert.equal(EXPERIENCE.length, 3);
  assert.deepEqual(
    EXPERIENCE.map((e) => e.company),
    ["Dinero & Software", "Jeena & Company", "Mirats Insights"],
  );
  for (const item of EXPERIENCE) {
    assert.ok(item.companyUrl.startsWith("https://www.linkedin.com/company/"));
    assert.equal(item.location, "Andheri, Mumbai");
    assert.ok(item.highlights.length >= 3);
  }
});

test("STACK includes all eight categories plus Flask, HTML/CSS/SASS, Git/Bitbucket/Jira", () => {
  assert.equal(STACK.length, 8);
  const allSkills = STACK.flatMap((g) => g.items);
  for (const required of [
    "Claude Code",
    "Python",
    "Django",
    "FastAPI",
    "Flask",
    "React.js",
    "Vue.js",
    "PostgreSQL",
    "MySQL",
    "MS-SQL",
    "Apache Kafka",
    "AWS Kinesis",
    "Apache Pinot",
    "Docker",
    "Unity Software",
    "C#",
  ]) {
    assert.ok(allSkills.includes(required), `Missing required skill: ${required}`);
  }
});

test("EDUCATION, CERTIFICATIONS, CREATIVE_PURSUITS, PORTFOLIOS, and LANGUAGES match resume and old site", () => {
  assert.equal(EDUCATION[0].institution, "Mumbai University");
  assert.equal(EDUCATION[0].college, "N.E.S. Ratnam College, Mumbai");
  assert.equal(EDUCATION[0].score, "8.50 CGPI (80.75%)");

  assert.equal(CERTIFICATIONS.length, 4);
  assert.equal(CERTIFICATIONS[0].institution, "Microsoft Technology");
  assert.ok(CERTIFICATIONS.every((c) => c.certificateUrl?.startsWith("https://lokeshnaidu.pythonanywhere.com/downloadCertificate/")));

  assert.equal(CREATIVE_PURSUITS.length, 3);
  assert.deepEqual(LANGUAGES, ["English", "Tamil", "Hindi", "Marathi"]);
  assert.equal(PORTFOLIOS.length, 2);
});

test("No display references to Lokeshwaran Naidu or legacy placeholders remain", () => {
  const serialized = JSON.stringify({
    SITE: { ...SITE, email: "", resumeUrl: "" },
    EXPERIENCE,
    PORTFOLIOS,
    STACK,
    EDUCATION,
    CERTIFICATIONS,
    CREATIVE_PURSUITS,
    LANGUAGES,
    PRINCIPLES,
  });

  for (const forbidden of [
    "Lokeshwaran",
    "Ledgerline",
    "Halftone",
    "Quiet Hours",
    "Transit Atlas",
    "Frontend engineer",
    "Read.cv",
    "Priya Menon",
    "type specimens",
  ]) {
    assert.equal(
      serialized.includes(forbidden),
      false,
      `Found leftover unwanted content: ${forbidden}`,
    );
  }
});
