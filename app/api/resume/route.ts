import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { isProductionProtectionActive } from "@/lib/envGuard";
import { createRateLimiter, extractClientIp } from "@/lib/rate-limit";
import { isValidSameOriginRequest } from "@/lib/request-guard";
import {
  buildResumeHeaders,
  resolveResumeDisposition,
  RESUME_FILENAME,
} from "@/lib/resume-download";

export const runtime = "nodejs";

const resumeRateLimiter = createRateLimiter({ maxRequests: 30, windowMs: 60_000 });

const RESUME_DISK_PATH = path.join(
  process.cwd(),
  "public",
  "assets",
  "aistudio",
  "LokeshwaranResume_81d10868.pdf",
);

export async function GET(request: NextRequest) {
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  const protectionActive = isProductionProtectionActive(host, {
    origin: request.headers.get("origin"),
    referer: request.headers.get("referer"),
  });

  if (protectionActive) {
    if (request.headers.get("origin") && !isValidSameOriginRequest(request.headers)) {
      return NextResponse.json(
        { error: "Forbidden: invalid request origin." },
        { status: 403 },
      );
    }

    const clientIp = extractClientIp(request.headers);
    const rateDecision = resumeRateLimiter.check(`resume:${clientIp}`);
    if (!rateDecision.allowed) {
      return NextResponse.json(
        { error: "Too many download requests. Please retry shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(rateDecision.retryAfterSeconds) },
        },
      );
    }
  }

  try {
    const pdfBuffer = await readFile(RESUME_DISK_PATH);
    const disposition = resolveResumeDisposition(
      request.nextUrl.searchParams.get("disposition"),
    );
    const headers = buildResumeHeaders(pdfBuffer.byteLength, disposition, RESUME_FILENAME);

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "Resume PDF could not be located." },
      { status: 404 },
    );
  }
}
