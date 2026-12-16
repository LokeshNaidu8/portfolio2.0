import { NextResponse, type NextRequest } from "next/server";
import { isProductionProtectionActive } from "@/lib/envGuard";
import {
  detectAutomatedAgentRequest,
  shouldSkipContentGateForRequest,
} from "@/lib/request-guard";

/**
 * Next.js 16 proxy (middleware):
 * - In development or Google AI Studio preview (`isProductionProtectionActive === false`),
 *   bypasses immediately with NextResponse.next().
 * - In production, skips all RSC/prefetch/non-HTML/mutation requests and strictly
 *   rewrites only explicitly matched AI agent & CLI scraper User-Agents to
 *   `/api/plain-content?path=...`. Normal browsers always receive the full app cleanly.
 */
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

  if (
    shouldSkipContentGateForRequest({
      method: request.method,
      pathname,
      headers: request.headers,
    })
  ) {
    return NextResponse.next();
  }

  const detection = detectAutomatedAgentRequest(request.headers);
  if (detection.isAutomated) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = "/api/plain-content";
    rewriteUrl.searchParams.set("path", pathname);
    const response = NextResponse.rewrite(rewriteUrl);
    response.headers.set("X-Robots-Tag", "noarchive, nosnippet");
    response.headers.set("Cache-Control", "no-store, private");
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)"],
};
