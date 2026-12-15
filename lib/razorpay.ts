import { createHmac, timingSafeEqual } from "node:crypto";
import { hslTokenToRgb } from "./geo-overlay";

export type ChaiTierId = "chai" | "masala-chai" | "ooty-chai" | "glenburn-chai";

export interface ServerChaiMenuEntry {
  id: ChaiTierId;
  name: string;
  priceInr: number;
}

/**
 * Authoritative server-side INR price map.
 * Clients only send `tierId` and `quantity` — never trusted monetary amounts.
 */
export const CHAI_PRICE_MAP: Record<ChaiTierId, ServerChaiMenuEntry> = {
  chai: { id: "chai", name: "Chai", priceInr: 20 },
  "masala-chai": { id: "masala-chai", name: "Masala Chai", priceInr: 29 },
  "ooty-chai": { id: "ooty-chai", name: "Special Ooty Chai", priceInr: 49 },
  "glenburn-chai": { id: "glenburn-chai", name: "Glenburn Chai from Darjeeling", priceInr: 99 },
};

export const MIN_CHAI_QUANTITY = 1;
export const MAX_CHAI_QUANTITY = 10;

export interface CreateOrderInput {
  tierId?: unknown;
  quantity?: unknown;
  supporterName?: unknown;
  message?: unknown;
}

export interface ValidatedChaiOrder {
  tier: ServerChaiMenuEntry;
  quantity: number;
  amountInr: number;
  amountInPaise: number;
  supporterName: string;
  message: string;
}

export function normalizeEnvCredential(value: string | undefined): string {
  if (!value) return "";
  let cleaned = value.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

export function formatRazorpayGatewayError(
  status: number,
  gatewayError?: { code?: string; description?: string; reason?: string },
): { status: number; message: string } {
  const description = sanitizeNoteField(gatewayError?.description ?? "", 180);
  if (status === 401 || status === 403) {
    return {
      status: 502,
      message:
        "Razorpay authentication failed. Please verify RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings → Secrets (Test or Live key pair).",
    };
  }
  if (/access denied/i.test(description)) {
    return {
      status: 400,
      message:
        "Razorpay returned Access Denied for your API keys. Switch to Test Mode keys (rzp_test_...) if Live KYC/Payment Gateway is pending, and check IP whitelisting in Razorpay Settings → API Keys.",
    };
  }
  if (status === 400 && description) {
    return {
      status: 400,
      message: `Razorpay rejected the order: ${description}`,
    };
  }
  if (description) {
    return {
      status: 502,
      message: `Razorpay error (${status}): ${description}`,
    };
  }
  return {
    status: 502,
    message: `Unable to create Razorpay order (HTTP ${status}). Please try again.`,
  };
}

export function sanitizeNoteField(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

export function isValidChaiTierId(value: unknown): value is ChaiTierId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CHAI_PRICE_MAP, value);
}

/**
 * Strictly validates tierId, quantity (integer 1–10), and optional supporter fields,
 * computing authoritative INR and paise totals on the server.
 */
export function validateChaiOrderInput(
  input: CreateOrderInput,
): { ok: true; data: ValidatedChaiOrder } | { ok: false; error: string } {
  if (!isValidChaiTierId(input.tierId)) {
    return {
      ok: false,
      error: "Invalid chai tier selected. Choose chai, masala-chai, ooty-chai, or glenburn-chai.",
    };
  }

  const rawQuantity = input.quantity === undefined ? 1 : input.quantity;
  if (
    typeof rawQuantity !== "number" ||
    !Number.isInteger(rawQuantity) ||
    rawQuantity < MIN_CHAI_QUANTITY ||
    rawQuantity > MAX_CHAI_QUANTITY
  ) {
    return {
      ok: false,
      error: `Quantity must be a whole number between ${MIN_CHAI_QUANTITY} and ${MAX_CHAI_QUANTITY}.`,
    };
  }

  const tier = CHAI_PRICE_MAP[input.tierId];
  const amountInr = tier.priceInr * rawQuantity;
  const amountInPaise = amountInr * 100;

  return {
    ok: true,
    data: {
      tier,
      quantity: rawQuantity,
      amountInr,
      amountInPaise,
      supporterName: sanitizeNoteField(input.supporterName, 80) || "Secret Admirer",
      message: sanitizeNoteField(input.message, 240),
    },
  };
}

/**
 * Generates the Razorpay HMAC-SHA256 signature for `orderId|paymentId`.
 */
export function computeRazorpaySignature(
  orderId: string,
  paymentId: string,
  secret: string,
): string {
  return createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
}

/**
 * Verifies a Razorpay payment signature in constant time using `crypto.timingSafeEqual`.
 * Rejects empty inputs, malformed hex lengths, or non-matching signatures.
 */
export function verifyRazorpaySignature({
  orderId,
  paymentId,
  signature,
  secret,
}: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  if (orderId.length > 128 || paymentId.length > 128 || signature.length > 256) return false;

  const expected = computeRazorpaySignature(orderId, paymentId, secret);
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(signature.trim().toLowerCase(), "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Converts a CSS HSL space-separated token (e.g. `192 94% 52%`) to a `#RRGGBB` hex string
 * for Razorpay's `theme.color` option.
 */
export function hslTokenToHex(token: string, fallbackHex = "#0EA5E9"): string {
  if (!token || !token.trim()) return fallbackHex;
  const rgb = hslTokenToRgb(token, { r: 14, g: 165, b: 233 });
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase();
}
