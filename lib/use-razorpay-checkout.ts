"use client";

import { useCallback, useState } from "react";
import { hslTokenToHex } from "@/lib/razorpay";
import type { ChaiTier } from "@/lib/site";

const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureEvent {
  error?: {
    code?: string;
    description?: string;
    reason?: string;
  };
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description: string;
  prefill?: {
    name?: string;
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
    escape?: boolean;
    backdropclose?: boolean;
  };
  handler: (response: RazorpayHandlerResponse) => void;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", handler: (response: RazorpayFailureEvent) => void) => void;
}

type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser environment."));
  }
  if (typeof window.Razorpay === "function") {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_SCRIPT_SRC}"]`,
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => {
          razorpayScriptPromise = null;
          reject(new Error("Could not load Razorpay Checkout script."));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error("Could not load Razorpay Checkout. Please check your connection."));
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

function readActiveThemeHex(): string {
  if (typeof window === "undefined") return "#0EA5E9";
  const accentToken = getComputedStyle(document.documentElement)
    .getPropertyValue("--accent")
    .trim();
  return hslTokenToHex(accentToken, "#0EA5E9");
}

function generatePreviewPaymentId(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `pay_demo_${hex}`;
}

export type CheckoutStatus = "idle" | "creating-order" | "awaiting-payment" | "verifying";

export interface VerifiedChaiReceipt {
  tier: ChaiTier;
  quantity: number;
  totalInr: number;
  supporterName: string;
  note: string;
  orderId: string;
  paymentId: string;
  mockMode: boolean;
  timestamp: string;
}

export interface StartChaiCheckoutArgs {
  tier: ChaiTier;
  quantity: number;
  supporterName: string;
  message: string;
  onVerified: (receipt: VerifiedChaiReceipt) => void;
  onDismiss?: () => void;
  onError?: (message: string) => void;
}

interface CreateOrderApiResponse {
  mockMode?: boolean;
  orderId?: string;
  amount?: number;
  amountInr?: number;
  currency?: string;
  error?: string;
}

interface VerifyApiResponse {
  verified?: boolean;
  mockMode?: boolean;
  orderId?: string;
  paymentId?: string;
  error?: string;
}

/**
 * Reusable Razorpay Standard Checkout hook:
 * - Lazily loads & caches `checkout.razorpay.com/v1/checkout.js`
 * - Creates authoritative INR orders via `/api/razorpay/create-order`
 * - Verifies HMAC-SHA256 signatures via `/api/razorpay/verify`
 * - Falls back cleanly when preview mode (`mockMode: true`) is returned by the server
 */
export function useRazorpayCheckout() {
  const [status, setStatus] = useState<CheckoutStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const verifyPayment = useCallback(
    async (
      payload: RazorpayHandlerResponse,
      context: {
        tier: ChaiTier;
        quantity: number;
        totalInr: number;
        supporterName: string;
        note: string;
        mockMode: boolean;
      },
      onVerified: (receipt: VerifiedChaiReceipt) => void,
      onError?: (message: string) => void,
    ) => {
      setStatus("verifying");
      try {
        const verifyRes = await fetch("/api/razorpay/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const verifyData = (await verifyRes.json()) as VerifyApiResponse;

        if (!verifyRes.ok || !verifyData.verified) {
          const msg =
            verifyData.error || "Payment verification failed. Please retry or contact Lokesh.";
          setError(msg);
          setStatus("idle");
          onError?.(msg);
          return;
        }

        setStatus("idle");
        setError(null);
        onVerified({
          tier: context.tier,
          quantity: context.quantity,
          totalInr: context.totalInr,
          supporterName: context.supporterName,
          note: context.note,
          orderId: verifyData.orderId || payload.razorpay_order_id,
          paymentId: verifyData.paymentId || payload.razorpay_payment_id,
          mockMode: Boolean(verifyData.mockMode ?? context.mockMode),
          timestamp: new Date().toISOString(),
        });
      } catch {
        const msg = "Could not reach verification server. Please retry.";
        setError(msg);
        setStatus("idle");
        onError?.(msg);
      }
    },
    [],
  );

  const startCheckout = useCallback(
    async ({
      tier,
      quantity,
      supporterName,
      message,
      onVerified,
      onDismiss,
      onError,
    }: StartChaiCheckoutArgs) => {
      if (status !== "idle") return;
      setError(null);
      setStatus("creating-order");

      const cleanName = supporterName.trim() || "Secret Admirer";
      const cleanMessage = message.trim();

      try {
        const orderRes = await fetch("/api/razorpay/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tierId: tier.id,
            quantity,
            supporterName: cleanName,
            message: cleanMessage,
          }),
        });

        const orderData = (await orderRes.json()) as CreateOrderApiResponse;
        if (!orderRes.ok || !orderData.orderId || typeof orderData.amount !== "number") {
          const msg = orderData.error || "Unable to start checkout right now. Please try again.";
          setError(msg);
          setStatus("idle");
          onError?.(msg);
          return;
        }

        const totalInr = orderData.amountInr ?? Math.round(orderData.amount / 100);

        // Local preview mode when Razorpay keys are not configured in env
        if (orderData.mockMode) {
          setStatus("awaiting-payment");
          await new Promise((resolve) => window.setTimeout(resolve, 420));
          const previewPaymentId = generatePreviewPaymentId();
          await verifyPayment(
            {
              razorpay_order_id: orderData.orderId,
              razorpay_payment_id: previewPaymentId,
              razorpay_signature: "sig_demo_preview",
            },
            {
              tier,
              quantity,
              totalInr,
              supporterName: cleanName,
              note: cleanMessage,
              mockMode: true,
            },
            onVerified,
            onError,
          );
          return;
        }

        const publicKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim();
        if (!publicKey) {
          const msg =
            "NEXT_PUBLIC_RAZORPAY_KEY_ID is not configured. Add it to your environment to launch Razorpay Checkout.";
          setError(msg);
          setStatus("idle");
          onError?.(msg);
          return;
        }

        await loadRazorpayCheckoutScript();
        const RazorpayCtor = window.Razorpay;
        if (typeof RazorpayCtor !== "function") {
          const msg = "Razorpay Checkout failed to initialize. Please retry.";
          setError(msg);
          setStatus("idle");
          onError?.(msg);
          return;
        }

        setStatus("awaiting-payment");
        let settled = false;

        const rzp = new RazorpayCtor({
          key: publicKey,
          amount: orderData.amount,
          currency: orderData.currency || "INR",
          order_id: orderData.orderId,
          name: "Lokesh Naidu — Chai Stall",
          description: `${quantity}x ${tier.name}`,
          prefill: {
            name: cleanName,
          },
          theme: {
            color: readActiveThemeHex(),
          },
          modal: {
            escape: true,
            backdropclose: true,
            ondismiss: () => {
              if (settled) return;
              settled = true;
              setStatus("idle");
              onDismiss?.();
            },
          },
          handler: (response) => {
            if (settled) return;
            settled = true;
            void verifyPayment(
              response,
              {
                tier,
                quantity,
                totalInr,
                supporterName: cleanName,
                note: cleanMessage,
                mockMode: false,
              },
              onVerified,
              onError,
            );
          },
        });

        rzp.on("payment.failed", (failure) => {
          if (settled) return;
          settled = true;
          const reason =
            failure?.error?.description ||
            failure?.error?.reason ||
            "Payment did not go through. No worries — you can retry anytime.";
          setError(reason);
          setStatus("idle");
          onError?.(reason);
        });

        rzp.open();
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : "Something went wrong while opening Razorpay. Please retry.";
        setError(msg);
        setStatus("idle");
        onError?.(msg);
      }
    },
    [status, verifyPayment],
  );

  return {
    status,
    isBusy: status !== "idle",
    error,
    clearError,
    startCheckout,
  };
}
