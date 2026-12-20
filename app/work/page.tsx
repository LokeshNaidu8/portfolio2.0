import type { Metadata } from "next";
import { Download, MessageSquareText } from "lucide-react";
import { TransitionLink } from "@/components/transition/transition-link";
import { CipherText } from "@/components/ui/cipher-text";
import { PageMotion, KineticHeadline } from "@/components/ui/kinetic-text";
import { Magnetic } from "@/components/ui/magnetic";
import { ResumeDownloadLink } from "@/components/ui/resume-download-link";
import { WorkShowcase } from "@/components/sections/work-showcase";
import { WorkIndex } from "@/components/sections/work-index";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Work — Lokesh Naidu",
  description:
    "Projects, real-time data pipelines, enterprise ERP APIs, and 5 years of production software engineering by Lokesh Naidu.",
};

export default function WorkPage() {
  return (
    <PageMotion>
      <section className="shell pt-24 pb-6 md:pt-32">
        <span className="eyebrow uppercase tracking-[0.18em]">Work &amp; Experience</span>
        <KineticHeadline
          words={["Built", "to", "handle", "millions", "without", "breaking", "a", "sweat."]}
          highlightIndices={[3, 7]}
          className="mt-4 max-w-[18ch]"
        />
        <div className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-[56ch] text-base leading-relaxed text-muted">
            Five years across real-time ad-event streaming, enterprise ERP backends, and full-stack
            team leadership. Started hand-coding pre-AI; now accelerating with Claude Code while
            keeping architecture rock-solid.
          </p>
          <div className="flex flex-wrap gap-3">
            <Magnetic>
              <ResumeDownloadLink
                filename={SITE.resumeDownloadName}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-accent-ink shadow-md shadow-accent/25 transition-transform hover:-translate-y-0.5"
              >
                <Download className="h-4 w-4" />
                <CipherText text="Download Resume" />
              </ResumeDownloadLink>
            </Magnetic>
            <Magnetic strength={0.22}>
              <TransitionLink
                href="/about"
                className="tactile-press inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-surface/85 px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-ink transition-colors hover:border-accent hover:text-accent-text"
              >
                <MessageSquareText className="h-4 w-4 text-accent-text" />
                <CipherText text="Ask Tesseract" />
              </TransitionLink>
            </Magnetic>
          </div>
        </div>
      </section>

      <WorkShowcase />
      <WorkIndex heading="Career Timeline" expanded />
    </PageMotion>
  );
}
