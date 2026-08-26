"use client";

import { TransitionLink } from "@/components/transition/transition-link";
import { usePalette } from "@/components/theme/theme-context";
import { NAV, SITE } from "@/lib/site";

export function Footer() {
  const { mode, toggleMode, mounted } = usePalette();

  return (
    <footer className="border-t border-line">
      <div className="shell grid gap-10 py-14 md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="font-display text-title">Let's build something quiet.</p>
          <a
            href={`mailto:${SITE.email}`}
            className="mt-4 inline-block border-b border-line pb-0.5 text-sm text-muted transition-colors hover:border-ink hover:text-ink"
          >
            {SITE.email}
          </a>
        </div>

        <nav aria-label="Footer" className="md:col-span-3">
          <span className="eyebrow">Pages</span>
          <ul className="mt-4 space-y-2">
            {NAV.map((n) => (
              <li key={n.href}>
                <TransitionLink href={n.href} className="text-sm text-muted hover:text-ink">
                  {n.label}
                </TransitionLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-4">
          <span className="eyebrow">Elsewhere</span>
          <ul className="mt-4 space-y-2">
            {SITE.socials.map((s) => (
              <li key={s.label}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-muted hover:text-ink"
                >
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="shell flex flex-wrap items-center justify-between gap-4 border-t border-line py-5">
        <span className="font-mono text-[11px] text-muted">
          © {new Date().getFullYear()} {SITE.name}
        </span>
        <button
          onClick={toggleMode}
          className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted hover:text-ink"
        >
          {mounted ? (mode === "dark" ? "Switch to light" : "Switch to dark") : "Theme"}
        </button>
      </div>
    </footer>
  );
}
