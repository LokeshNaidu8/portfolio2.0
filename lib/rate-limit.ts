import type { HeaderReader } from "./request-guard";

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

export interface RateLimiter {
  check(key: string, nowMs?: number): RateLimitDecision;
  clear(): void;
}

const MAX_TRACKED_KEYS = 2000;

/**
 * Lightweight fixed-window per-IP rate limiter for API routes.
 */
export function createRateLimiter(options: {
  maxRequests: number;
  windowMs: number;
}): RateLimiter {
  const { maxRequests, windowMs } = options;
  const buckets = new Map<string, BucketEntry>();

  const pruneExpired = (nowMs: number) => {
    for (const [k, entry] of buckets.entries()) {
      if (nowMs >= entry.resetAt) {
        buckets.delete(k);
      }
    }
    while (buckets.size >= MAX_TRACKED_KEYS) {
      const oldestKey = buckets.keys().next().value;
      if (!oldestKey) break;
      buckets.delete(oldestKey);
    }
  };

  return {
    check(key: string, nowMs = Date.now()): RateLimitDecision {
      const normalizedKey = key.trim() || "unknown";
      const existing = buckets.get(normalizedKey);

      if (!existing || nowMs >= existing.resetAt) {
        if (buckets.size >= MAX_TRACKED_KEYS) {
          pruneExpired(nowMs);
        }
        buckets.set(normalizedKey, { count: 1, resetAt: nowMs + windowMs });
        return {
          allowed: true,
          remaining: Math.max(0, maxRequests - 1),
          retryAfterSeconds: Math.ceil(windowMs / 1000),
        };
      }

      if (existing.count >= maxRequests) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
        };
      }

      existing.count += 1;
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.count),
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
      };
    },
    clear() {
      buckets.clear();
    },
  };
}

export function extractClientIp(headers: HeaderReader): string {
  const get = (name: string) => {
    if (typeof (headers as { get?: unknown }).get === "function") {
      return (headers as { get(n: string): string | null | undefined }).get(name) ?? "";
    }
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers as Record<string, string | undefined>)) {
      if (k.toLowerCase() === lower && typeof v === "string") return v;
    }
    return "";
  };

  const forwardedFor = get("x-forwarded-for").trim();
  if (forwardedFor) {
    return forwardedFor.split(",")[0]?.trim() || "unknown";
  }
  const realIp = get("x-real-ip").trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}
