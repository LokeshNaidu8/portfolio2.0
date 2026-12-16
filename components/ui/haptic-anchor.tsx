"use client";

import type { AnchorHTMLAttributes } from "react";
import { triggerHaptic, type HapticPattern } from "@/lib/haptics";

type HapticAnchorProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  hapticPattern?: HapticPattern;
};

/**
 * Lightweight client anchor for Server Components so external links
 * trigger synchronous haptic feedback and tactile press scaling cleanly.
 */
export function HapticAnchor({
  hapticPattern = "select",
  className = "",
  onClick,
  children,
  ...rest
}: HapticAnchorProps) {
  return (
    <a
      onClick={(e) => {
        triggerHaptic(hapticPattern);
        onClick?.(e);
      }}
      className={`tactile-press ${className}`.trim()}
      {...rest}
    >
      {children}
    </a>
  );
}
