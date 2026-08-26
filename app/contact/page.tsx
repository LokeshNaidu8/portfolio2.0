import type { Metadata } from "next";
import { PageShell } from "@/components/transition/page-shell";
import { ContactForm } from "@/components/sections/contact-form";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact — Lokesh Naidu",
  description: "Project enquiries, collaborations, and everything in between.",
};

export default function ContactPage() {
  return (
    <PageShell>
      <section className="shell pb-24 pt-16 md:pt-24">
        <span data-enter className="eyebrow">
          Contact
        </span>
        <h1 data-enter className="mt-6 max-w-[16ch] font-display text-title">
          Tell me what you're building.
        </h1>

        <div className="mt-12 grid gap-14 border-t border-line pt-10 md:grid-cols-12">
          <div data-enter className="md:col-span-5">
            <p className="max-w-[62ch] text-lede text-muted">
              The useful details: what it is, who it's for, and when it needs to exist. I reply to
              everything within two working days.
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
                <dt className="eyebrow">Based in</dt>
                <dd className="mt-2 text-sm">{SITE.location}</dd>
              </div>
              <div className="border-t border-line pt-3">
                <dt className="eyebrow">Elsewhere</dt>
                <dd className="mt-2 flex gap-4">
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
