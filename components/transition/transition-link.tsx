"use client";

import { useRouter } from "next/navigation";
import type { AnchorHTMLAttributes } from "react";
import { useTransitionRouter } from "@/components/transition/transition-provider";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

/**
 * Drop-in replacement for next/link. Keeps a real href for accessibility,
 * middle-click and crawlers, but hands normal clicks to the curtain timeline.
 */
export function TransitionLink({ href, children, onClick, ...rest }: Props) {
  const { navigate } = useTransitionRouter();
  const router = useRouter();

  return (
    <a
      href={href}
      onMouseEnter={() => router.prefetch(href)}
      onFocus={() => router.prefetch(href)}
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
}
