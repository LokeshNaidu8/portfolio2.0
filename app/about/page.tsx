import type { Metadata } from "next";
import { PageShell } from "@/components/transition/page-shell";
import { Reveal } from "@/components/ui/reveal";
import {
  CERTIFICATIONS,
  CREATIVE_PURSUITS,
  EDUCATION,
  LANGUAGES,
  PRINCIPLES,
  SITE,
  STACK,
} from "@/lib/site";

export const metadata: Metadata = {
  title: `About — ${SITE.name}`,
  description: SITE.intro,
};

export default function AboutPage() {
  return (
    <PageShell>
      <section className="shell pt-16 md:pt-24">
        <span data-enter className="eyebrow">
          About · {SITE.subtitle}
        </span>
        <h1 data-enter className="mt-6 max-w-[22ch] font-display text-title">
          Five years of building data pipelines and scalable backends.
        </h1>

        <div className="mt-12 grid gap-12 border-t border-line pt-10 md:grid-cols-12">
          <div data-enter className="space-y-5 text-lede md:col-span-7">
            <p>{SITE.bio[0]}</p>
            <p className="text-base text-muted">{SITE.bio[1]}</p>
            <p className="text-base text-muted">{SITE.bio[2]}</p>

            <div className="pt-4">
              <a
                href={SITE.resumeUrl}
                download={SITE.resumeDownloadName}
                className="inline-block bg-accent px-5 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-ink transition-opacity hover:opacity-90"
              >
                Download Resume (PDF)
              </a>
            </div>
          </div>

          <div data-enter className="md:col-span-5 md:pl-6">
            <span className="eyebrow">Skills &amp; Toolkit</span>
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

      <section className="shell pt-20">
        <h2 className="eyebrow border-b border-line pb-4">Education &amp; Languages</h2>
        <Reveal stagger className="mt-8 grid gap-10 md:grid-cols-12">
          <div className="md:col-span-7">
            <span className="eyebrow">Education</span>
            <div className="mt-4 space-y-4">
              {EDUCATION.map((edu) => (
                <div key={edu.institution} className="border-t border-line pt-3">
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                    {edu.period} · {edu.score}
                  </p>
                  <h3 className="mt-2 font-display text-xl tracking-tight">{edu.degree}</h3>
                  <p className="mt-1 text-sm text-muted">
                    {edu.college} — {edu.institution}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="md:col-span-5 md:pl-6">
            <span className="eyebrow">Languages</span>
            <div className="mt-4 border-t border-line pt-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                Spoken &amp; Written
              </p>
              <p className="mt-2 font-display text-xl tracking-tight">{LANGUAGES.join(" · ")}</p>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="shell pt-20">
        <div className="flex items-baseline justify-between border-b border-line pb-4">
          <h2 className="eyebrow">Qualifications &amp; Certifications</h2>
          <span className="font-mono text-[11px] text-muted">
            {CERTIFICATIONS.length} certificates
          </span>
        </div>
        <Reveal stagger className="mt-8 grid gap-6 md:grid-cols-2">
          {CERTIFICATIONS.map((cert) => (
            <div
              key={cert.title}
              className="flex flex-col justify-between border border-line bg-surface/50 p-5"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                  {cert.period} · {cert.institution}
                </p>
                <h3 className="mt-2 font-display text-xl tracking-tight">{cert.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{cert.detail}</p>
              </div>
              {cert.certificateUrl && (
                <a
                  href={cert.certificateUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-5 inline-block font-mono text-[11px] uppercase tracking-[0.14em] text-accent-text hover:text-ink"
                >
                  View certificate ↗
                </a>
              )}
            </div>
          ))}
        </Reveal>
      </section>

      <section className="shell pt-20">
        <h2 className="eyebrow border-b border-line pb-4">Beyond Code</h2>
        <Reveal stagger className="mt-8 grid gap-8 md:grid-cols-3">
          {CREATIVE_PURSUITS.map((item) => (
            <div key={item.title} className="border-t border-line pt-4">
              <h3 className="font-display text-xl tracking-tight">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
              <a
                href={item.href}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-block font-mono text-[11px] uppercase tracking-[0.14em] text-accent-text hover:text-ink"
              >
                {item.linkLabel}
              </a>
            </div>
          ))}
        </Reveal>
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
