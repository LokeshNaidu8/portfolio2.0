"use client";

import { useEffect, useState } from "react";
import { Modal, ModalBody, ModalContent, ModalHeader } from "@heroui/react";
import { CheckCircle2, Coffee, CreditCard, Landmark, ShieldCheck, Smartphone, X } from "lucide-react";
import { SITE, type ChaiTier } from "@/lib/site";
import { pauseSmoothScroll, resumeSmoothScroll } from "@/lib/scroll-bus";

type PaymentMethod = "upi" | "card" | "netbanking";

export function ChaiCheckoutModal({
  tier,
  isOpen,
  onClose,
  onSuccess,
}: {
  tier: ChaiTier | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (payload: { tier: ChaiTier; supporterName: string; note: string }) => void;
}) {
  const [supporterName, setSupporterName] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("upi");
  const [processing, setProcessing] = useState(false);

  // Pause smooth scrolling while modal is open so inside-scroll works flawlessly
  useEffect(() => {
    if (isOpen) pauseSmoothScroll();
    else resumeSmoothScroll();
    return () => {
      resumeSmoothScroll();
    };
  }, [isOpen]);

  if (!tier) return null;

  const handleConfirmPayment = () => {
    if (processing) return;
    setProcessing(true);

    /**
     * Production Django REST Framework + Razorpay Integration Hook:
     * 1. POST `${process.env.NEXT_PUBLIC_API_URL}/api/payments/razorpay/create-order/`
     *    with `{ tier_id: tier.id, amount_inr: tier.priceInr, supporter_name: supporterName, note }`.
     * 2. Open `new window.Razorpay({ key, order_id, amount, currency: "INR", handler })`.
     * 3. In `handler(response)`, POST `/api/payments/razorpay/verify/` with
     *    `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature`.
     * 4. On 200 OK from Django DRF, call `onSuccess(...)` below to pour the 3D Chai!
     */
    window.setTimeout(() => {
      setProcessing(false);
      onSuccess({
        tier,
        supporterName: supporterName.trim() || "Kind Stranger",
        note: note.trim(),
      });
      setSupporterName("");
      setNote("");
    }, 520);
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open && !processing) onClose();
      }}
      placement="center"
      scrollBehavior="inside"
      hideCloseButton
      backdrop="blur"
      classNames={{
        wrapper: "z-[100] p-3 sm:p-4",
        base: "m-0 max-h-[88dvh] w-full max-w-md overflow-hidden rounded-3xl border border-line bg-surface text-ink shadow-2xl",
        header: "p-0",
        body: "px-5 py-5 sm:px-6",
      }}
    >
      <ModalContent data-lenis-prevent>
        {() => (
          <>
            {/* Razorpay-inspired vibrant INR checkout header */}
            <ModalHeader className="block">
              <div
                className="flex items-center justify-between px-5 py-4 text-white sm:px-6"
                style={{
                  backgroundImage: `linear-gradient(125deg, #1D4ED8, ${tier.accentColor})`,
                }}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20">
                    <Coffee className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-white/85">
                      Razorpay Checkout · INR (₹)
                    </p>
                    <h2 className="font-display text-lg font-bold leading-tight">{SITE.name}</h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close checkout modal"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </ModalHeader>

            <ModalBody className="space-y-5">
              {/* Selected Tier Summary */}
              <div className="flex items-center justify-between rounded-2xl border border-line bg-bg p-4">
                <div>
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-text">
                    Selected Tapri Order
                  </span>
                  <p className="mt-0.5 font-display text-lg font-bold text-ink">{tier.name}</p>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl font-bold text-ink">₹{tier.priceInr}</p>
                  <span className="font-mono text-[10px] text-muted">INR · 1 Cup</span>
                </div>
              </div>

              {/* Payment Method Tabs */}
              <div>
                <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Payment Method
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "upi", label: "UPI / GPay", icon: Smartphone },
                      { id: "card", label: "Card", icon: CreditCard },
                      { id: "netbanking", label: "Netbank", icon: Landmark },
                    ] as const
                  ).map((m) => {
                    const Icon = m.icon;
                    const active = method === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setMethod(m.id)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-semibold transition-all ${
                          active
                            ? "border-accent bg-accent/12 text-accent-text"
                            : "border-line bg-bg text-muted hover:text-ink"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Supporter Name & Note */}
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="chai-supporter-name"
                    className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted"
                  >
                    Your Name (optional)
                  </label>
                  <input
                    id="chai-supporter-name"
                    type="text"
                    value={supporterName}
                    onChange={(e) => setSupporterName(e.target.value)}
                    placeholder="e.g., Priya from Engineering"
                    className="h-10 w-full rounded-xl border border-line bg-bg px-3.5 text-sm text-ink outline-none focus:border-accent"
                  />
                </div>

                <div>
                  <label
                    htmlFor="chai-note"
                    className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted"
                  >
                    Witty Note for Lokesh (optional)
                  </label>
                  <input
                    id="chai-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Keep shipping those AWS Kinesis/SQS pipelines!"
                    className="h-10 w-full rounded-xl border border-line bg-bg px-3.5 text-sm text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Primary Demo Payment Confirm Action */}
              <button
                type="button"
                disabled={processing}
                onClick={handleConfirmPayment}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 py-3.5 text-sm font-bold text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {processing
                    ? "Verifying with Razorpay Demo..."
                    : `Pay ₹${tier.priceInr} (Test Mode) & Pour Chai`}
                </span>
              </button>

              <p className="flex items-center justify-center gap-1.5 text-center font-mono text-[10px] text-muted">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>Demo Razorpay INR checkout · Ready for Django DRF signature verify</span>
              </p>
            </ModalBody>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
