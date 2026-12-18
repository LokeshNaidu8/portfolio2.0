"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

interface NeuralNode {
  id: number;
  cx: number;
  cy: number;
  r: number;
}

const NEURAL_NODES: readonly NeuralNode[] = [
  { id: 0, cx: 12, cy: 14, r: 3.1 },
  { id: 1, cx: 12, cy: 28, r: 3.1 },
  { id: 2, cx: 12, cy: 42, r: 3.1 },
  { id: 3, cx: 29, cy: 9, r: 3.2 },
  { id: 4, cx: 29, cy: 21, r: 3.5 },
  { id: 5, cx: 29, cy: 35, r: 3.5 },
  { id: 6, cx: 29, cy: 47, r: 3.2 },
  { id: 7, cx: 48, cy: 14, r: 3.4 },
  { id: 8, cx: 48, cy: 28, r: 4.3 },
  { id: 9, cx: 48, cy: 42, r: 3.4 },
  { id: 10, cx: 67, cy: 18, r: 3.3 },
  { id: 11, cx: 67, cy: 38, r: 3.3 },
  { id: 12, cx: 83, cy: 14, r: 3.0 },
  { id: 13, cx: 83, cy: 42, r: 3.0 },
] as const;

const NEURAL_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 3], [0, 4], [1, 4], [1, 5], [2, 5], [2, 6],
  [3, 7], [4, 7], [4, 8], [5, 8], [5, 9], [6, 9],
  [7, 10], [8, 10], [8, 11], [9, 11], [10, 12], [11, 13],
  [7, 8], [8, 9], [10, 11],
] as const;

export interface GemmaDownloadVisualizerProps {
  progress: number;
  isReady?: boolean;
  isDownloading?: boolean;
  className?: string;
}

export function GemmaDownloadVisualizer({
  progress,
  isReady = false,
  isDownloading = false,
  className = "",
}: GemmaDownloadVisualizerProps) {
  const safeProgress = Math.min(100, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const litNodeCount = isReady
    ? NEURAL_NODES.length
    : Math.max(1, Math.round((safeProgress / 100) * NEURAL_NODES.length));

  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    if (!isReady) {
      setCelebrating(false);
      return;
    }
    setCelebrating(true);
    const timer = window.setTimeout(() => setCelebrating(false), 1200);
    return () => window.clearTimeout(timer);
  }, [isReady]);

  return (
    <div
      data-testid="gemma-neural-grid"
      data-ready={isReady ? "true" : "false"}
      data-lit-nodes={litNodeCount}
      className={`relative flex shrink-0 items-center justify-center rounded-xl border border-line/80 bg-surface/80 px-2 py-1.5 backdrop-blur-sm ${className}`}
    >
      <svg
        viewBox="0 0 96 56"
        className="h-11 w-[76px] overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="gemma-neural-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--ui-accent))" />
            <stop offset="55%" stopColor="hsl(var(--ui-accent-2))" />
            <stop offset="100%" stopColor="hsl(var(--ui-accent-3))" />
          </linearGradient>
        </defs>

        {NEURAL_EDGES.map(([aIdx, bIdx], edgeIdx) => {
          const a = NEURAL_NODES[aIdx];
          const b = NEURAL_NODES[bIdx];
          const active = Math.max(aIdx, bIdx) < litNodeCount;
          return (
            <g key={`e-${edgeIdx}`}>
              <line
                x1={a.cx}
                y1={a.cy}
                x2={b.cx}
                y2={b.cy}
                stroke="currentColor"
                strokeWidth="1"
                className="text-line/70"
              />
              <motion.line
                x1={a.cx}
                y1={a.cy}
                x2={b.cx}
                y2={b.cy}
                stroke="url(#gemma-neural-grad)"
                strokeWidth="1.35"
                strokeLinecap="round"
                initial={false}
                animate={{
                  opacity: celebrating
                    ? [0.4, 1, 0.7]
                    : active
                      ? isDownloading
                        ? [0.35, 0.95, 0.35]
                        : 0.72
                      : 0,
                }}
                transition={
                  celebrating
                    ? { duration: 0.85, delay: edgeIdx * 0.025, ease: "easeOut" }
                    : isDownloading && active
                      ? {
                          duration: 1.5,
                          repeat: Infinity,
                          delay: (edgeIdx % 6) * 0.16,
                          ease: "easeInOut",
                        }
                      : { duration: 0.3, ease: "easeOut" }
                }
              />
            </g>
          );
        })}

        {NEURAL_NODES.map((node, idx) => {
          const isLit = idx < litNodeCount;
          const isFrontier = isDownloading && idx === Math.min(NEURAL_NODES.length - 1, litNodeCount - 1);
          return (
            <g key={node.id}>
              <motion.circle
                cx={node.cx}
                cy={node.cy}
                r={node.r + 2.8}
                stroke="url(#gemma-neural-grad)"
                strokeWidth="1"
                style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
                initial={false}
                animate={{
                  opacity: celebrating ? [0, 0.9, 0] : isFrontier ? [0.15, 0.8, 0.15] : 0,
                  scale: celebrating ? [0.65, 1.45, 1.1] : isFrontier ? [0.85, 1.25, 0.85] : 0.85,
                }}
                transition={
                  celebrating
                    ? { duration: 0.75, delay: idx * 0.035, ease: "easeOut" }
                    : isFrontier
                      ? { duration: 1.1, repeat: Infinity, ease: "easeInOut" }
                      : { duration: 0.2 }
                }
              />

              <motion.rect
                x={node.cx - node.r}
                y={node.cy - node.r}
                width={node.r * 2}
                height={node.r * 2}
                rx={idx === 8 ? 2 : 1.2}
                transform={`rotate(45 ${node.cx} ${node.cy})`}
                fill={isLit ? "url(#gemma-neural-grad)" : "hsl(var(--ui-bg))"}
                stroke={isLit ? "url(#gemma-neural-grad)" : "hsl(var(--ui-line))"}
                strokeWidth="1.1"
                style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
                initial={false}
                animate={{
                  opacity: isLit ? 1 : 0.48,
                  scale: celebrating ? [1, 1.28, 1] : isFrontier ? [1, 1.18, 1] : 1,
                }}
                transition={
                  celebrating
                    ? { duration: 0.65, delay: idx * 0.03, ease: "easeOut" }
                    : { duration: 0.3, ease: "easeOut" }
                }
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
