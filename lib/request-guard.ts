/**
 * Edge/API request detection and same-origin validation utilities.
 * Pure functions so they can run inside Next.js proxy/Edge or unit tests.
 */

import {
  isLocalOrAiStudioHost,
  isProductionProtectionActive,
  PRODUCTION_ALLOWED_HOSTS,
} from "./envGuard";

export const AI_AND_SCRAPER_USER_AGENTS = [
  "ClaudeBot",
  "Claude-Web",
  "Anthropic-AI",
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "Google-Extended",
  "PerplexityBot",
  "CCBot",
  "Bytespider",
  "Amazonbot",
  "Meta-ExternalAgent",
  "Diffbot",
  "YouBot",
  "curl/",
  "wget/",
  "python-requests",
  "httpx",
  "aiohttp",
  "Go-http-client",
  "HeadlessChrome",
  "Playwright",
  "Puppeteer",
] as const;

const ALLOWED_SEARCH_AND_SOCIAL_RE =
  /\b(Googlebot|Bingbot|WhatsApp|LinkedInBot|Twitterbot|TelegramBot|facebookexternalhit)\b/i;

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const AI_AGENT_UA_REGEX = new RegExp(
  AI_AND_SCRAPER_USER_AGENTS.map(escapeRegexLiteral).join("|"),
  "i",
);

export type HeaderReader =
  | Headers
  | { get(name: string): string | null | undefined }
  | Record<string, string | undefined>;

function readHeader(headers: HeaderReader, name: string): string {
  if (typeof (headers as { get?: unknown }).get === "function") {
    return (
      (headers as { get(n: string): string | null | undefined }).get(name) ??
      ""
    ).trim();
  }
  const lower = name.toLowerCase();
  const record = headers as Record<string, string | undefined>;
  for (const [k, v] of Object.entries(record)) {
    if (k.toLowerCase() === lower && typeof v === "string") {
      return v.trim();
    }
  }
  return "";
}

export interface AgentDetectionResult {
  isAutomated: boolean;
  reason: "known-agent-ua" | "search-or-social" | "browser";
}

/**
 * Determines whether an incoming page request originates from an explicitly matched
 * AI agent, LLM crawler, CLI tool, or headless automation User-Agent.
 * Never blocks requests based on missing Sec-Fetch-* or Accept-Language headers.
 */
export function detectAutomatedAgentRequest(
  headers: HeaderReader,
): AgentDetectionResult {
  const userAgent = readHeader(headers, "user-agent");

  if (!userAgent) {
    return { isAutomated: false, reason: "browser" };
  }

  // Catch explicit AI agent / scraper UAs (including Google-Extended) first
  if (AI_AGENT_UA_REGEX.test(userAgent)) {
    return { isAutomated: true, reason: "known-agent-ua" };
  }

  // Explicitly allow search engine crawlers and social link preview bots
  if (ALLOWED_SEARCH_AND_SOCIAL_RE.test(userAgent)) {
    return { isAutomated: false, reason: "search-or-social" };
  }

  return { isAutomated: false, reason: "browser" };
}

/**
 * Only page document routes should be eligible for the agent plain-content rewrite.
 */
export function isPageRouteForContentGate(pathname: string): boolean {
  if (!pathname || !pathname.startsWith("/")) return false;
  if (
    pathname.startsWith("/api/") ||
    pathname === "/api" ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/assets/") ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/favicon.ico"
  ) {
    return false;
  }

  const lastSegment = pathname.split("/").pop() ?? "";
  if (/\.[a-zA-Z0-9]{1,8}$/.test(lastSegment)) {
    return false;
  }

  return true;
}

/**
 * Immediately skips middleware rewriting for non-GET methods, Next.js App Router
 * RSC/prefetch flight payloads, non-HTML Accept headers, or non-page paths.
 */
export function shouldSkipContentGateForRequest({
  method,
  pathname,
  headers,
}: {
  method: string;
  pathname: string;
  headers: HeaderReader;
}): boolean {
  const upperMethod = method.toUpperCase();
  if (
    upperMethod === "POST" ||
    upperMethod === "PUT" ||
    upperMethod === "DELETE" ||
    upperMethod === "OPTIONS" ||
    upperMethod === "PATCH"
  ) {
    return true;
  }

  if (
    readHeader(headers, "rsc") !== "" ||
    readHeader(headers, "next-router-prefetch") !== "" ||
    readHeader(headers, "next-router-state-tree") !== ""
  ) {
    return true;
  }

  const accept = readHeader(headers, "accept").toLowerCase();
  if (!accept.includes("text/html")) {
    return true;
  }

  return !isPageRouteForContentGate(pathname);
}

function normalizeHostToken(rawHost: string): string {
  const first = rawHost.split(",")[0]?.trim().toLowerCase() ?? "";
  return first;
}

function extractUrlHost(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.host.toLowerCase();
  } catch {
    return "";
  }
}

function extractUrlHostname(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Validates API request origins cleanly:
 * - During development or on Google AI Studio preview hosts, allows `localhost`,
 *   `127.0.0.1`, and AI Studio preview origins without blocking interactive testing.
 * - In production, requires `Origin` or `Referer` matching `lokeshnaidu.in`,
 *   `www.lokeshnaidu.in`, or the active hosted production domain.
 */
export function isValidSameOriginRequest(
  headers: HeaderReader,
  envOverrides?: { nodeEnv?: string; allowAiStudioDev?: string },
): boolean {
  const forwardedHost = normalizeHostToken(readHeader(headers, "x-forwarded-host"));
  const directHost = normalizeHostToken(readHeader(headers, "host"));
  const originHeader = readHeader(headers, "origin");
  const refererHeader = readHeader(headers, "referer");

  const protectionActive = isProductionProtectionActive(forwardedHost || directHost, {
    origin: originHeader,
    referer: refererHeader,
    nodeEnv: envOverrides?.nodeEnv,
    allowAiStudioDev: envOverrides?.allowAiStudioDev,
  });

  if (!protectionActive) {
    // In development or AI Studio preview, allow local and AI Studio origins freely
    if (originHeader) {
      if (isLocalOrAiStudioHost(originHeader)) return true;
      const originHost = extractUrlHost(originHeader);
      const allowedDevHosts = new Set([forwardedHost, directHost].filter(Boolean));
      return Boolean(originHost && allowedDevHosts.has(originHost));
    }
    if (refererHeader) {
      if (isLocalOrAiStudioHost(refererHeader)) return true;
      const refererHost = extractUrlHost(refererHeader);
      const allowedDevHosts = new Set([forwardedHost, directHost].filter(Boolean));
      return Boolean(refererHost && allowedDevHosts.has(refererHost));
    }
    return true;
  }

  const allowedHostnames = new Set<string>(PRODUCTION_ALLOWED_HOSTS);
  for (const h of [forwardedHost, directHost]) {
    if (h) {
      const bare = h.includes(":") ? h.split(":")[0] : h;
      if (bare) allowedHostnames.add(bare);
    }
  }

  if (originHeader) {
    const originHostname = extractUrlHostname(originHeader);
    return Boolean(originHostname && allowedHostnames.has(originHostname));
  }

  if (refererHeader) {
    const refererHostname = extractUrlHostname(refererHeader);
    return Boolean(refererHostname && allowedHostnames.has(refererHostname));
  }

  return false;
}
