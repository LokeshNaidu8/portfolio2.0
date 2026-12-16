import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_AND_SCRAPER_USER_AGENTS,
  detectAutomatedAgentRequest,
  isPageRouteForContentGate,
  isValidSameOriginRequest,
  shouldSkipContentGateForRequest,
} from "./request-guard";

test("detectAutomatedAgentRequest flags every listed AI agent, CLI tool, and headless UA case-insensitively", () => {
  for (const agent of AI_AND_SCRAPER_USER_AGENTS) {
    const res = detectAutomatedAgentRequest({
      "user-agent": `Mozilla/5.0 (${agent.toLowerCase()}/1.0)`,
    });
    assert.equal(res.isAutomated, true, `Expected ${agent} to be detected`);
    assert.equal(res.reason, "known-agent-ua");
  }
});

test("detectAutomatedAgentRequest NEVER blocks normal browsers even when Sec-Fetch-* or Accept-Language headers are absent", () => {
  const privacyBrowser = detectAutomatedAgentRequest({
    "user-agent":
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
  });
  assert.equal(privacyBrowser.isAutomated, false);
  assert.equal(privacyBrowser.reason, "browser");

  const emptyMetadata = detectAutomatedAgentRequest({
    "user-agent": "CustomPrivacyExtension/1.0",
  });
  assert.equal(emptyMetadata.isAutomated, false);
  assert.equal(emptyMetadata.reason, "browser");
});

test("detectAutomatedAgentRequest preserves search crawlers and social link preview bots", () => {
  for (const crawler of [
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
    "WhatsApp/2.23.20.0 A",
    "LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)",
    "Twitterbot/1.0",
    "TelegramBot (like TwitterBot)",
    "facebookexternalhit/1.1",
  ]) {
    const res = detectAutomatedAgentRequest({
      "user-agent": crawler,
    });
    assert.equal(res.isAutomated, false);
    assert.equal(res.reason, "search-or-social");
  }
});

test("detectAutomatedAgentRequest still catches Google-Extended as an AI scraper", () => {
  const res = detectAutomatedAgentRequest({
    "user-agent": "Mozilla/5.0 (compatible; Google-Extended)",
  });
  assert.equal(res.isAutomated, true);
  assert.equal(res.reason, "known-agent-ua");
});

test("shouldSkipContentGateForRequest skips RSC payloads, non-HTML Accept headers, and non-GET methods", () => {
  assert.equal(
    shouldSkipContentGateForRequest({
      method: "GET",
      pathname: "/work",
      headers: { rsc: "1", accept: "text/html" },
    }),
    true,
  );
  assert.equal(
    shouldSkipContentGateForRequest({
      method: "GET",
      pathname: "/work",
      headers: { "next-router-prefetch": "1", accept: "text/html" },
    }),
    true,
  );
  assert.equal(
    shouldSkipContentGateForRequest({
      method: "GET",
      pathname: "/work",
      headers: { "next-router-state-tree": "%5B%5D", accept: "text/html" },
    }),
    true,
  );
  assert.equal(
    shouldSkipContentGateForRequest({
      method: "GET",
      pathname: "/work",
      headers: { accept: "application/json" },
    }),
    true,
  );
  assert.equal(
    shouldSkipContentGateForRequest({
      method: "POST",
      pathname: "/work",
      headers: { accept: "text/html" },
    }),
    true,
  );
  assert.equal(
    shouldSkipContentGateForRequest({
      method: "GET",
      pathname: "/work",
      headers: { accept: "text/html,application/xhtml+xml" },
    }),
    false,
  );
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
