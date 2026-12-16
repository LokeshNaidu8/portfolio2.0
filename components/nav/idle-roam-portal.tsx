"use client";

import { createPortal } from "react-dom";
import type { RippleBurstState, RoamCloneState } from "@/lib/use-idle-attention";
import { PlayfulBrandWordmark } from "@/components/nav/playful-brand-wordmark";

export interface IdleRoamPortalProps {
  roamClone: RoamCloneState | null;
  roamCloneRef: React.RefObject<HTMLButtonElement | null>;
  rippleBurst: RippleBurstState | null;
  onCloneActivate: (origin: { x: number; y: number }) => void;
}

/**
 * Full-screen fixed overlay container (`inset: 0; overflow: hidden; z-index: 70`)
 * hosting the GPU-accelerated roaming "Lokesh Naidu." pill clone cleanly above the
 * navbar (z-50) yet strictly below modals (z-80..100) and the page transition curtain (z-9995).
 */
export function IdleRoamPortal({
  roamClone,
  roamCloneRef,
  rippleBurst,
  onCloneActivate,
}: IdleRoamPortalProps) {
  if (typeof document === "undefined" || !roamClone) return null;

  return createPortal(
    <div
      data-testid="brand-idle-portal-layer"
      style={{
        position: "fixed",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: 70,
      }}
    >
      <button
        ref={roamCloneRef}
        type="button"
        data-cursor="highlight"
        data-testid="brand-roam-clone"
        aria-label="Trigger background color wave"
        onPointerDown={(ev) => {
          ev.stopPropagation();
          const rect = ev.currentTarget.getBoundingClientRect();
          onCloneActivate({
            x: rect.left + rect.width * 0.5,
            y: rect.top + rect.height * 0.5,
          });
        }}
        style={{
          position: "absolute",
          left: `${roamClone.left}px`,
          top: `${roamClone.top}px`,
          width: `${roamClone.width}px`,
          height: `${roamClone.height}px`,
          willChange: "transform, opacity",
          pointerEvents: "auto",
        }}
        className="tactile-press glass-nav group flex cursor-pointer items-center justify-center rounded-full font-display text-base font-bold tracking-tight text-ink whitespace-nowrap sm:text-lg"
      >
        {rippleBurst && rippleBurst.target === "roam" && (
          <span
            key={rippleBurst.id}
            aria-hidden="true"
            data-testid="brand-idle-ripple"
            style={{
              borderColor: rippleBurst.color,
              boxShadow: `0 0 18px ${rippleBurst.color}55`,
            }}
            className="idle-pill-ripple pointer-events-none absolute inset-0 rounded-full border-2"
          />
        )}
        <PlayfulBrandWordmark />
      </button>
    </div>,
    document.body,
  );
}
