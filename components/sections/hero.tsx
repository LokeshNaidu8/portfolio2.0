"use client";

import { useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { ArrowRight, Coffee, MessageSquareText, Sparkles } from "lucide-react";
import { TransitionLink } from "@/components/transition/transition-link";
import { CipherText } from "@/components/ui/cipher-text";
import { Icon } from "@/components/ui/icon";
import { KineticHeadline, WordFlip } from "@/components/ui/kinetic-text";
import { Magnetic } from "@/components/ui/magnetic";
import { Reveal } from "@/components/ui/reveal";
import { useStyleProtection } from "@/components/StyleProtectionProvider";
import { SITE } from "@/lib/site";

const DevWorkstationScene = dynamic(
  () => import("@/components/three/dev-workstation-scene").then((m) => m.DevWorkstationScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] w-full items-center justify-center rounded-3xl border border-line bg-gradient-to-br from-accent/12 via-surface to-accent-2/12 font-mono text-xs uppercase tracking-[0.16em] text-muted sm:h-[430px] lg:h-[490px]">
        Booting 3D desk...
      </div>
    ),
  },
);

const METRICS = [
  { value: "5+ yrs", label: "Shipping Python & REST systems" },
  { value: "1M+/day", label: "Real-time AWS Kinesis/SQS events" },
  { value: "12 Devs", label: "Engineering team led at Mirats" },
  { value: "4", label: "Human languages (+ Python)" },
];

export function Hero() {
  const { isAutomated, ready } = useStyleProtection();
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || isAutomated) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.from("[data-hero-stagger]", {
        opacity: 0,
        y: 14,
        duration: 0.45,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform",
      });
      gsap.from("[data-hero-stage]", {
        opacity: 0,
        scale: 0.96,
        duration: 0.55,
        delay: 0.16,
        ease: "power3.out",
        clearProps: "transform",
      });
    }, el);

    return () => ctx.revert();
  }, [isAutomated]);

  return (
    <section ref={rootRef} className="shell pt-20 pb-14 md:pt-28 md:pb-20">
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-8">
        {/* Left: Kinetic Typography + Witty Pitch + Primary CTAs */}
        <div className="min-w-0 lg:col-span-7">
          <div
            data-hero-stagger
            className="mb-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted"
          >
            <span className="font-semibold text-accent-text">{SITE.name}</span>
            <span aria-hidden>·</span>
            <span>{SITE.location}</span>
            <span aria-hidden>·</span>
            <span>{SITE.availabilityLabel}</span>
          </div>

          <KineticHeadline
            words={["I", "architect", "fast", "Python", "systems", "&", "playful", "3D", "worlds."]}
            highlightIndices={[3, 4, 7, 8]}
          />

          <div
            data-hero-stagger
            className="mt-6 flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-base text-muted sm:flex-nowrap sm:text-[17px] lg:text-lg"
          >
            <span className="shrink-0 whitespace-nowrap">The engineer who</span>
            <WordFlip phrases={SITE.wittyHooks} className="min-w-0 sm:whitespace-nowrap" />
          </div>

          <p
            data-hero-stagger
            className="mt-4 max-w-[54ch] text-base leading-relaxed text-muted"
          >
            {SITE.intro}
          </p>

          <div data-hero-stagger className="mt-8 flex flex-wrap items-center gap-3">
            <Magnetic>
              <TransitionLink
                href="/work"
                className="tactile-press group inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-accent px-6 py-3.5 text-sm font-semibold text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5 hover:opacity-95"
              >
                <CipherText text="Explore Work" />
                <Icon
                  icon={ArrowRight}
                  className="h-4 w-4 transition-transform group-hover:translate-x-1"
                />
              </TransitionLink>
            </Magnetic>

            <Magnetic strength={0.22}>
              <TransitionLink
                href="/about"
                className="tactile-press inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface/85 px-5 py-3.5 text-sm font-semibold text-ink transition-all hover:-translate-y-0.5 hover:border-accent hover:text-accent-text"
              >
                <Icon icon={MessageSquareText} className="h-4 w-4 text-accent-text" />
                <CipherText text="Chat with Tesseract" />
              </TransitionLink>
            </Magnetic>

            <Magnetic strength={0.22}>
              <TransitionLink
                href="/chai"
                className="tactile-press inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-accent-2/35 bg-accent-2/10 px-5 py-3.5 text-sm font-semibold text-ink transition-all hover:-translate-y-0.5 hover:bg-accent-2/20"
              >
                <Icon icon={Coffee} className="h-4 w-4 text-accent-text" />
                <CipherText text="Buy me a Chai" />
              </TransitionLink>
            </Magnetic>
          </div>

          <div
            data-hero-stagger
            className="mt-7 flex items-center gap-2 text-xs text-muted"
          >
            <Icon icon={Sparkles} className="h-3.5 w-3.5 shrink-0 text-accent-text" />
            <span>
              Pre-AI StackOverflow survivor · Now shipping faster with Claude Code while reviewing every line.
            </span>
          </div>
        </div>

        {/* Right: 3D Interactive Developer Workstation */}
        <div
          data-hero-stage
          data-cursor="highlight"
          data-cursor-text="Inspect"
          className="interactive-card min-w-0 lg:col-span-5"
        >
          {ready && !isAutomated ? (
            <DevWorkstationScene />
          ) : ready && isAutomated ? (
            <article aria-label="Lokesh Naidu profile summary" data-testid="plain-workstation-fallback">
              <h2>{SITE.name} — {SITE.role}</h2>
              <p>{SITE.currently}</p>
              <p><a href="/api/resume">Download Resume (PDF)</a></p>
            </article>
          ) : (
            <div className="flex h-[360px] w-full items-center justify-center rounded-3xl border border-line bg-gradient-to-br from-accent/12 via-surface to-accent-2/12 font-mono text-xs uppercase tracking-[0.16em] text-muted sm:h-[430px] lg:h-[490px]">
              Booting 3D desk...
            </div>
          )}
        </div>
      </div>

      {/* Crisp Editorial Metric Bar */}
      <Reveal stagger className="mt-12 grid grid-cols-2 gap-6 border-y border-line py-7 md:mt-16 md:grid-cols-4">
        {METRICS.map((m) => (
          <div key={m.label} className="space-y-1">
            <p className="font-display text-2xl font-bold tracking-tight text-ink tabular-nums sm:text-3xl">
              {m.value}
            </p>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              {m.label}
            </p>
          </div>
        ))}
      </Reveal>
    </section>
  );
}
