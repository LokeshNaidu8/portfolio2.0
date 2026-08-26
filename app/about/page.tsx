import type { Metadata } from "next";
import { PageShell } from "@/components/transition/page-shell";
import { Reveal } from "@/components/ui/reveal";
import { PRINCIPLES, SITE, STACK } from "@/lib/site";

export const metadata: Metadata = {
  title: "About — Lokesh Naidu",
  description: SITE.intro,
};

export default function AboutPage() {
  return (
    <PageShell>
      <section className="shell pt-16 md:pt-24">
        <span data-enter className="eyebrow">
          About
        </span>
        <h1 data-enter className="mt-6 max-w-[20ch] font-display text-title">
          Six years of making software feel lighter than it is.
        </h1>

        <div className="mt-12 grid gap-12 border-t border-line pt-10 md:grid-cols-12">
          <div data-enter className="space-y-5 text-lede md:col-span-7">
            <p>
              I started in frontend because it was the layer where I could see the effect of a
              decision immediately. I stayed because the interesting problems turned out to live
              there: state that outgrows its container, motion that has to survive a slow network,
              a design system that four teams need to agree on.
            </p>
            <p className="text-base text-muted">
              These days I work mostly with product teams that have shipped a first version and
              now need it to hold. That means design systems, performance budgets, and the kind of
              motion work that makes a jump between screens feel like a move rather than a reload.
            </p>
            <p className="text-base text-muted">
              Outside work: long-exposure film photography, and a slowly growing collection of
              type specimens I cannot justify owning.
            </p>
          </div>

          <div data-enter className="md:col-span-5 md:pl-6">
            <span className="eyebrow">Toolkit</span>
            <dl className="mt-5 space-y-5">
              {STACK.map((g) => (
                <div key={g.group} className="border-t border-line pt-3">
                  <dt className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                    {g.group}
                  </dt>
                  <dd className="mt-2 text-sm">{g.items.join(" · ")}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="shell py-20">
        <h2 className="eyebrow border-b border-line pb-4">Working principles</h2>
        <Reveal stagger className="mt-8 space-y-8">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="grid gap-3 md:grid-cols-12">
              <h3 className="font-display text-xl tracking-tight md:col-span-5">{p.title}</h3>
              <p className="text-sm leading-relaxed text-muted md:col-span-7">{p.body}</p>
            </div>
          ))}
        </Reveal>
      </section>
    </PageShell>
  );
}
