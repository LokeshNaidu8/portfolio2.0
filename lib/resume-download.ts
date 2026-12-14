/**
 * Resume PDF download utilities shared by the `/api/resume` Route Handler
 * and the client-side `<ResumeDownloadLink />` component.
 */

export const RESUME_API_URL = "/api/resume";
export const RESUME_PUBLIC_PATH = "/assets/aistudio/LokeshwaranResume_81d10868.pdf";
export const RESUME_FILENAME = "Lokesh_Naidu_Resume.pdf";

export type ResumeDisposition = "attachment" | "inline";

/**
 * Sanitizes a download filename to safe ASCII characters for Content-Disposition headers.
 */
export function sanitizeResumeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "");
  if (!cleaned) return RESUME_FILENAME;
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

/**
 * Builds deterministic HTTP response headers for serving the Resume PDF.
 */
export function buildResumeHeaders(
  byteLength: number,
  disposition: ResumeDisposition = "attachment",
  filename: string = RESUME_FILENAME,
): Record<string, string> {
  const safeName = sanitizeResumeFilename(filename);
  const safeDisposition: ResumeDisposition = disposition === "inline" ? "inline" : "attachment";
  return {
    "Content-Type": "application/pdf",
    "Content-Disposition": `${safeDisposition}; filename="${safeName}"`,
    "Content-Length": String(Math.max(0, Math.floor(byteLength))),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=3600",
  };
}

/**
 * Resolves the requested disposition query param cleanly.
 */
export function resolveResumeDisposition(param: string | null | undefined): ResumeDisposition {
  return param === "inline" ? "inline" : "attachment";
}

/**
 * Triggers a reliable client-side PDF download via same-origin `fetch` + `Blob` URL,
 * which works reliably in both standalone browsers and cross-origin preview iframes
 * where plain static `<a download>` links can be ignored.
 */
export async function triggerResumeDownload(options?: {
  url?: string;
  fallbackUrl?: string;
  filename?: string;
}): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }

  const primaryUrl = options?.url ?? RESUME_API_URL;
  const fallbackUrl = options?.fallbackUrl ?? RESUME_PUBLIC_PATH;
  const filename = sanitizeResumeFilename(options?.filename ?? RESUME_FILENAME);

  const fetchPdfBlob = async (targetUrl: string): Promise<Blob | null> => {
    try {
      const response = await fetch(targetUrl, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) return null;
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength === 0) return null;
      return new Blob([buffer], { type: "application/pdf" });
    } catch {
      return null;
    }
  };

  const blob = (await fetchPdfBlob(primaryUrl)) ?? (await fetchPdfBlob(fallbackUrl));

  if (blob) {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = "noopener noreferrer";
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 2000);
    return true;
  }

  // Last-resort fallback: navigate directly to the attachment endpoint
  window.location.assign(primaryUrl);
  return true;
}
