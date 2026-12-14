"use client";

import { TransitionLink } from "@/components/transition/transition-link";
import { ResumeDownloadLink } from "@/components/ui/resume-download-link";
import { usePalette } from "@/components/theme/theme-context";
import { NAV, SITE } from "@/lib/site";

export function Footer() {
  const { mode, toggleMode, mounted } = usePalette();

  return (
    <footer className="mt-16 border-t border-line bg-surface/60">
      <div className="shell grid gap-10 py-14 md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Built with Pythonic grit, 3D mischief, and{" "}
            <span className="text-gradient-shimmer">cutting Masala Chai.</span>
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
            <a
              href={`mailto:${SITE.email}`}
              className="kinetic-underline pb-0.5 transition-colors hover:text-ink"
            >
              {SITE.email}
            </a>
            <a
              href={SITE.phoneHref}
              className="kinetic-underline pb-0.5 transition-colors hover:text-ink"
            >
              {SITE.phone}
            </a>
          </div>
        </div>

        <nav aria-label="Footer navigation" className="md:col-span-3">
          <p className="text-xs font-semibold text-muted">Pages</p>
          <ul className="mt-4 space-y-2.5">
            {NAV.map((n) => (
              <li key={n.href}>
                <TransitionLink
                  href={n.href}
                  className="kinetic-underline text-sm text-muted transition-colors hover:text-accent-text"
                >
                  {n.label}
                </TransitionLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-4">
          <p className="text-xs font-semibold text-muted">Quick Links</p>
          <ul className="mt-4 space-y-2.5">
            {SITE.socials.map((s) => (
              <li key={s.label}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  className="kinetic-underline text-sm text-muted transition-colors hover:text-accent-text"
                >
                  {s.label}
                </a>
              </li>
            ))}
            <li>
              <ResumeDownloadLink
                filename={SITE.resumeDownloadName}
                showInlineStatus
                className="kinetic-underline inline-flex items-center text-sm font-medium text-accent-text transition-colors hover:text-ink"
              >
                Download Resume (PDF)
              </ResumeDownloadLink>
            </li>
          </ul>
        </div>
      </div>

      <div className="shell flex flex-wrap items-center justify-between gap-4 border-t border-line py-5 pb-16 text-xs text-muted sm:pb-5 sm:pr-44">
        <span>
          © {new Date().getFullYear()} {SITE.name} · {SITE.location}
        </span>
        <button
          type="button"
          onClick={toggleMode}
          className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent-text"
        >
          {mounted ? (mode === "dark" ? "Switch to light mode" : "Switch to dark mode") : "Theme"}
        </button>
      </div>
    </footer>
  );
}
