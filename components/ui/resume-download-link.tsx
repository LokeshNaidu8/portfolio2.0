"use client";

import { useEffect, useRef, useState } from "react";
import {
  RESUME_API_URL,
  RESUME_FILENAME,
  RESUME_PUBLIC_PATH,
  triggerResumeDownload,
} from "@/lib/resume-download";
import { triggerHaptic } from "@/lib/haptics";

type DownloadStatus = "idle" | "downloading" | "done";

type ResumeDownloadLinkProps = {
  children: React.ReactNode;
  className?: string;
  filename?: string;
  showInlineStatus?: boolean;
  "aria-label"?: string;
};

/**
 * Reliable Resume PDF download link backed by `/api/resume` (`Content-Disposition: attachment`)
 * plus a client-side `fetch` + `Blob` object URL trigger so downloads work cleanly across both
 * standard browser tabs and embedded preview iframes.
 */
export function ResumeDownloadLink({
  children,
  className = "",
  filename = RESUME_FILENAME,
  showInlineStatus = false,
  "aria-label": ariaLabel,
}: ResumeDownloadLinkProps) {
  const [status, setStatus] = useState<DownloadStatus>("idle");
  const resetTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Allow middle-click / Cmd+click / Ctrl+click to use native href="/api/resume"
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }

    e.preventDefault();
    if (status === "downloading") return;

    setStatus("downloading");
    triggerHaptic("select");
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    try {
      await triggerResumeDownload({
        url: RESUME_API_URL,
        fallbackUrl: RESUME_PUBLIC_PATH,
        filename,
      });
      setStatus("done");
      triggerHaptic("success");
    } catch {
      setStatus("idle");
      triggerHaptic("error");
    } finally {
      resetTimerRef.current = window.setTimeout(() => {
        setStatus("idle");
      }, 2200);
    }
  };

  return (
    <a
      href={RESUME_API_URL}
      download={filename}
      onClick={handleClick}
      aria-label={ariaLabel}
      aria-busy={status === "downloading" ? "true" : undefined}
      data-resume-status={status}
      className={`tactile-press ${className}`.trim()}
    >
      {children}
      {showInlineStatus && status === "downloading" && (
        <span className="ml-1.5 font-mono text-[11px] opacity-75">Downloading…</span>
      )}
      {showInlineStatus && status === "done" && (
        <span className="ml-1.5 font-mono text-[11px] text-emerald-500">Saved ✓</span>
      )}
    </a>
  );
}
