import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { isProductionProtectionActive } from "@/lib/envGuard";
import { createRateLimiter, extractClientIp } from "@/lib/rate-limit";
import {
  formatRazorpayGatewayError,
  normalizeEnvCredential,
  validateChaiOrderInput,
} from "@/lib/razorpay";
import { isValidSameOriginRequest } from "@/lib/request-guard";

export const runtime = "nodejs";

const RAZORPAY_ORDERS_ENDPOINT = "https://api.razorpay.com/v1/orders";
const orderRateLimiter = createRateLimiter({ maxRequests: 25, windowMs: 60_000 });

export async function POST(request: Request) {
  if (!isValidSameOriginRequest(request.headers)) {
    return NextResponse.json(
      { error: "Forbidden: invalid request origin." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host") || "";
  if (
    isProductionProtectionActive(host, {
      origin: request.headers.get("origin"),
      referer: request.headers.get("referer"),
    })
  ) {
    const clientIp = extractClientIp(request.headers);
    const rateDecision = orderRateLimiter.check(`create-order:${clientIp}`);
    if (!rateDecision.allowed) {
      return NextResponse.json(
        { error: "Too many payment attempts. Please wait a moment and retry." },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(rateDecision.retryAfterSeconds),
          },
        },
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Malformed JSON body." }, { status: 400 });
  }

  const validation = validateChaiOrderInput({
    tierId: body.tierId,
    quantity: body.quantity,
    supporterName: body.supporterName,
    message: body.message,
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { tier, quantity, amountInr, amountInPaise, supporterName, message } = validation.data;
  const keyId = normalizeEnvCredential(
    process.env.RAZORPAY_KEY_ID || process.env.NEXT_RAZORPAY_KEY_ID,
  );
  const keySecret = normalizeEnvCredential(process.env.RAZORPAY_KEY_SECRET);

  // Graceful preview fallback when Razorpay credentials are not configured locally
  if (!keyId || !keySecret) {
    const demoOrderId = `order_demo_${randomBytes(6).toString("hex")}`;
    return NextResponse.json(
      {
        mockMode: true,
        orderId: demoOrderId,
        amount: amountInPaise,
        amountInr,
        currency: "INR",
        tierId: tier.id,
        tierName: tier.name,
        quantity,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
    const receipt = `chai_${Date.now()}_${randomBytes(3).toString("hex")}`.slice(0, 40);
    const notes: Record<string, string> = {
      tierId: tier.id,
      tierName: tier.name,
      quantity: String(quantity),
      supporterName,
    };
    if (message) {
      notes.message = message;
    }

    const razorpayRes = await fetch(RAZORPAY_ORDERS_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: "INR",
        receipt,
        notes,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });

    if (!razorpayRes.ok) {
      let gatewayError: { code?: string; description?: string; reason?: string } | undefined;
      try {
        const errBody = (await razorpayRes.json()) as {
          error?: { code?: string; description?: string; reason?: string };
        };
        gatewayError = errBody?.error;
      } catch {
        /* non-JSON gateway error */
      }
      const mapped = formatRazorpayGatewayError(razorpayRes.status, gatewayError);
      return NextResponse.json(
        { error: mapped.message },
        { status: mapped.status, headers: { "Cache-Control": "no-store" } },
      );
    }

    const orderData = (await razorpayRes.json()) as {
      id?: string;
      amount?: number;
      currency?: string;
    };

    if (!orderData.id || typeof orderData.amount !== "number") {
      return NextResponse.json(
        { error: "Unexpected response from payment gateway." },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        mockMode: false,
        keyId,
        orderId: orderData.id,
        amount: orderData.amount,
        amountInr,
        currency: orderData.currency || "INR",
        tierId: tier.id,
        tierName: tier.name,
        quantity,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "Payment gateway is temporarily unreachable. Please retry in a moment." },
      { status: 502 },
    );
  }
}
