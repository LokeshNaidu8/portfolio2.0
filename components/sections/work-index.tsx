"use client";

import { useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { PROJECTS, type Project } from "@/lib/site";

gsap.registerPlugin(ScrollTrigger);

/**
 * Work as an index, not a grid of cards. Years carry the ordering, so there are
 * no decorative 01/02/03 markers — the date is the real sequence.
 */
function Row({ project, expanded }: { project: Project; expanded: boolean }) {
  const row = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLSpanElement>(null);

  const enter = () => {
    gsap.to(fill.current, { scaleY: 1, duration: 0.45, ease: "power3.out", transformOrigin: "bottom" });
    gsap.to(row.current!.querySelectorAll("[data-arrow]"), { x: 6, duration: 0.4, ease: "power2.out" });
  };
  const leave = () => {
    gsap.to(fill.current, { scaleY: 0, duration: 0.35, ease: "power3.in", transformOrigin: "bottom" });
    gsap.to(row.current!.querySelectorAll("[data-arrow]"), { x: 0, duration: 0.4, ease: "power2.out" });
  };

  return (
    <div
      ref={row}
      onMouseEnter={enter}
      onMouseLeave={leave}
      data-work-row
      className="group relative border-b border-line"
    >
      <span
        ref={fill}
        aria-hidden
        className="absolute inset-0 scale-y-0 bg-accent/25"
      />
      <div className="relative grid grid-cols-12 items-baseline gap-4 px-1 py-7 md:py-9">
        <span className="col-span-3 font-mono text-[11px] uppercase tracking-[0.16em] text-muted md:col-span-2">
          {project.year}
        </span>

        <div className="col-span-9 md:col-span-5">
          <h3 className="font-display text-2xl tracking-tight md:text-3xl">{project.title}</h3>
          <p className="mt-1.5 text-sm text-muted">{project.summary}</p>
          {expanded && (
            <p className="mt-4 max-w-[62ch] text-sm leading-relaxed">{project.detail}</p>
          )}
        </div>

        <div className="col-span-9 col-start-4 flex flex-wrap gap-x-4 gap-y-1 md:col-span-4 md:col-start-8">
          {project.stack.map((s) => (
            <span key={s} className="font-mono text-[11px] text-muted">
              {s}
            </span>
          ))}
        </div>

        <span
          data-arrow
          aria-hidden
          className="col-span-1 hidden justify-self-end font-mono text-sm text-muted md:block"
        >
          →
        </span>
      </div>
    </div>
  );
}

export function WorkIndex({
  heading = "Selected work",
  expanded = false,
}: {
  heading?: string;
  expanded?: boolean;
}) {
  const scope = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      gsap.fromTo(
        "[data-work-row]",
        { y: 40, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.09,
          scrollTrigger: { trigger: scope.current, start: "top 80%", once: true },
        },
      );
    },
    { scope },
  );

  return (
    <section ref={scope} className="shell py-16 md:py-24">
      <div className="mb-6 flex items-baseline justify-between border-b border-line pb-4">
        <h2 className="eyebrow">{heading}</h2>
        <span className="font-mono text-[11px] text-muted">{PROJECTS.length} projects</span>
      </div>

      {PROJECTS.map((p) => (
        <Row key={p.slug} project={p} expanded={expanded} />
      ))}
    </section>
  );
}
