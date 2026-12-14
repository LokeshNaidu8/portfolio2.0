import type { Metadata } from "next";
import { PageShell } from "@/components/transition/page-shell";
import { WorkIndex } from "@/components/sections/work-index";
import { Reveal } from "@/components/ui/reveal";
import { PORTFOLIOS, SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: `Work — ${SITE.name}`,
  description:
    "Experience across real-time ad-event data pipelines (Kafka, Kinesis, Pinot), enterprise ERP REST APIs, and full-stack internal platforms.",
};

export default function WorkPage() {
  return (
    <PageShell>
      <section className="shell pb-8 pt-16 md:pt-24">
        <span data-enter className="eyebrow">
          Dec 2021 – Present · 5 Years Coding
        </span>
        <h1 data-enter className="mt-6 max-w-[20ch] font-display text-title">
          Data pipelines, scalable REST APIs, and production platforms.
        </h1>
        <p data-enter className="mt-6 max-w-[62ch] text-lede text-muted">
          Three roles across ad-tech, enterprise ERP, and internal platforms — spanning hand-coded
          pre-AI backend foundations and AI-assisted architecture reviewed line by line with Claude
          Code.
        </p>
      </section>

      <WorkIndex heading="Experience" expanded />

      <section className="shell pb-24 pt-4">
        <div className="mb-6 flex items-baseline justify-between border-b border-line pb-4">
          <h2 className="eyebrow">Live Portfolios &amp; Code</h2>
          <a
            href="https://github.com/LokeshNaidu8"
            target="_blank"
            rel="noreferrer"
            className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted hover:text-ink"
          >
            GitHub →
          </a>
        </div>

        <Reveal stagger className="grid gap-6 md:grid-cols-2">
          {PORTFOLIOS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col justify-between border border-line bg-surface/60 p-6 transition-colors hover:border-ink"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="border border-line px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-accent-text">
                    {item.tag}
                  </span>
                  <span className="font-mono text-[11px] text-muted group-hover:text-ink">
                    Visit ↗
                  </span>
                </div>
                <h3 className="mt-4 font-display text-2xl tracking-tight group-hover:text-accent-text">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{item.description}</p>
              </div>
              <span className="mt-6 inline-block font-mono text-[11px] text-muted group-hover:text-ink">
                {item.displayUrl}
              </span>
            </a>
          ))}
        </Reveal>
      </section>
    </PageShell>
  );
}
