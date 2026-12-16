"use client";

import { useEffect, useRef } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";
import { stripLucideClassesFromElement } from "@/lib/stack-shield";

export interface IconProps extends Omit<LucideProps, "ref"> {
  icon: LucideIcon;
}

/**
 * Shared icon wrapper that preserves sizing, stroke, and color utility classes
 * while stripping `lucide` and `lucide-*` DOM signature classes on mount.
 */
export function Icon({ icon: LucideComponent, ...props }: IconProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (svgRef.current) {
      stripLucideClassesFromElement(svgRef.current);
    }
  });

  return <LucideComponent ref={svgRef} {...props} />;
}
