"use client";

import { usePathname } from "next/navigation";
import { TransitionLink } from "@/components/transition/transition-link";
import { ThemeStudio } from "@/components/theme/theme-studio";
import { NAV, SITE } from "@/lib/site";

export function Navbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-bg/80 backdrop-blur-md">
      <div className="shell flex h-16 items-center justify-between gap-6">
        <TransitionLink
          href="/"
          className="font-display text-lg tracking-tight hover:text-accent-text"
        >
          {SITE.name}
          <span className="text-accent-text">.</span>
        </TransitionLink>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <TransitionLink
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative px-3 py-2 font-mono text-[11px] uppercase tracking-[0.16em] transition-colors ${
                  active ? "text-ink" : "text-muted hover:text-ink"
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-3 -bottom-px h-px bg-accent" />
                )}
              </TransitionLink>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <ThemeStudio />
        </div>
      </div>

      {/* Mobile nav: a single row of routes under the bar. */}
      <nav
        aria-label="Primary mobile"
        className="flex border-t border-line md:hidden"
      >
        {NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <TransitionLink
              key={item.href}
              href={item.href}
              className={`flex-1 border-r border-line py-2.5 text-center font-mono text-[10px] uppercase tracking-[0.16em] last:border-r-0 ${
                active ? "bg-accent text-accent-ink" : "text-muted"
              }`}
            >
              {item.label}
            </TransitionLink>
          );
        })}
      </nav>
    </header>
  );
}
