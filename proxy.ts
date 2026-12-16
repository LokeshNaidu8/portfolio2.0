import { NextResponse, type NextRequest } from "next/server";
import { isProductionProtectionActive } from "@/lib/envGuard";
import {
  detectAutomatedAgentRequest,
  isPageRouteForContentGate,
} from "@/lib/request-guard";

/**
 * Next.js 16 proxy (middleware):
 * - In development or Google AI Studio preview (`isProductionProtectionActive === false`),
 *   bypasses all filtering, rewrites, and header scrubbing immediately.
 * - In production (`isProductionProtectionActive === true`), routes AI coding agents,
 *   LLM crawlers, CLI fetchers, and headless tools to `/api/plain-content?path=...`
 *   and strips framework-identifying HTTP headers.
 */
const IDENTIFYING_HEADERS = [
  "x-powered-by",
  "server",
  "x-nextjs-cache",
  "x-nextjs-prerender",
  "x-nextjs-stale-time",
  "x-nextjs-matched-path",
  "x-nextjs-rewrites",
] as const;

export function proxy(request: NextRequest) {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || "";

  if (
    !isProductionProtectionActive(host, {
      origin: request.headers.get("origin"),
      referer: request.headers.get("referer"),
    })
  ) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  let response: NextResponse;

  if (isPageRouteForContentGate(pathname)) {
    const detection = detectAutomatedAgentRequest(request.headers);
    if (detection.isAutomated) {
      const rewriteUrl = request.nextUrl.clone();
      rewriteUrl.pathname = "/api/plain-content";
      rewriteUrl.searchParams.set("path", pathname);
      response = NextResponse.rewrite(rewriteUrl);
      response.headers.set("X-Robots-Tag", "noarchive, nosnippet");
      response.headers.set("Cache-Control", "no-store, private");
    } else {
      response = NextResponse.next();
    }
  } else {
    response = NextResponse.next();
  }

  for (const header of IDENTIFYING_HEADERS) {
    response.headers.delete(header);
  }

  // Keep RSC Vary intact only for internal App Router flight fetches;
  // scrub Next.js router header names from standard document responses.
  const isRscRequest =
    request.headers.get("rsc") === "1" ||
    request.headers.has("next-router-state-tree") ||
    request.headers.has("next-router-prefetch");

  if (!isRscRequest) {
    response.headers.set("Vary", "Accept-Encoding");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|assets/).*)"],
};
