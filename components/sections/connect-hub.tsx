"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  ArrowUpRight,
  Check,
  Copy,
  Mail,
  MessageCircle,
  Phone,
  Send,
} from "lucide-react";
import { KineticHeadline } from "@/components/ui/kinetic-text";
import { ContactForm } from "@/components/sections/contact-form";
import { Icon } from "@/components/ui/icon";
import { triggerHaptic } from "@/lib/haptics";
import { CONNECT_PLATFORMS, SITE } from "@/lib/site";

function PlatformIcon({ id }: { id: string }) {
  switch (id) {
    case "linkedin":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      );
    case "github":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
          <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49.99.11-.78.42-1.3.76-1.6-2.66-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.82 1.1.82 2.22v3.29c0 .32.21.7.82.58A12 12 0 0 0 12 .5z" />
        </svg>
      );
    case "whatsapp":
      return <Icon icon={MessageCircle} className="h-5 w-5" />;
    case "telegram":
      return <Icon icon={Send} className="h-5 w-5" />;
    case "x":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "instagram":
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
        </svg>
      );
    case "arratai":
    default:
      return (
        <img
          src="/assets/aistudio/image_ca82bdaa.png"
          alt="Arratai"
          width={48}
          height={48}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      );
  }
}

export function ConnectHub() {
  const [copiedField, setCopiedField] = useState<"email" | "phone" | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.from("[data-connect-card]", {
        opacity: 0,
        y: 18,
        scale: 0.96,
        duration: 0.42,
        stagger: 0.04,
        ease: "power3.out",
        clearProps: "transform",
      });
    }, el);

    return () => ctx.revert();
  }, []);

  const copyValue = async (field: "email" | "phone", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      triggerHaptic("success");
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 2000);
    } catch {
      triggerHaptic("error");
    }
  };

  return (
    <>
      <section className="shell pt-24 pb-10 md:pt-32">
        <span className="eyebrow uppercase tracking-[0.18em]">Connect Me · 8 Platforms</span>
        <KineticHeadline
          words={["Slide", "into", "my", "inbox,", "terminal,", "or", "Tapri", "chat."]}
          highlightIndices={[3, 6, 7]}
          className="mt-4 max-w-[18ch]"
        />
        <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-muted">
          Whether you&apos;re hiring a Senior Python / Backend Architect, debating AWS Kinesis/SQS
          partition keys, or saying hi on Arratai — pick your favorite platform below. Replies usually land
          within one business day from Mumbai.
        </p>

        {/* Direct Quick-Copy Contact Strip */}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-cursor-text="Copy"
            onClick={() => copyValue("email", SITE.email)}
            className="tactile-press inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition-all hover:border-accent hover:text-accent-text"
          >
            <Icon icon={Mail} className="h-3.5 w-3.5 text-accent-text" />
            <span data-copyable="true">{SITE.email}</span>
            {copiedField === "email" ? (
              <Icon icon={Check} className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Icon icon={Copy} className="h-3.5 w-3.5 text-muted" />
            )}
          </button>

          <button
            type="button"
            data-cursor-text="Copy"
            onClick={() => copyValue("phone", SITE.phone)}
            className="tactile-press inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-xs font-semibold text-ink transition-all hover:border-accent hover:text-accent-text"
          >
            <Icon icon={Phone} className="h-3.5 w-3.5 text-accent-text" />
            <span data-copyable="true">{SITE.phone}</span>
            {copiedField === "phone" ? (
              <Icon icon={Check} className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Icon icon={Copy} className="h-3.5 w-3.5 text-muted" />
            )}
          </button>
        </div>

        {/* Vibrant 8-Platform Animated Bento Grid */}
        <div
          ref={gridRef}
          data-testid="connect-bento-grid"
          className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          {CONNECT_PLATFORMS.map((platform) => (
            <a
              key={platform.id}
              data-connect-card
              href={platform.href}
              target="_blank"
              rel="noreferrer"
              onClick={() => triggerHaptic("nav")}
              data-cursor="highlight"
              data-cursor-text="Open"
              className={`tactile-press interactive-card group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-line bg-surface p-6 transition-all duration-300 hover:-translate-y-1.5 hover:scale-[1.015] hover:border-accent/60 hover:shadow-[0_22px_48px_-22px_rgba(15,23,42,0.28)] active:scale-[0.98] ${
                platform.span ?? ""
              }`}
            >
              {/* Subtle top brand gradient bar */}
              <div
                aria-hidden
                className={`absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r ${platform.gradient}`}
              />

              <div className="flex items-start justify-between gap-3 pt-1">
                <div
                  className={`flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${platform.gradient} text-white shadow-md transition-transform duration-300 group-hover:rotate-6 group-hover:scale-110`}
                >
                  <PlatformIcon id={platform.id} />
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-line text-muted transition-all group-hover:border-accent group-hover:bg-accent group-hover:text-accent-ink">
                  <Icon icon={ArrowUpRight} className="h-4 w-4" />
                </span>
              </div>

              <div className="mt-6">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-xl font-bold tracking-tight text-ink">
                    {platform.name}
                  </h2>
                </div>
                <p data-copyable="true" className="mt-0.5 font-mono text-[11px] font-semibold text-accent-text">
                  {platform.handle}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-muted">{platform.tagline}</p>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* Direct Message Form */}
      <section className="shell pb-24 pt-10">
        <div className="grid gap-10 rounded-3xl border border-line bg-surface p-7 md:grid-cols-12 md:p-11">
          <div className="md:col-span-5">
            <span className="eyebrow uppercase tracking-[0.18em] text-accent-text">
              Direct Note
            </span>
            <h2 className="mt-2 font-display text-title font-bold">
              Prefer classic email? Send a quick brief.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Ideal for senior backend / software architect roles, freelance system design sprints,
              or collaborative creative tech builds.
            </p>
            <dl className="mt-8 space-y-4 border-t border-line pt-6 text-sm">
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                  Location
                </dt>
                <dd className="mt-1 font-medium text-ink">
                  {SITE.location} ({SITE.timezone})
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                  Status
                </dt>
                <dd className="mt-1 font-medium text-accent-text">{SITE.availabilityLabel}</dd>
              </div>
            </dl>
          </div>

          <div className="md:col-span-7">
            <ContactForm />
          </div>
        </div>
      </section>
    </>
  );
}
