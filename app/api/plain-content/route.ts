import { NextResponse, type NextRequest } from "next/server";
import { renderPlainPortfolioHtml } from "@/lib/plain-content";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const targetPath = request.nextUrl.searchParams.get("path") ?? "/";
  const html = renderPlainPortfolioHtml(targetPath);

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Robots-Tag": "noarchive, nosnippet",
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
