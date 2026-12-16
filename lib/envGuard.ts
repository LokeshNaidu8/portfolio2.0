/**
 * Centralized environment and host guard separating local development / Google AI Studio
 * preview sessions from live production deployments.
 *
 * Returns `false` (all anti-replication & stealth layers bypassed) during development,
 * on local hosts, or inside Google AI Studio preview environments.
 */

export const PRODUCTION_ALLOWED_HOSTS = [
  "lokeshnaidu.in",
  "www.lokeshnaidu.in",
] as const;

const LOCAL_HOST_SET = new Set(["localhost", "127.0.0.1", "::1", "0.0.0.0"]);

export function extractNormalizedHostname(rawHostOrUrl?: string | null): string {
  if (!rawHostOrUrl) return "";
  const first = rawHostOrUrl.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!first) return "";

  if (first.includes("://")) {
    try {
      return new URL(first).hostname.toLowerCase();
    } catch {
      return "";
    }
  }

  // Handle bracketed IPv6 like [::1]:3000
  if (first.startsWith("[")) {
    const endBracket = first.indexOf("]");
    if (endBracket !== -1) {
      return first.slice(1, endBracket).toLowerCase();
    }
  }

  // Strip optional :port on hostnames or IPv4 addresses (leave bare ::1 intact)
  const colonCount = (first.match(/:/g) ?? []).length;
  if (colonCount === 1) {
    return first.split(":")[0] ?? "";
  }
  return first;
}

/**
 * Matches local dev hosts (`localhost`, `127.0.0.1`) and Google AI Studio
 * workspace / preview hosts (`*.aistudio.google.com`, `*.googleusercontent.com`,
 * `*.scf.usercontent.goog`, `*.webcontainer.io`, and `ais-dev-*`/`ais-pre-*.run.app`).
 */
export function isLocalOrAiStudioHost(rawHostOrUrl?: string | null): boolean {
  const hostname = extractNormalizedHostname(rawHostOrUrl);
  if (!hostname) return false;

  if (LOCAL_HOST_SET.has(hostname) || hostname.endsWith(".localhost")) {
    return true;
  }

  if (
    hostname === "aistudio.google.com" ||
    hostname.endsWith(".aistudio.google.com") ||
    hostname.endsWith(".googleusercontent.com") ||
    hostname.endsWith(".scf.usercontent.goog") ||
    hostname.endsWith(".usercontent.goog") ||
    hostname.endsWith(".webcontainer.io")
  ) {
    return true;
  }

  if (
    (hostname.startsWith("ais-dev-") || hostname.startsWith("ais-pre-")) &&
    hostname.endsWith(".run.app")
  ) {
    return true;
  }

  return false;
}

export interface ProductionProtectionOptions {
  origin?: string | null;
  referer?: string | null;
  hostname?: string | null;
  nodeEnv?: string | undefined;
  allowAiStudioDev?: string | undefined;
}

/**
 * Master gate controlling whether anti-replication, stealth, and strict security
 * enforcement should be active.
 *
 * Returns `false` in development (`NODE_ENV !== "production"`), when
 * `ALLOW_AISTUDIO_DEV === "true"`, or when the incoming host/origin/referer
 * belongs to local dev or Google AI Studio preview.
 */
export function isProductionProtectionActive(
  host?: string,
  options?: ProductionProtectionOptions,
): boolean {
  const nodeEnv =
    options && "nodeEnv" in options ? options.nodeEnv : process.env.NODE_ENV;
  if (nodeEnv !== "production") {
    return false;
  }

  const allowAiStudioDev =
    options && "allowAiStudioDev" in options
      ? options.allowAiStudioDev
      : process.env.ALLOW_AISTUDIO_DEV;
  if (allowAiStudioDev === "true") {
    return false;
  }

  const candidates: Array<string | null | undefined> = [
    host,
    options?.hostname,
    options?.origin,
    options?.referer,
  ];

  for (const candidate of candidates) {
    if (isLocalOrAiStudioHost(candidate)) {
      return false;
    }
  }

  if (
    !host &&
    !options?.hostname &&
    typeof window !== "undefined" &&
    window.location?.hostname &&
    isLocalOrAiStudioHost(window.location.hostname)
  ) {
    return false;
  }

  return true;
}

/**
 * Client-side convenience wrapper checking `NODE_ENV !== "production"` and
 * local/AI Studio preview hostnames so debugging and live previews remain unrestricted.
 */
export function isClientDevOrPreviewEnvironment(
  hostname?: string,
  nodeEnvOverride?: string,
): boolean {
  const effectiveEnv = nodeEnvOverride ?? process.env.NODE_ENV;
  if (effectiveEnv !== "production") {
    return true;
  }

  if (process.env.NEXT_PUBLIC_ALLOW_AISTUDIO_DEV === "true") {
    return true;
  }

  const targetHost =
    hostname ??
    (typeof window !== "undefined" ? window.location?.hostname ?? "" : "");
  return isLocalOrAiStudioHost(targetHost);
}
