import { ArrowLeft, Coffee } from "lucide-react";
import { TransitionLink } from "@/components/transition/transition-link";
import { PageMotion } from "@/components/ui/kinetic-text";

export default function NotFound() {
  return (
    <PageMotion className="shell flex min-h-[75vh] flex-col items-start justify-center pt-20">
      <span className="eyebrow uppercase tracking-[0.18em] text-accent-text">Error 404</span>
      <h1 className="mt-4 font-display text-display font-bold">
        This route went for <span className="text-gradient-shimmer">cutting chai.</span>
      </h1>
      <p className="mt-4 max-w-[46ch] text-base text-muted">
        Even my AWS Kinesis/SQS consumer couldn&apos;t locate this page. Head back home or grab a virtual cup
        at the Tapri instead.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <TransitionLink
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3.5 text-sm font-semibold text-accent-ink shadow-md shadow-accent/25 transition-transform hover:-translate-y-0.5"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back Home</span>
        </TransitionLink>
        <TransitionLink
          href="/chai"
          className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-5 py-3.5 text-sm font-semibold text-ink transition-colors hover:border-accent hover:text-accent-text"
        >
          <Coffee className="h-4 w-4 text-accent-text" />
          <span>Buy me a Chai</span>
        </TransitionLink>
      </div>
    </PageMotion>
  );
}
