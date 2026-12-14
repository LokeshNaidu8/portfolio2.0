"use client";

import { forwardRef, type AnchorHTMLAttributes } from "react";
import { useRouter } from "next/navigation";
import { useTransitionRouter } from "@/components/transition/transition-provider";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

/**
 * Drop-in replacement for next/link. Keeps a real href for accessibility,
 * middle-click and crawlers, prefetches on hover/focus, forwards refs cleanly,
 * and hands normal clicks to the synchronized Barba.js curtain timeline.
 */
export const TransitionLink = forwardRef<HTMLAnchorElement, Props>(function TransitionLink(
  { href, children, onClick, onMouseEnter, onFocus, ...rest },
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
        onClick?.(e);
        navigate(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
});
