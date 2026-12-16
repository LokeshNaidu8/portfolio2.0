"use client";

import { useDeferredValue, useEffect, useState, useTransition } from "react";
import { motion } from "framer-motion";
import { Card, CardBody, CardFooter } from "@heroui/react";
import { Code2, ExternalLink, Loader2, Sparkles } from "lucide-react";
import { CipherText } from "@/components/ui/cipher-text";
import { triggerHaptic } from "@/lib/haptics";
import { FEATURED_PROJECTS, type ProjectCategory } from "@/lib/site";

const CATEGORIES: Array<"All" | ProjectCategory> = [
  "All",
  "Backend & Pipelines",
  "Full-Stack",
  "AI & 3D",
];

function ProjectSkeletonCard() {
  return (
    <div
      aria-hidden="true"
      className="flex h-full min-h-[340px] animate-pulse flex-col overflow-hidden rounded-3xl border border-line bg-surface/85"
    >
      <div className="h-2.5 w-full bg-accent/25" />
      <div className="flex flex-1 flex-col gap-3.5 p-6">
        <div className="flex items-center justify-between">
          <div className="h-3 w-28 rounded-full bg-line" />
          <div className="h-3 w-16 rounded-full bg-line" />
        </div>
        <div className="h-7 w-3/4 rounded-xl bg-line/90" />
        <div className="h-4 w-5/6 rounded-lg bg-accent/15" />
        <div className="space-y-2 pt-1">
          <div className="h-3.5 w-full rounded bg-line/70" />
          <div className="h-3.5 w-11/12 rounded bg-line/70" />
          <div className="h-3.5 w-2/3 rounded bg-line/70" />
        </div>
        <div className="mt-auto pt-4">
          <div className="h-3 w-4/5 rounded bg-line/60" />
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-line/80 px-6 py-4">
        <div className="h-3.5 w-20 rounded bg-line/75" />
        <div className="h-3.5 w-14 rounded bg-line/60" />
      </div>
    </div>
  );
}

export function WorkShowcase() {
  const [selectedCategory, setSelectedCategory] = useState<"All" | ProjectCategory>("All");
  const [activeCategory, setActiveCategory] = useState<"All" | ProjectCategory>("All");
  const [isPending, startTransition] = useTransition();
  const deferredCategory = useDeferredValue(activeCategory);
  const [showSlowLoading, setShowSlowLoading] = useState(false);

  const isFiltering = isPending || selectedCategory !== deferredCategory;

  // Only surface the skeleton shimmer if a filter transition actually takes > 120ms,
  // keeping fast swaps instantaneous while preventing blank/frozen states on slower devices.
  useEffect(() => {
    if (!isFiltering) {
      setShowSlowLoading(false);
      return;
    }
    const timer = window.setTimeout(() => setShowSlowLoading(true), 120);
    return () => window.clearTimeout(timer);
  }, [isFiltering]);

  const handleSelectCategory = (category: "All" | ProjectCategory) => {
    triggerHaptic("select");
    if (category === selectedCategory) return;
    setSelectedCategory(category);
    startTransition(() => {
      setActiveCategory(category);
    });
  };

  const filtered =
    deferredCategory === "All"
      ? FEATURED_PROJECTS
      : FEATURED_PROJECTS.filter((p) => p.category === deferredCategory);

  return (
    <section className="shell py-10 md:py-14">
      <div className="mb-8 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <span className="eyebrow uppercase tracking-[0.18em]">Selected Builds</span>
          <h2 className="mt-1.5 font-display text-title font-bold">
            Systems that ship <span className="text-gradient-shimmer">&amp; spark joy.</span>
          </h2>
        </div>

        {/* Category filter tabs — single clean row on desktop, tidy wrap on smaller screens */}
        <div
          role="tablist"
          aria-label="Filter projects by category"
          className="flex shrink-0 flex-wrap items-center gap-2 xl:flex-nowrap"
        >
          {CATEGORIES.map((category) => {
            const active = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`work-filter-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                onClick={() => handleSelectCategory(category)}
                className={`tactile-press inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.11em] transition-all ${
                  active
                    ? "bg-accent text-accent-ink shadow-md shadow-accent/25"
                    : "border border-line bg-surface text-muted hover:border-accent/50 hover:text-ink"
                }`}
              >
                {active && showSlowLoading && (
                  <Loader2 className="h-3 w-3 animate-spin shrink-0" aria-hidden />
                )}
                <span>{category}</span>
              </button>
            );
          })}
        </div>
      </div>

      {showSlowLoading ? (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading filtered projects"
          data-testid="work-showcase-loading"
          className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 3 }).map((_, idx) => (
            <ProjectSkeletonCard key={idx} />
          ))}
        </div>
      ) : (
        <motion.div
          key={deferredCategory}
          initial={{ opacity: 0.25, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {filtered.map((project, idx) => {
            const hue = project.accentHue;
            const secondHue = (hue + 52) % 360;
            return (
              <motion.div
                key={project.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -6 }}
                transition={{
                  duration: 0.24,
                  ease: [0.16, 1, 0.3, 1],
                  delay: Math.min(idx * 0.035, 0.14),
                }}
                className="h-full"
              >
                <Card
                  shadow="none"
                  data-cursor="highlight"
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("a, button")) return;
                    triggerHaptic("select");
                  }}
                  className="tactile-press interactive-card group relative flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-surface/90 transition-shadow duration-300 hover:border-accent/50 hover:shadow-[0_24px_48px_-20px_rgba(15,23,42,0.22)]"
                >
                  {/* Vibrant gradient crown ribbon */}
                  <div
                    aria-hidden
                    className="h-2.5 w-full"
                    style={{
                      backgroundImage: `linear-gradient(90deg, hsl(${hue} 88% 55%), hsl(${secondHue} 84% 55%))`,
                    }}
                  />

                  <CardBody className="flex flex-1 flex-col gap-3 p-6">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]"
                        style={{ color: `hsl(${hue} 82% 45%)` }}
                      >
                        {project.category}
                      </span>
                      <div className="flex items-center gap-2">
                        {project.status && (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-amber-500">
                            <span
                              aria-hidden
                              className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse"
                            />
                            {project.status}
                          </span>
                        )}
                        <span className="font-mono text-[11px] text-muted">{project.year}</span>
                      </div>
                    </div>

                    <h3 className="font-display text-2xl font-bold tracking-tight text-ink">
                      <CipherText text={project.title} />
                    </h3>

                    <p className="flex items-start gap-1.5 text-sm font-medium italic text-accent-text">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>&ldquo;{project.tagline}&rdquo;</span>
                    </p>

                    <p className="text-sm leading-relaxed text-muted">{project.description}</p>

                    {project.highlights && project.highlights.length > 0 && (
                      <ul className="space-y-1.5 pt-0.5 text-xs leading-relaxed text-muted">
                        {project.highlights.map((point) => (
                          <li key={point} className="flex items-start gap-2">
                            <span
                              aria-hidden
                              className="mt-1.5 h-1 w-1 shrink-0 rounded-full"
                              style={{ backgroundColor: `hsl(${hue} 82% 52%)` }}
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Clean unboxed typographic stack list */}
                    <div className="mt-auto pt-4">
                      <p className="font-mono text-[11px] leading-relaxed text-muted">
                        {project.stack.join(" · ")}
                      </p>
                    </div>
                  </CardBody>

                  <CardFooter className="flex items-center justify-between border-t border-line/80 px-6 py-4">
                    <div className="flex items-center gap-4">
                      {project.liveUrl && (
                        <a
                          href={project.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => triggerHaptic("select")}
                          className="tactile-press kinetic-underline inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-text"
                        >
                          <span>Live Demo</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {project.githubUrl && (
                        <a
                          href={project.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => triggerHaptic("select")}
                          className="tactile-press kinetic-underline inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted transition-colors hover:text-ink"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          <span>GitHub</span>
                        </a>
                      )}
                    </div>

                    {project.featured && (
                      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-text">
                        Featured
                      </span>
                    )}
                  </CardFooter>
                </Card>
              </motion.div>
            );
          })}
        </motion.div>
      )}
    </section>
  );
}
