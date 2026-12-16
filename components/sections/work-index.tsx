"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, Briefcase } from "lucide-react";
import { TransitionLink } from "@/components/transition/transition-link";
import { triggerHaptic } from "@/lib/haptics";
import { EXPERIENCE, type ExperienceItem } from "@/lib/site";

function ExperienceRow({ item, expanded, index }: { item: ExperienceItem; expanded: boolean; index: number }) {
  const inner = (
    <div className="relative grid grid-cols-12 items-baseline gap-4 px-4 py-7 transition-colors group-hover:bg-accent/6 md:px-5 md:py-8">
      <div className="col-span-12 space-y-1.5 md:col-span-3">
        <span className="block font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
          {item.period}
        </span>
        <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-muted/80">
          {item.location}
        </span>
        <span
          className={`inline-block rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] ${
            item.tag === "AI-Assisted"
              ? "bg-accent/15 text-accent-text"
              : "bg-accent-2/15 text-ink"
          }`}
        >
          {item.tag}
        </span>
      </div>

      <div className="col-span-12 md:col-span-5">
        {expanded ? (
          <h3 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
            <a
              href={item.companyUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => triggerHaptic("select")}
              className="tactile-press inline-flex items-center gap-1.5 transition-colors hover:text-accent-text"
            >
              <span>{item.company}</span>
              <ArrowUpRight className="h-4 w-4 opacity-60" />
            </a>
          </h3>
        ) : (
          <h3 className="font-display text-2xl font-bold tracking-tight transition-colors group-hover:text-accent-text md:text-3xl">
            {item.company}
          </h3>
        )}
        <p className="mt-1 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-text">
          {item.role}
        </p>
        <p className="mt-2.5 text-sm leading-relaxed text-muted">{item.summary}</p>
        {expanded && (
          <ul className="mt-5 max-w-[62ch] space-y-2.5 text-sm leading-relaxed">
            {item.highlights.map((point) => (
              <li key={point} className="flex gap-2.5">
                <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div
        className={`col-span-12 flex flex-wrap gap-x-3 gap-y-1.5 md:col-start-9 ${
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
          aria-hidden
          className="col-span-1 hidden justify-self-end font-mono text-sm text-accent-text transition-transform group-hover:translate-x-1 md:block"
        >
          →
        </span>
      )}
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.45, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="group relative border-b border-line"
    >
      {expanded ? (
        inner
      ) : (
        <TransitionLink
          href="/work"
          hapticPattern="select"
          aria-label={`View full details for ${item.company} — ${item.role}`}
          className="tactile-press block"
        >
          {inner}
        </TransitionLink>
      )}
    </motion.div>
  );
}

export function WorkIndex({
  heading = "Experience",
  expanded = false,
}: {
  heading?: string;
  expanded?: boolean;
}) {
  return (
    <section className="shell py-14 md:py-20">
      <div className="mb-6 flex items-center justify-between border-b border-line pb-4">
        <div className="flex items-center gap-2.5">
          <Briefcase className="h-4 w-4 text-accent-text" />
          <h2 className="eyebrow font-semibold uppercase tracking-[0.16em] text-ink">{heading}</h2>
        </div>
        <span className="font-mono text-[11px] text-muted">{EXPERIENCE.length} roles</span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-line bg-surface/80">
        {EXPERIENCE.map((item, idx) => (
          <ExperienceRow key={item.slug} item={item} expanded={expanded} index={idx} />
        ))}
      </div>
    </section>
  );
}