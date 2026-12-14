import { STACK } from "@/lib/site";

const WORDS = STACK.flatMap((g) => g.items);

/** One slow horizontal line driven purely on the GPU compositor via CSS keyframes (0% JS main-thread work). */
export function Marquee() {
  return (
    <div
      className="overflow-hidden border-y border-line py-3.5"
      aria-hidden
    >
      <div className="marquee-track flex w-max gap-8 whitespace-nowrap">
        {[...WORDS, ...WORDS].map((w, i) => (
          <span
            key={i}
            className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted"
          >
            {w}
            <span className="ml-8 text-accent-text/60">/</span>
          </span>
        ))}
      </div>
    </div>
  );
}
