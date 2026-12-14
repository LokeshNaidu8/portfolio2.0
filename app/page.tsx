import { PageShell } from "@/components/transition/page-shell";
import { Hero } from "@/components/sections/hero";
import { Marquee } from "@/components/sections/marquee";
import { WorkIndex } from "@/components/sections/work-index";
import { Reveal } from "@/components/ui/reveal";
import { TransitionLink } from "@/components/transition/transition-link";
import { PRINCIPLES } from "@/lib/site";

export default function HomePage() {
  return (
    <PageShell>
      <Hero />
      <Marquee />
      <WorkIndex heading="Experience" />

      <section className="shell py-16 md:py-24">
        <h2 className="eyebrow border-b border-line pb-4">How I work</h2>
        <Reveal stagger className="mt-8 grid gap-10 md:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <div key={p.title}>
              <h3 className="font-display text-xl leading-snug tracking-tight">{p.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted">{p.body}</p>
            </div>
          ))}
        </Reveal>
      </section>

      <section className="shell pb-24">
        <Reveal className="border-t border-line pt-10">
          <TransitionLink
            href="/contact"
            className="group flex flex-wrap items-baseline justify-between gap-4"
          >
            <span className="font-display text-title tracking-tight group-hover:text-accent-text">
              Start a conversation
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted group-hover:text-ink">
              Contact →
            </span>
          </TransitionLink>
        </Reveal>
      </section>
    </PageShell>
  );
}
