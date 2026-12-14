"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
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
 * Playful spring word-flip ticker for Lokesh's witty developer hooks.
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
  const inViewRef = useRef(true);
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced || phrases.length <= 1) return;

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
      setIndex((prev) => (prev + 1) % phrases.length);
    }, intervalMs);

    return () => {
      window.clearInterval(id);
      observer?.disconnect();
    };
  }, [phrases.length, intervalMs, reduced]);

  return (
    <span
      ref={hostRef}
      className={`relative inline-flex items-baseline overflow-hidden align-baseline ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={phrases[index]}
          initial={reduced ? false : { y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={reduced ? undefined : { y: -12, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="inline-block font-semibold text-accent-text"
        >
          {phrases[index]}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Smooth GPU page entrance wrapper for Barba-transitioned pages.
 */
export function PageMotion({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      initial={reduced ? false : { opacity: 0.99, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
