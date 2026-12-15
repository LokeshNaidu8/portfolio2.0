import { NextResponse } from "next/server";
import { normalizeEnvCredential, verifyRazorpaySignature } from "@/lib/razorpay";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { verified: false, error: "Invalid verification payload." },
        { status: 400 },
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { verified: false, error: "Malformed JSON body." },
      { status: 400 },
    );
  }

  const orderId = typeof body.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
  const paymentId =
    typeof body.razorpay_payment_id === "string" ? body.razorpay_payment_id.trim() : "";
  const signature =
    typeof body.razorpay_signature === "string" ? body.razorpay_signature.trim() : "";

  if (!orderId || !paymentId || !signature) {
    return NextResponse.json(
      { verified: false, error: "Missing required Razorpay verification fields." },
      { status: 400 },
    );
  }

  const keyId = normalizeEnvCredential(
    process.env.RAZORPAY_KEY_ID || process.env.NEXT_RAZORPAY_KEY_ID,
  );
  const keySecret = normalizeEnvCredential(process.env.RAZORPAY_KEY_SECRET);

  // Only permit demo verification when server credentials are unconfigured (local preview mode)
  if (!keyId || !keySecret) {
    const isValidPreviewOrder =
      orderId.startsWith("order_demo_") &&
      paymentId.startsWith("pay_demo_") &&
      signature === "sig_demo_preview";

    if (!isValidPreviewOrder) {
      return NextResponse.json(
        { verified: false, error: "Invalid preview payment verification payload." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      {
        verified: true,
        mockMode: true,
        orderId,
        paymentId,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  }

  const verified = verifyRazorpaySignature({
    orderId,
    paymentId,
    signature,
    secret: keySecret,
  });

  if (!verified) {
    return NextResponse.json(
      { verified: false, error: "Payment signature could not be verified." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      verified: true,
      mockMode: false,
      orderId,
      paymentId,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
