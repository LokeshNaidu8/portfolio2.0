import type { Metadata } from "next";
import { Award, ExternalLink, GraduationCap, Music, Sparkles } from "lucide-react";
import { KineticHeadline, PageMotion } from "@/components/ui/kinetic-text";
import { HapticAnchor } from "@/components/ui/haptic-anchor";
import { LokiChatbot } from "@/components/chat/loki-chatbot";
import { TesseractArchitectureCard } from "@/components/chat/tesseract-architecture-card";
import { CERTIFICATIONS, CREATIVE_PURSUITS, EDUCATION, LANGUAGES, SITE, STACK } from "@/lib/site";

export const metadata: Metadata = {
  title: "About Me — Lokesh Naidu",
  description:
    "Chat with Tesseract (100% client-side browser LLM with zero backend server), download Lokesh Naidu's resume, and explore his education, certifications, and creative work.",
};

export default function AboutPage() {
  return (
    <PageMotion>
      <section className="shell pt-24 pb-10 md:pt-32">
        <span className="eyebrow uppercase tracking-[0.18em]">About Me · Interactive AI</span>
        <KineticHeadline
          words={["Skip", "the", "wall", "of", "text.", "Ask", "Tesseract", "directly."]}
          highlightIndices={[5, 6]}
          className="mt-4 max-w-[18ch]"
        />
        <p className="mt-4 max-w-[58ch] text-base leading-relaxed text-muted">
          Instead of making you scroll through a sleepy biography, I built Tesseract — a live
          proof-of-concept of running a client-side LLM directly in your browser without any
          server, grounded strictly in my real resume and personal quirks. Test it below — or grab
          my PDF resume right from the chat bar.
        </p>

        {/* Centerpiece: Messaging-App AI Chatbot */}
        <div className="mt-8 space-y-5">
          <LokiChatbot />
          <TesseractArchitectureCard />
        </div>
      </section>

      {/* Education, Spoken Languages & Toolkit */}
      <section className="shell cv-auto py-14">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-3xl border border-line bg-surface p-7">
              <div className="flex items-center gap-2.5 text-accent-text">
                <GraduationCap className="h-5 w-5" />
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.16em]">
                  Education
                </span>
              </div>
              {EDUCATION.map((ed) => (
                <div key={ed.degree} className="mt-4 space-y-1">
                  <h3 className="font-display text-xl font-bold text-ink">{ed.degree}</h3>
                  <p className="text-sm text-muted">
                    {ed.college} · {ed.institution}
                  </p>
                  <p className="font-mono text-xs font-semibold text-accent-text">
                    {ed.score} · {ed.period}
                  </p>
                </div>
              ))}
            </div>

            <div className="rounded-3xl border border-line bg-surface p-7">
              <div className="flex items-center gap-2.5 text-accent-text">
                <Sparkles className="h-5 w-5" />
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.16em]">
                  Languages Spoken
                </span>
              </div>
              <p className="mt-3 font-display text-lg font-semibold text-ink">
                {LANGUAGES.join(" · ")}
              </p>
              <p className="mt-2 text-xs text-muted">
                Plus fluent Python, SQL, ES6 JavaScript, and C# when negotiating with servers.
              </p>
            </div>
          </div>

          <div className="rounded-3xl border border-line bg-surface p-7 lg:col-span-7">
            <span className="eyebrow uppercase tracking-[0.18em]">Complete Toolkit</span>
            <dl className="mt-5 grid gap-5 sm:grid-cols-2">
              {STACK.map((group) => (
                <div key={group.group} className="border-t border-line pt-3">
                  <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-accent-text">
                    {group.group}
                  </dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-ink">
                    {group.items.join(" · ")}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Verified Certifications */}
      <section className="shell cv-auto py-10">
        <div className="mb-6 flex items-center gap-2.5 border-b border-line pb-4">
          <Award className="h-4 w-4 text-accent-text" />
          <h2 className="eyebrow font-semibold uppercase tracking-[0.16em] text-ink">
            Verified Certifications
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {CERTIFICATIONS.map((cert) => (
            <div
              key={`${cert.institution}-${cert.title}`}
              className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                  <span>{cert.institution}</span>
                  <span>{cert.period}</span>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-ink">{cert.title}</h3>
                <p className="mt-1.5 text-sm text-muted">{cert.detail}</p>
              </div>

              {cert.certificateUrl && (
                <HapticAnchor
                  href={cert.certificateUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-text hover:underline"
                >
                  <span>View certificate</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </HapticAnchor>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Beyond Code */}
      <section className="shell cv-auto pb-20 pt-10">
        <div className="mb-6 flex items-center gap-2.5 border-b border-line pb-4">
          <Music className="h-4 w-4 text-accent-text" />
          <h2 className="eyebrow font-semibold uppercase tracking-[0.16em] text-ink">
            Beyond Code — Music, Photography &amp; Art
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {CREATIVE_PURSUITS.map((item) => (
            <div
              key={item.title}
              className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-6"
            >
              <div>
                <h3 className="font-display text-lg font-bold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
              </div>
              <HapticAnchor
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="mt-5 inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-text hover:underline"
              >
                {item.linkLabel}
              </HapticAnchor>
            </div>
          ))}
        </div>
      </section>
    </PageMotion>
  );
}
