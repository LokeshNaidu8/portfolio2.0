import type { Metadata } from "next";
import { PageShell } from "@/components/transition/page-shell";
import { ContactForm } from "@/components/sections/contact-form";
import { LANGUAGES, SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: `Contact — ${SITE.name}`,
  description:
    "Reach out to Lokesh Naidu for senior backend developer, software architect, and engineering opportunities.",
};

export default function ContactPage() {
  return (
    <PageShell>
      <section className="shell pb-24 pt-16 md:pt-24">
        <span data-enter className="eyebrow">
          Contact
        </span>
        <h1 data-enter className="mt-6 max-w-[18ch] font-display text-title">
          Let's talk backend, architecture, or your next role.
        </h1>

        <div className="mt-12 grid gap-14 border-t border-line pt-10 md:grid-cols-12">
          <div data-enter className="md:col-span-5">
            <p className="max-w-[62ch] text-lede text-muted">
              I'm looking for a senior backend developer or software architect role. Share what
              your team is building — I reply within one business day.
            </p>

            <dl className="mt-10 space-y-6">
              <div className="border-t border-line pt-3">
                <dt className="eyebrow">Email</dt>
                <dd className="mt-2">
                  <a
                    href={`mailto:${SITE.email}`}
                    className="border-b border-line pb-0.5 text-sm hover:border-ink"
                  >
                    {SITE.email}
                  </a>
                </dd>
              </div>
              <div className="border-t border-line pt-3">
                <dt className="eyebrow">Phone &amp; Direct</dt>
                <dd className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <a
                    href={SITE.phoneHref}
                    className="border-b border-line pb-0.5 text-sm hover:border-ink"
                  >
                    {SITE.phone}
                  </a>
                  {SITE.directChannels.map((c) => (
                    <a
                      key={c.label}
                      href={c.href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-muted hover:text-ink"
                    >
                      {c.label}
                    </a>
                  ))}
                </dd>
              </div>
              <div className="border-t border-line pt-3">
                <dt className="eyebrow">Based in</dt>
                <dd className="mt-2 text-sm">{SITE.location}</dd>
              </div>
              <div className="border-t border-line pt-3">
                <dt className="eyebrow">Languages</dt>
                <dd className="mt-2 text-sm">{LANGUAGES.join(" · ")}</dd>
              </div>
              <div className="border-t border-line pt-3">
                <dt className="eyebrow">Elsewhere</dt>
                <dd className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                  {SITE.socials.map((s) => (
                    <a
                      key={s.label}
                      href={s.href}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-muted hover:text-ink"
                    >
                      {s.label}
                    </a>
                  ))}
                  <a
                    href={SITE.resumeUrl}
                    download={SITE.resumeDownloadName}
                    className="text-sm text-muted hover:text-ink"
                  >
                    Resume (PDF)
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          <div data-enter className="md:col-span-7">
            <ContactForm />
          </div>
        </div>
      </section>
    </PageShell>
  );
}
