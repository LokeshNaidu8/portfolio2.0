"use client";

import { useRef } from "react";
import { usePathname } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

/**
 * Entry choreography for whatever the curtain just uncovered. Any element
 * marked data-enter joins a staggered rise; the curtain lift and this run
 * concurrently so the page feels like it was already there.
 */
export function PageShell({ children }: { children: React.ReactNode }) {
  const scope = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useGSAP(
    () => {
      const items = gsap.utils.toArray<HTMLElement>("[data-enter]");
      if (!items.length) return;
      gsap.fromTo(
        items,
        { y: 28, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          ease: "power3.out",
          stagger: 0.07,
          delay: 0.35,
        },
      );
    },
    { scope, dependencies: [pathname] },
  );

  return <div ref={scope}>{children}</div>;
}
