import { NextResponse, type NextRequest } from "next/server";

/**
 * Next.js 16 proxy (middleware) that strips framework-identifying response headers
 * (X-Powered-By, X-Nextjs-*, Server, RSC Vary hints on document loads) so browser
 * fingerprinting extensions like Wappalyzer cannot read stack metadata from HTTP headers.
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
  const response = NextResponse.next();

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
  matcher: ["/((?!_next/static|_next/image|favicon.ico|assets/).*)"],
};
