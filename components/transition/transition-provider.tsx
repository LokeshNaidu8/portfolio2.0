"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { NAV } from "@/lib/site";

/**
 * Barba.js rebuilt for the App Router.
 *
 * Barba's model is: intercept the click, run a `leave` animation, swap the
 * container, run `enter`. Barba does the swap by fetching HTML itself, which is
 * exactly the part Next.js will not hand over. So the click interception and the
 * leave/enter timelines live here, and `router.push` performs the swap.
 *
 *   click -> cover() -> router.push -> pathname changes -> reveal()
 *
 * The curtain also doubles as the page-load intro: panels ship covered from the
 * server (see .curtain-panel) and the first reveal() lifts them.
 */

type Ctx = { navigate: (href: string) => void; busy: boolean };

const TransitionCtx = createContext<Ctx>({ navigate: () => {}, busy: false });
export const useTransitionRouter = () => useContext(TransitionCtx);

const PANEL_COUNT = 6;

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const labelFor = (href: string) =>
  NAV.find((n) => n.href === href)?.label ?? href.replace("/", "");

// Scales inversely with word length so short labels ("Work") get to be huge
// and long ones ("Contact") shrink just enough to stay on screen — same
// screen-filling feel either way, instead of a fixed size that only fits
// the shortest label and clips the longest.
const fontSizeFor = (text: string) => {
  const chars = Math.max(text.length, 1);
  const preferred = Math.min(90 / (chars * 0.6), 30);
  return `clamp(4rem, ${preferred.toFixed(1)}vw, 28rem)`;
};

export function TransitionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const curtain = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const isFirst = useRef(true);

  const [labelText, setLabelText] = useState("");
  const [busy, setBusy] = useState(false);

  const panels = () =>
    gsap.utils.toArray<HTMLElement>("[data-panel]", curtain.current ?? undefined);

  const cover = useCallback(
    () =>
      new Promise<void>((resolve) => {
        const d = reduced() ? 0.001 : 0.6;
        gsap.set(curtain.current, { pointerEvents: "auto" });
        gsap.set(panels(), { transformOrigin: "bottom" });
        gsap
          .timeline({ onComplete: () => resolve() })
          .to(panels(), {
            scaleY: 1,
            duration: d,
            ease: "power4.inOut",
            stagger: reduced() ? 0 : 0.045,
          })
          .fromTo(
            label.current,
            { yPercent: 60, opacity: 0 },
            { yPercent: 0, opacity: 1, duration: d * 0.6, ease: "power3.out" },
            `-=${d * 0.45}`,
          );
      }),
    [],
  );

  const reveal = useCallback(() => {
    const d = reduced() ? 0.001 : 0.65;
    // Land at the top of the new page while it is still hidden.
    window.__lenis?.scrollTo(0, { immediate: true });
    window.scrollTo(0, 0);

    gsap
      .timeline({
        onComplete: () => {
          gsap.set(curtain.current, { pointerEvents: "none" });
          setBusy(false);
        },
      })
      .to(label.current, { opacity: 0, duration: 0.2, ease: "power2.in" }, 0)
      .set(panels(), { transformOrigin: "top" })
      .to(panels(), {
        scaleY: 0,
        duration: d,
        ease: "power4.inOut",
        stagger: reduced() ? 0 : { each: 0.045, from: "end" },
      });
  }, []);

  // Fires on mount (page-load intro) and after every committed route change.
  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      gsap.delayedCall(0.05, reveal);
      return;
    }
    reveal();
  }, [pathname, reveal]);

  const navigate = useCallback(
    (href: string) => {
      if (busy || href === pathname) return;
      setBusy(true);
      setLabelText(labelFor(href));
      void cover().then(() => router.push(href));
    },
    [busy, cover, pathname, router],
  );

  return (
    <TransitionCtx.Provider value={{ navigate, busy }}>
      {children}

      <div
        ref={curtain}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[90] flex"
      >
        {Array.from({ length: PANEL_COUNT }).map((_, i) => (
          <div key={i} data-panel className="curtain-panel h-full flex-1 bg-accent" />
        ))}

        <div className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden">
          <span
            ref={label}
            style={{ fontSize: fontSizeFor(labelText || "Index") }}
            className="block whitespace-nowrap font-display uppercase leading-none tracking-tighter text-accent-ink opacity-0"
          >
            {labelText}
          </span>
        </div>
      </div>
    </TransitionCtx.Provider>
  );
}
