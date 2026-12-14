"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { TransitionLink } from "@/components/transition/transition-link";
import { Magnetic } from "@/components/ui/magnetic";
import { SITE } from "@/lib/site";

function LocalTime() {
  const [time, setTime] = useState<string | null>(null);

  useEffect(() => {
    const tick = () =>
      setTime(
        new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: SITE.timezone,
        }).format(new Date()),
      );
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  // Rendered only after mount so the server and client never disagree.
  return <span className="tabular-nums">{time ?? "--:--"}</span>;
}

export function Hero() {
  const scope = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const tl = gsap.timeline({ delay: 0.45 });
      tl.fromTo(
        "[data-hero-line] > span",
        { yPercent: 115 },
        { yPercent: 0, duration: 1.1, ease: "power4.out", stagger: 0.09 },
      )
        .fromTo(
          "[data-hero-meta]",
          { opacity: 0, y: 16 },
          { opacity: 1, y: 0, duration: 0.8, ease: "power3.out", stagger: 0.08 },
          "-=0.65",
        )
        .fromTo(
          "[data-hero-swatch]",
          { scaleX: 0 },
          { scaleX: 1, duration: 0.9, ease: "power3.inOut", stagger: 0.06, transformOrigin: "left" },
          "-=0.6",
        );
    },
    { scope },
  );

  return (
    <section ref={scope} className="shell pb-20 pt-16 md:pb-28 md:pt-24">
      <div data-hero-meta className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-2 leading-relaxed">
        <span className="inline-flex items-center gap-2.5">
          <span className="relative flex h-1.5 w-1.5 shrink-0">
            <span className="absolute inset-0 animate-ping rounded-full bg-accent" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-accent" />
          </span>
          <span>{SITE.available ? SITE.availabilityLabel : "Currently booked"}</span>
        </span>
        <span className="hidden h-px w-8 bg-line sm:inline-block" />
        <span>
          {SITE.location} · <LocalTime />
        </span>
      </div>

      <h1 className="mt-8 font-display text-display">
        <span data-hero-line className="clip-line">
          <span className="block">{SITE.firstName}</span>
        </span>
        <span data-hero-line className="clip-line">
          <span className="block text-accent-text">{SITE.lastName}</span>
        </span>
      </h1>

      <p data-hero-meta className="eyebrow mt-5 leading-relaxed text-ink/80">
        {SITE.subtitle} · {SITE.role}
      </p>

      <div className="mt-8 grid gap-10 border-t border-line pt-8 md:grid-cols-12">
        <p data-hero-meta className="max-w-[62ch] text-lede md:col-span-7">
          {SITE.intro}
        </p>

        <div data-hero-meta className="md:col-span-5 md:pl-6">
          <span className="eyebrow">Currently</span>
          <p className="mt-3 text-sm leading-relaxed text-muted">{SITE.currently}</p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Magnetic>
              <TransitionLink
                href="/work"
                className="inline-block bg-accent px-5 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-ink transition-opacity hover:opacity-90"
              >
                See experience
              </TransitionLink>
            </Magnetic>
            <Magnetic>
              <TransitionLink
                href="/contact"
                className="inline-block border border-line px-5 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-muted transition-colors hover:border-ink hover:text-ink"
              >
                Get in touch
              </TransitionLink>
            </Magnetic>
            <a
              href={SITE.resumeUrl}
              download={SITE.resumeDownloadName}
              className="inline-block border border-line px-5 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-muted transition-colors hover:border-ink hover:text-ink"
            >
              Resume PDF
            </a>
          </div>
        </div>
      </div>

      {/* The palette bar: a quiet nod to the theme engine driving the page. */}
      <div className="mt-14 flex h-1.5 gap-1" aria-hidden>
        {["--accent", "--line", "--muted", "--ink", "--accent"].map((v, i) => (
          <span
            key={i}
            data-hero-swatch
            className="h-full flex-1"
            style={{ background: `hsl(var(${v}))` }}
          />
        ))}
      </div>
    </section>
  );
}
