"use client";

import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { ArrowRight, Coffee, MessageSquareText, Sparkles } from "lucide-react";
import { TransitionLink } from "@/components/transition/transition-link";
import { CipherText } from "@/components/ui/cipher-text";
import { KineticHeadline, WordFlip } from "@/components/ui/kinetic-text";
import { Magnetic } from "@/components/ui/magnetic";
import { Reveal } from "@/components/ui/reveal";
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
  return (
    <section className="shell pt-20 pb-14 md:pt-28 md:pb-20">
      <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-8">
        {/* Left: Kinetic Typography + Witty Pitch + Primary CTAs */}
        <div className="min-w-0 lg:col-span-7">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mb-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted"
          >
            <span className="font-semibold text-accent-text">{SITE.name}</span>
            <span aria-hidden>·</span>
            <span>{SITE.location}</span>
            <span aria-hidden>·</span>
            <span>{SITE.availabilityLabel}</span>
          </motion.div>

          <KineticHeadline
            words={["I", "architect", "fast", "Python", "systems", "&", "playful", "3D", "worlds."]}
            highlightIndices={[3, 4, 7, 8]}
          />

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25, duration: 0.45 }}
            className="mt-6 flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-base text-muted sm:flex-nowrap sm:text-[17px] lg:text-lg"
          >
            <span className="shrink-0 whitespace-nowrap">The engineer who</span>
            <WordFlip phrases={SITE.wittyHooks} className="min-w-0 sm:whitespace-nowrap" />
          </motion.div>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.34, duration: 0.45 }}
            className="mt-4 max-w-[54ch] text-base leading-relaxed text-muted"
          >
            {SITE.intro}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.42, duration: 0.45 }}
            className="mt-8 flex flex-wrap items-center gap-3"
          >
            <Magnetic>
              <TransitionLink
                href="/work"
                className="tactile-press group inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-accent px-6 py-3.5 text-sm font-semibold text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5 hover:opacity-95"
              >
                <CipherText text="Explore Work" />
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </TransitionLink>
            </Magnetic>

            <Magnetic strength={0.22}>
              <TransitionLink
                href="/about"
                className="tactile-press inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface/85 px-5 py-3.5 text-sm font-semibold text-ink transition-all hover:-translate-y-0.5 hover:border-accent hover:text-accent-text"
              >
                <MessageSquareText className="h-4 w-4 text-accent-text" />
                <CipherText text="Chat with LokiBot" />
              </TransitionLink>
            </Magnetic>

            <Magnetic strength={0.22}>
              <TransitionLink
                href="/chai"
                className="tactile-press inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-accent-2/35 bg-accent-2/10 px-5 py-3.5 text-sm font-semibold text-ink transition-all hover:-translate-y-0.5 hover:bg-accent-2/20"
              >
                <Coffee className="h-4 w-4 text-accent-text" />
                <CipherText text="Buy me a Chai" />
              </TransitionLink>
            </Magnetic>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.52, duration: 0.45 }}
            className="mt-7 flex items-center gap-2 text-xs text-muted"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent-text" />
            <span>
              Pre-AI StackOverflow survivor · Now shipping faster with Claude Code while reviewing every line.
            </span>
          </motion.div>
        </div>

        {/* Right: 3D Interactive Developer Workstation */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.18, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          data-cursor="highlight"
          data-cursor-text="Inspect"
          className="interactive-card min-w-0 lg:col-span-5"
        >
          <DevWorkstationScene />
        </motion.div>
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
