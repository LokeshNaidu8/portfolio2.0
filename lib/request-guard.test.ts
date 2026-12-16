import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_AND_SCRAPER_USER_AGENTS,
  detectAutomatedAgentRequest,
  isPageRouteForContentGate,
  isValidSameOriginRequest,
} from "./request-guard";

test("detectAutomatedAgentRequest flags every listed AI agent, CLI tool, and headless UA case-insensitively", () => {
  for (const agent of AI_AND_SCRAPER_USER_AGENTS) {
    const res = detectAutomatedAgentRequest({
      "user-agent": `Mozilla/5.0 (${agent.toLowerCase()}/1.0)`,
      "sec-fetch-dest": "document",
      "sec-fetch-mode": "navigate",
      "accept-language": "en-US,en;q=0.9",
    });
    assert.equal(res.isAutomated, true, `Expected ${agent} to be detected`);
    assert.equal(res.reason, "known-agent-ua");
  }
});

test("detectAutomatedAgentRequest flags requests missing Sec-Fetch-* and Accept-Language headers", () => {
  const res = detectAutomatedAgentRequest({
    "user-agent": "CustomScraper/2.1",
  });
  assert.equal(res.isAutomated, true);
  assert.equal(res.reason, "missing-browser-headers");
});

test("detectAutomatedAgentRequest preserves Googlebot and Bingbot for SEO indexing", () => {
  for (const crawler of [
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  ]) {
    const res = detectAutomatedAgentRequest({
      "user-agent": crawler,
    });
    assert.equal(res.isAutomated, false);
    assert.equal(res.reason, "search-engine");
  }
});

test("detectAutomatedAgentRequest still catches Google-Extended as an AI scraper", () => {
  const res = detectAutomatedAgentRequest({
    "user-agent": "Mozilla/5.0 (compatible; Google-Extended)",
  });
  assert.equal(res.isAutomated, true);
  assert.equal(res.reason, "known-agent-ua");
});

test("detectAutomatedAgentRequest allows normal human browsers with fetch metadata", () => {
  const res = detectAutomatedAgentRequest({
    "user-agent":
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/134.0.0.0 Safari/537.36",
    "sec-fetch-dest": "document",
    "sec-fetch-mode": "navigate",
    "accept-language": "en-IN,en;q=0.9",
  });
  assert.equal(res.isAutomated, false);
  assert.equal(res.reason, "browser");
});

test("isPageRouteForContentGate targets app pages and bypasses static/api/next internals", () => {
  assert.equal(isPageRouteForContentGate("/"), true);
  assert.equal(isPageRouteForContentGate("/work"), true);
  assert.equal(isPageRouteForContentGate("/about"), true);
  assert.equal(isPageRouteForContentGate("/connect"), true);
  assert.equal(isPageRouteForContentGate("/chai"), true);

  assert.equal(isPageRouteForContentGate("/_next/static/chunk.js"), false);
  assert.equal(isPageRouteForContentGate("/api/plain-content"), false);
  assert.equal(isPageRouteForContentGate("/api/razorpay/create-order"), false);
  assert.equal(isPageRouteForContentGate("/assets/aistudio/image.png"), false);
  assert.equal(isPageRouteForContentGate("/robots.txt"), false);
  assert.equal(isPageRouteForContentGate("/favicon.ico"), false);
});

test("isValidSameOriginRequest allows local/AI Studio origins in dev and enforces strict domain checks in production", () => {
  // Development & AI Studio preview allow localhost, AI Studio origins, and originless local calls
  assert.equal(
    isValidSameOriginRequest(
      {
        host: "localhost:3000",
        origin: "http://localhost:3000",
      },
      { nodeEnv: "development" },
    ),
    true,
  );

  assert.equal(
    isValidSameOriginRequest(
      {
        host: "ais-dev-demo.asia-southeast1.run.app",
        origin: "https://aistudio.google.com",
      },
      { nodeEnv: "production" },
    ),
    true,
  );

  assert.equal(
    isValidSameOriginRequest(
      {
        host: "localhost:3000",
      },
      { nodeEnv: "development" },
    ),
    true,
  );

  // Production on live domain strictly validates Origin / Referer against production domain
  assert.equal(
    isValidSameOriginRequest(
      {
        host: "internal:3000",
        "x-forwarded-host": "lokeshnaidu.in",
        origin: "https://www.lokeshnaidu.in",
      },
      { nodeEnv: "production" },
    ),
    true,
  );

  assert.equal(
    isValidSameOriginRequest(
      {
        host: "lokeshnaidu.in",
        referer: "https://lokeshnaidu.in/chai",
      },
      { nodeEnv: "production" },
    ),
    true,
  );

  assert.equal(
    isValidSameOriginRequest(
      {
        host: "lokeshnaidu.in",
        origin: "https://evil-scraper.example.com",
      },
      { nodeEnv: "production" },
    ),
    false,
  );

  assert.equal(
    isValidSameOriginRequest(
      {
        host: "lokeshnaidu.in",
      },
      { nodeEnv: "production" },
    ),
    false,
  );
});
