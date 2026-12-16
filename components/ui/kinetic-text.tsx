"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

/**
 * GSAP Masked Word Reveal headline.
 * Wraps each word in an overflow-hidden mask and animates inner spans
 * via pure GPU transform + opacity with crisp stagger, respecting reduced motion.
 */
export function KineticHeadline({
  words,
  highlightIndices = [],
  className = "",
  as = "h1",
  scrollTriggered = false,
}: {
  words: string[];
  highlightIndices?: number[];
  className?: string;
  as?: "h1" | "h2";
  scrollTriggered?: boolean;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const el = headingRef.current;
    if (!el) return;

    const innerWords = el.querySelectorAll<HTMLElement>("[data-masked-word]");
    if (!innerWords.length) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(innerWords, { yPercent: 0, opacity: 1 });
      return;
    }

    const ctx = gsap.context(() => {
      gsap.fromTo(
        innerWords,
        { yPercent: 108, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.78,
          stagger: 0.048,
          ease: "power3.out",
          clearProps: "transform",
          ...(scrollTriggered
            ? {
                scrollTrigger: {
                  trigger: el,
                  start: "top 88%",
                  once: true,
                },
              }
            : { delay: 0.06 }),
        },
      );
    }, el);

    return () => ctx.revert();
  }, [words, scrollTriggered]);

  const Tag = as;
  const sizeClass = as === "h1" ? "text-display" : "text-title";

  return (
    <Tag
      ref={headingRef}
      className={`font-display ${sizeClass} font-bold [text-wrap:balance] ${className}`}
    >
      {words.map((word, idx) => {
        const isHighlight = highlightIndices.includes(idx);
        return (
          <span
            key={`${word}-${idx}`}
            className="mr-[0.26em] inline-block overflow-hidden align-bottom last:mr-0"
          >
            <span
              data-masked-word
              className={`inline-block will-change-transform ${
                isHighlight ? "text-gradient-shimmer" : ""
              }`}
            >
              {word}
            </span>
          </span>
        );
      })}
    </Tag>
  );
}

/**
 * Playful GSAP word-flip ticker for Lokesh's witty developer hooks.
 * Automatically pauses when scrolled offscreen or tab is hidden to avoid background re-renders.
 */
export function WordFlip({
  phrases,
  intervalMs = 3100,
  className = "",
}: {
  phrases: readonly string[];
  intervalMs?: number;
  className?: string;
}) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const wordRef = useRef<HTMLSpanElement>(null);
  const inViewRef = useRef(true);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (phrases.length <= 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const el = hostRef.current;
    let observer: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          inViewRef.current = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.01 },
      );
      observer.observe(el);
    }

    const id = window.setInterval(() => {
      if (document.hidden || !inViewRef.current) return;
      const wordEl = wordRef.current;
      if (!wordEl) {
        setIndex((prev) => (prev + 1) % phrases.length);
        return;
      }
      gsap.to(wordEl, {
        y: -10,
        opacity: 0,
        duration: 0.16,
        ease: "power2.in",
        onComplete: () => {
          setIndex((prev) => (prev + 1) % phrases.length);
        },
      });
    }, intervalMs);

    return () => {
      window.clearInterval(id);
      observer?.disconnect();
    };
  }, [phrases.length, intervalMs]);

  useEffect(() => {
    const wordEl = wordRef.current;
    if (!wordEl) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(wordEl, { y: 0, opacity: 1 });
      return;
    }
    gsap.fromTo(
      wordEl,
      { y: 10, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.24, ease: "power3.out", clearProps: "transform" },
    );
  }, [index]);

  return (
    <span
      ref={hostRef}
      className={`relative inline-flex items-baseline overflow-hidden align-baseline ${className}`}
    >
      <span ref={wordRef} className="inline-block font-semibold text-accent-text">
        {phrases[index]}
      </span>
    </span>
  );
}

/**
 * Smooth GPU page entrance wrapper for route-transitioned pages (powered by GSAP).
 */
export function PageMotion({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { opacity: 0.99, y: 10 },
        { opacity: 1, y: 0, duration: 0.34, ease: "power3.out", clearProps: "transform" },
      );
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={wrapRef} className={className}>
      {children}
    </div>
  );
}
