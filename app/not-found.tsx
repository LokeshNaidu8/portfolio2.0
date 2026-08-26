import { TransitionLink } from "@/components/transition/transition-link";
import { PageShell } from "@/components/transition/page-shell";

export default function NotFound() {
  return (
    <PageShell>
      <section className="shell grid min-h-[60vh] content-center py-24">
        <span data-enter className="eyebrow">
          404
        </span>
        <h1 data-enter className="mt-5 max-w-[20ch] font-display text-title">
          That page isn't here.
        </h1>
        <p data-enter className="mt-5 max-w-[62ch] text-lede text-muted">
          The link may be old, or the URL may have a typo. The index has everything.
        </p>
        <div data-enter className="mt-9">
          <TransitionLink
            href="/"
            className="inline-block bg-accent px-5 py-3 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-ink"
          >
            Back to index
          </TransitionLink>
        </div>
      </section>
    </PageShell>
  );
}
