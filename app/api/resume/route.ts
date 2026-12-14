import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import {
  buildResumeHeaders,
  resolveResumeDisposition,
  RESUME_FILENAME,
} from "@/lib/resume-download";

export const runtime = "nodejs";

const RESUME_DISK_PATH = path.join(
  process.cwd(),
  "public",
  "assets",
  "aistudio",
  "LokeshwaranResume_81d10868.pdf",
);

export async function GET(request: NextRequest) {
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
