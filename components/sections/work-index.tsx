"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { TransitionLink } from "@/components/transition/transition-link";
import { EXPERIENCE, type ExperienceItem } from "@/lib/site";

gsap.registerPlugin(useGSAP, ScrollTrigger);

function Row({ item, expanded }: { item: ExperienceItem; expanded: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const hover = useRef<gsap.core.Timeline | null>(null);

  useGSAP(
    () => {
      gsap.set(fill.current, { scaleY: 0, transformOrigin: "bottom center" });

      const tl = gsap
        .timeline({ paused: true, defaults: { duration: 0.45, ease: "power3.out" } })
        .to(fill.current, { scaleY: 1 }, 0);
      const arrows = row.current!.querySelectorAll("[data-arrow]");
      if (arrows.length > 0) {
        tl.to(arrows, { x: 6 }, 0);
      }
      hover.current = tl;
    },
    { scope: row },
  );

  const enter = () => hover.current?.timeScale(1).play();
  const leave = () => hover.current?.timeScale(1.4).reverse();

  const content = (
    <div className="relative grid grid-cols-12 items-baseline gap-4 px-1 py-7 md:py-9">
      <div className="col-span-12 space-y-1.5 md:col-span-3">
        <span className="block font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
          {item.period}
        </span>
        <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-muted/80">
          {item.location}
        </span>
        <span className="inline-block border border-line px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-accent-text">
          {item.tag}
        </span>
      </div>

      <div className="col-span-12 md:col-span-5">
        {expanded ? (
          <h3 className="font-display text-2xl tracking-tight md:text-3xl">
            <a
              href={item.companyUrl}
              target="_blank"
              rel="noreferrer"
              className="transition-colors hover:text-accent-text"
            >
              {item.company}
            </a>
          </h3>
        ) : (
          <h3 className="font-display text-2xl tracking-tight md:text-3xl">{item.company}</h3>
        )}
        <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-text">
          {item.role}
        </p>
        <p className="mt-2.5 text-sm text-muted">{item.summary}</p>
        {expanded && (
          <ul className="mt-5 max-w-[62ch] space-y-2.5 text-sm leading-relaxed">
            {item.highlights.map((point) => (
              <li key={point} className="flex gap-2.5">
                <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-accent-text" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div
        className={`col-span-12 flex flex-wrap gap-x-3.5 gap-y-1.5 md:col-start-9 ${
          expanded ? "md:col-span-4" : "md:col-span-3"
        }`}
      >
        {item.stack.map((s) => (
          <span key={s} className="font-mono text-[11px] text-muted">
            {s}
          </span>
        ))}
      </div>

      {!expanded && (
        <span
          data-arrow
          aria-hidden
          className="col-span-1 hidden justify-self-end font-mono text-sm text-muted md:block"
        >
          →
        </span>
      )}
    </div>
  );

  return (
    <div
      ref={row}
      onPointerEnter={enter}
      onPointerLeave={leave}
      data-work-row
      className="group relative border-b border-line"
    >
      <span
        ref={fill}
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-accent/25"
      />
      {expanded ? (
        content
      ) : (
        <TransitionLink
          href="/work"
          aria-label={`View full details for ${item.company} — ${item.role}`}
          className="block"
        >
          {content}
        </TransitionLink>
      )}
    </div>
  );
}

export function WorkIndex({
  heading = "Experience",
  expanded = false,
}: {
  heading?: string;
  expanded?: boolean;
}) {
  const scope = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const rows = gsap.utils.toArray<HTMLElement>("[data-work-row]");

      gsap.set(rows, { pointerEvents: "none" });

      gsap.fromTo(
        rows,
        { y: 40, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.09,
          scrollTrigger: { trigger: scope.current, start: "top 80%", once: true },
          onComplete: () => gsap.set(rows, { clearProps: "transform,pointerEvents" }),
        },
      );
    },
    { scope },
  );

  return (
    <section ref={scope} className="shell py-16 md:py-24">
      <div className="mb-6 flex items-baseline justify-between border-b border-line pb-4">
        <h2 className="eyebrow">{heading}</h2>
        <span className="font-mono text-[11px] text-muted">{EXPERIENCE.length} roles</span>
      </div>

      {EXPERIENCE.map((item) => (
        <Row key={item.slug} item={item} expanded={expanded} />
      ))}
    </section>
  );
}