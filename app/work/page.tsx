import type { Metadata } from "next";
import { PageShell } from "@/components/transition/page-shell";
import { WorkIndex } from "@/components/sections/work-index";
import { PROJECTS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Work — Lokesh Naidu",
  description: "Selected projects: payments tooling, publishing software, transit data.",
};

export default function WorkPage() {
  return (
    <PageShell>
      <section className="shell pb-8 pt-16 md:pt-24">
        <span data-enter className="eyebrow">
          {PROJECTS[PROJECTS.length - 1].year}–{PROJECTS[0].year}
        </span>
        <h1 data-enter className="mt-6 max-w-[18ch] font-display text-title">
          Things I built and what they had to survive.
        </h1>
        <p data-enter className="mt-6 max-w-[62ch] text-lede text-muted">
          Four projects, in reverse order. Each one includes the constraint that shaped it —
          usually a device, a deadline, or a dataset that refused to behave.
        </p>
      </section>

      <WorkIndex heading="All projects" expanded />
    </PageShell>
  );
}
