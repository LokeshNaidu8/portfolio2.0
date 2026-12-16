import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Generates the Razorpay HMAC-SHA256 signature for `orderId|paymentId`.
 * Server-only helper (uses `node:crypto`).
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
 * Server-only helper (uses `node:crypto`).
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
