"use client";

import { forwardRef, type AnchorHTMLAttributes } from "react";
import { useRouter } from "next/navigation";
import { useTransitionRouter } from "@/components/transition/transition-provider";
import { triggerHaptic, type HapticPattern } from "@/lib/haptics";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  hapticPattern?: HapticPattern | false;
};

/**
 * Drop-in replacement for next/link. Keeps a real href for accessibility,
 * middle-click and crawlers, prefetches on hover/focus, forwards refs cleanly,
 * fires synchronous tactile haptic feedback, and hands normal clicks to the
 * synchronized Barba.js curtain timeline.
 */
export const TransitionLink = forwardRef<HTMLAnchorElement, Props>(function TransitionLink(
  { href, children, onClick, onMouseEnter, onFocus, hapticPattern = "nav", ...rest },
  ref,
) {
  const { navigate } = useTransitionRouter();
  const router = useRouter();

  return (
    <a
      ref={ref}
      href={href}
      onMouseEnter={(e) => {
        router.prefetch(href);
        onMouseEnter?.(e);
      }}
      onFocus={(e) => {
        router.prefetch(href);
        onFocus?.(e);
      }}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        if (hapticPattern !== false) {
          triggerHaptic(hapticPattern);
        }
        onClick?.(e);
        navigate(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
});
