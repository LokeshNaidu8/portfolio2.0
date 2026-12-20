import { ArrowRight, Bot, Coffee, Layers, Share2 } from "lucide-react";
import { Hero } from "@/components/sections/hero";
import { Marquee } from "@/components/sections/marquee";
import { TransitionLink } from "@/components/transition/transition-link";
import { WorkIndex } from "@/components/sections/work-index";
import { CipherText } from "@/components/ui/cipher-text";
import { KineticHeadline, PageMotion } from "@/components/ui/kinetic-text";
import { Magnetic } from "@/components/ui/magnetic";
import { ResumeDownloadLink } from "@/components/ui/resume-download-link";
import { Reveal } from "@/components/ui/reveal";
import { SITE } from "@/lib/site";

const PLAYGROUND_CARDS = [
  {
    href: "/work",
    eyebrow: "01 · Engineering",
    title: "Projects & Architecture",
    body: "AWS Kinesis/SQS ad pipelines, JWT ERP engines, and the 12-dev internal portals I've shipped.",
    cta: "See builds",
    icon: Layers,
    gradient: "from-accent/15 to-transparent",
  },
  {
    href: "/about",
    eyebrow: "02 · 100% Free Browser AI",
    title: "Ask Tesseract Anything",
    body: "Chat with an open-source in-browser AI trained on my resume, quirks, and zero hallucinations — plus 1-click PDF resume.",
    cta: "Start chatting",
    icon: Bot,
    gradient: "from-accent-2/15 to-transparent",
  },
  {
    href: "/chai",
    eyebrow: "03 · Interactive 3D Tapri",
    title: "Buy Me a Chai",
    body: "Step up to a 3D Mumbai roadside Chai Stall, pick ₹20 Cutting to ₹99 Darjeeling Gold, and watch the Chai Wala pour!",
    cta: "Visit the stall",
    icon: Coffee,
    gradient: "from-accent-3/15 to-transparent",
  },
];

export default function HomePage() {
  return (
    <PageMotion>
      <Hero />
      <Marquee />

      {/* 3-Card Interactive Playground Spotlight */}
      <section className="shell py-16 md:py-22">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <span className="eyebrow uppercase tracking-[0.18em]">Explore V2</span>
            <KineticHeadline
              as="h2"
              scrollTriggered
              words={["Not", "your", "average", "PDF", "in", "HTML", "disguise."]}
              highlightIndices={[3, 6]}
              className="mt-1.5"
            />
          </div>
          <TransitionLink
            href="/connect"
            className="tactile-press kinetic-underline group inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-accent-text md:self-end"
          >
            <Share2 className="h-3.5 w-3.5 shrink-0" />
            <CipherText text="8-platform Connect Hub" />
            <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </TransitionLink>
        </div>

        <Reveal stagger className="grid gap-6 md:grid-cols-3">
          {PLAYGROUND_CARDS.map((card, idx) => {
            const Icon = card.icon;
            const cursorLabel = idx === 0 ? "View" : idx === 1 ? "Chat" : "Brew";
            return (
              <TransitionLink
                key={card.href}
                href={card.href}
                data-cursor="highlight"
                data-cursor-text={cursorLabel}
                className={`tactile-press interactive-card group flex flex-col justify-between rounded-3xl border border-line bg-gradient-to-br ${card.gradient} bg-surface/85 p-7 transition-all duration-300 hover:-translate-y-1.5 hover:border-accent/60 hover:shadow-[0_22px_44px_-22px_rgba(15,23,42,0.25)]`}
              >
                <div>
                  <div className="mb-5 flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                      {card.eyebrow}
                    </span>
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/12 text-accent-text transition-transform group-hover:scale-110">
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>
                  <h3 className="font-display text-2xl font-bold tracking-tight text-ink">
                    <CipherText text={card.title} />
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{card.body}</p>
                </div>

                <div className="mt-7 inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-accent-text">
                  <span className="kinetic-underline">{card.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </TransitionLink>
            );
          })}
        </Reveal>
      </section>

      <WorkIndex heading="Career highlights" />

      {/* Punchy Closing CTA */}
      <section className="shell pb-20 pt-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-line bg-surface/88 p-8 md:p-12">
            <div className="grid items-center gap-6 md:grid-cols-12">
              <div className="md:col-span-8">
                <span className="eyebrow uppercase tracking-[0.18em] text-accent-text">
                  Currently at SearchIQ · Mumbai
                </span>
                <KineticHeadline
                  as="h2"
                  scrollTriggered
                  words={["Software", "Developer", "at", "SearchIQ", "who", "reads", "every", "diff."]}
                  highlightIndices={[0, 1, 3]}
                  className="mt-2"
                />
                <p className="mt-3 max-w-[54ch] text-base text-muted">{SITE.currently}</p>
              </div>
              <div className="flex flex-wrap gap-3 md:col-span-4 md:justify-end">
                <Magnetic>
                  <TransitionLink
                    href="/connect"
                    className="tactile-press inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-accent px-6 py-3.5 text-sm font-semibold text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5"
                  >
                    <CipherText text="Connect Me" />
                    <ArrowRight className="h-4 w-4" />
                  </TransitionLink>
                </Magnetic>
                <Magnetic strength={0.22}>
                  <ResumeDownloadLink
                    filename={SITE.resumeDownloadName}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-bg/85 px-5 py-3.5 text-sm font-semibold text-ink transition-colors hover:border-accent hover:text-accent-text"
                  >
                    <CipherText text="Resume PDF" />
                  </ResumeDownloadLink>
                </Magnetic>
              </div>
            </div>
          </div>
        </Reveal>
      </section>
    </PageMotion>
  );
}
