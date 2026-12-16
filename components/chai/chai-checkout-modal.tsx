"use client";

import { useEffect, useState } from "react";
import { Modal, ModalBody, ModalContent, ModalHeader } from "@heroui/react";
import {
  AlertCircle,
  Coffee,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { CHAI_TIERS, type ChaiTier } from "@/lib/site";
import { MAX_CHAI_QUANTITY, MIN_CHAI_QUANTITY } from "@/lib/razorpay";
import { pauseSmoothScroll, resumeSmoothScroll } from "@/lib/scroll-bus";
import { triggerHaptic } from "@/lib/haptics";
import {
  useRazorpayCheckout,
  type VerifiedChaiReceipt,
} from "@/lib/use-razorpay-checkout";

export function ChaiCheckoutModal({
  tier,
  isOpen,
  onClose,
  onSelectTier,
  onVerified,
  onDismissed,
  onPaymentError,
}: {
  tier: ChaiTier | null;
  isOpen: boolean;
  onClose: () => void;
  onSelectTier: (tier: ChaiTier) => void;
  onVerified: (receipt: VerifiedChaiReceipt) => void;
  onDismissed: () => void;
  onPaymentError: (message: string) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const [supporterName, setSupporterName] = useState("");
  const [note, setNote] = useState("");

  const { status, isBusy, error, clearError, startCheckout } = useRazorpayCheckout();

  // Pause smooth scrolling while modal is open so inside-scroll works cleanly
  useEffect(() => {
    if (isOpen) {
      pauseSmoothScroll();
    } else {
      resumeSmoothScroll();
      clearError();
    }
    return () => {
      resumeSmoothScroll();
    };
  }, [isOpen, clearError]);

  // Reset quantity to 1 whenever the modal freshly opens
  useEffect(() => {
    if (isOpen) {
      setQuantity(1);
    }
  }, [isOpen]);

  if (!tier) return null;

  const totalInr = tier.priceInr * quantity;

  const handleDecrement = () => {
    triggerHaptic("micro");
    clearError();
    setQuantity((q) => Math.max(MIN_CHAI_QUANTITY, q - 1));
  };

  const handleIncrement = () => {
    triggerHaptic("micro");
    clearError();
    setQuantity((q) => Math.min(MAX_CHAI_QUANTITY, q + 1));
  };

  const handlePayClick = () => {
    if (isBusy) return;
    triggerHaptic("nav");
    void startCheckout({
      tier,
      quantity,
      supporterName,
      message: note,
      onVerified: (receipt) => {
        setSupporterName("");
        setNote("");
        setQuantity(1);
        onVerified(receipt);
      },
      onDismiss: () => {
        onDismissed();
      },
      onError: (msg) => {
        onPaymentError(msg);
      },
    });
  };

  const buttonLabel =
    status === "creating-order"
      ? "Creating Razorpay Order..."
      : status === "awaiting-payment"
        ? "Opening Razorpay Checkout..."
        : status === "verifying"
          ? "Verifying Payment Signature..."
          : `Pay ₹${totalInr} via Razorpay`;

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open && !isBusy) onClose();
      }}
      placement="center"
      scrollBehavior="inside"
      hideCloseButton
      backdrop="blur"
      classNames={{
        wrapper: "z-[100] p-3 sm:p-4",
        base: "m-0 max-h-[90dvh] w-full max-w-md overflow-hidden rounded-3xl border border-line/80 bg-surface/92 text-ink shadow-2xl backdrop-blur-2xl",
        header: "p-0",
        body: "px-5 py-5 sm:px-6",
      }}
    >
      <ModalContent data-scroll-prevent>
        {() => (
          <>
            {/* Glassmorphic Active-Theme Checkout Header */}
            <ModalHeader className="block">
              <div
                className="relative overflow-hidden border-b border-line/60 px-5 py-4 sm:px-6"
                style={{
                  backgroundImage:
                    "linear-gradient(125deg, hsl(var(--ui-accent) / 0.22), hsl(var(--ui-accent-2) / 0.14), hsl(var(--ui-accent-3) / 0.16))",
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-md"
                      style={{
                        backgroundImage:
                          "linear-gradient(135deg, hsl(var(--ui-accent)), hsl(var(--ui-accent-2)))",
                      }}
                    >
                      <Coffee className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-accent-text">
                        Razorpay INR Checkout
                      </p>
                      <h2 className="font-display text-lg font-bold leading-tight text-ink">
                        Lokesh Naidu — Chai Stall
                      </h2>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      triggerHaptic("micro");
                      onClose();
                    }}
                    data-cursor="highlight"
                    aria-label="Close checkout modal"
                    className="tactile-press flex h-8 w-8 items-center justify-center rounded-full border border-line/70 bg-bg/70 text-ink transition-colors hover:border-accent hover:text-accent-text disabled:opacity-40"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </ModalHeader>

            <ModalBody className="space-y-4">
              {/* Quick Tier Selector (Syncs live with the 3D Tapri cup highlight) */}
              <div>
                <span className="mb-2 block font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  Choose Your Brew
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {CHAI_TIERS.map((item) => {
                    const active = item.id === tier.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          triggerHaptic("select");
                          clearError();
                          onSelectTier(item);
                        }}
                        data-cursor="highlight"
                        className={`tactile-press flex items-center justify-between rounded-2xl border px-3 py-2 text-left transition-all ${
                          active
                            ? "border-accent bg-accent/12 text-ink shadow-sm ring-1 ring-accent/35"
                            : "border-line/70 bg-bg/60 text-muted hover:border-accent/50 hover:text-ink"
                        }`}
                      >
                        <span className="truncate pr-2 text-xs font-semibold">
                          {item.shortLabel}
                        </span>
                        <span className="font-mono text-xs font-bold text-accent-text">
                          ₹{item.priceInr}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Brew + Cup Quantity Stepper (1–10) */}
              <div className="rounded-2xl border border-line/80 bg-bg/75 p-4 backdrop-blur-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-text">
                      Selected Cup
                    </span>
                    <p className="mt-0.5 font-display text-base font-bold text-ink">
                      {tier.name}
                    </p>
                  </div>

                  {/* Quantity Stepper */}
                  <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface/90 p-1">
                    <button
                      type="button"
                      disabled={isBusy || quantity <= MIN_CHAI_QUANTITY}
                      onClick={handleDecrement}
                      data-cursor="highlight"
                      aria-label="Decrease cup quantity"
                      className="tactile-press flex h-7 w-7 items-center justify-center rounded-full text-ink transition-colors hover:bg-accent/15 hover:text-accent-text disabled:opacity-35"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span
                      data-testid="chai-qty-value"
                      className="min-w-[1.5rem] text-center font-mono text-sm font-bold text-ink"
                    >
                      {quantity}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy || quantity >= MAX_CHAI_QUANTITY}
                      onClick={handleIncrement}
                      data-cursor="highlight"
                      aria-label="Increase cup quantity"
                      className="tactile-press flex h-7 w-7 items-center justify-center rounded-full text-ink transition-colors hover:bg-accent/15 hover:text-accent-text disabled:opacity-35"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live INR Math Breakdown */}
                <div className="mt-3 flex items-center justify-between border-t border-line/60 pt-2.5">
                  <span
                    data-testid="chai-order-summary"
                    className="font-mono text-xs text-muted"
                  >
                    {quantity} × {tier.name} = ₹{totalInr}
                  </span>
                  <span className="font-display text-xl font-extrabold text-accent-text">
                    ₹{totalInr}
                  </span>
                </div>
              </div>

              {/* Optional Supporter Name & Short Note */}
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="chai-supporter-name"
                    className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted"
                  >
                    Supporter Name (optional)
                  </label>
                  <input
                    id="chai-supporter-name"
                    type="text"
                    maxLength={80}
                    disabled={isBusy}
                    value={supporterName}
                    onChange={(e) => setSupporterName(e.target.value)}
                    placeholder="Your Name (or Secret Admirer)"
                    className="h-10 w-full rounded-xl border border-line/80 bg-bg/80 px-3.5 text-sm text-ink placeholder:text-muted/75 outline-none transition-colors focus:border-accent"
                  />
                </div>

                <div>
                  <label
                    htmlFor="chai-note"
                    className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted"
                  >
                    Short Note (optional)
                  </label>
                  <textarea
                    id="chai-note"
                    rows={2}
                    maxLength={240}
                    disabled={isBusy}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Drop a message or bug report..."
                    className="w-full resize-none rounded-xl border border-line/80 bg-bg/80 px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/75 outline-none transition-colors focus:border-accent"
                  />
                </div>
              </div>

              {/* Inline Retryable Error Banner */}
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-ink"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <div className="flex-1">
                    <p className="font-medium leading-relaxed">{error}</p>
                    <button
                      type="button"
                      onClick={handlePayClick}
                      data-cursor="highlight"
                      className="tactile-press mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-text hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Try again</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Primary Razorpay CTA */}
              <button
                type="button"
                disabled={isBusy}
                onClick={handlePayClick}
                data-cursor="highlight"
                data-testid="razorpay-pay-btn"
                className="tactile-press flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-5 py-3.5 text-sm font-bold text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-65"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{buttonLabel}</span>
              </button>

              <p className="flex items-center justify-center gap-1.5 text-center font-mono text-[10px] text-muted">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>UPI, Cards & NetBanking via Razorpay · HMAC-SHA256 verified</span>
              </p>
            </ModalBody>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
