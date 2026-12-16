"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Coffee,
  Heart,
  PartyPopper,
  Receipt,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { KineticHeadline, PageMotion } from "@/components/ui/kinetic-text";
import type { TapriPhase } from "@/components/three/chai-tapri-scene";
import { ChaiCheckoutModal } from "@/components/chai/chai-checkout-modal";
import { usePalette } from "@/components/theme/theme-context";
import { useStyleProtection } from "@/components/StyleProtectionProvider";
import { triggerHaptic } from "@/lib/haptics";
import { CHAI_TIERS, type ChaiTier } from "@/lib/site";
import type { VerifiedChaiReceipt } from "@/lib/use-razorpay-checkout";

const ChaiTapriScene = dynamic(
  () => import("@/components/three/chai-tapri-scene").then((m) => m.ChaiTapriScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[430px] w-full items-center justify-center rounded-3xl border border-line bg-[#1B1430] font-mono text-xs uppercase tracking-[0.16em] text-amber-200 sm:h-[500px] lg:h-[560px]">
        Lighting the Tapri stove...
      </div>
    ),
  },
);

interface SupporterEntry {
  id: string;
  supporterName: string;
  tierName: string;
  quantity: number;
  totalInr: number;
  note: string;
  paymentId: string;
  timeLabel: string;
  accentColor: string;
  isNew?: boolean;
}

type ToastState = {
  tone: "success" | "info" | "error";
  message: string;
  canRetry?: boolean;
} | null;

const INITIAL_SUPPORTERS: SupporterEntry[] = [
  {
    id: "seed-1",
    supporterName: "Rohan from Andheri",
    tierName: "Masala Chai",
    quantity: 2,
    totalInr: 58,
    note: "That AWS Kinesis/SQS throughput breakdown saved our sprint!",
    paymentId: "pay_tapri_rohan01",
    timeLabel: "Earlier today",
    accentColor: "#EC4899",
  },
  {
    id: "seed-2",
    supporterName: "Meera K.",
    tierName: "Glenburn Chai from Darjeeling",
    quantity: 1,
    totalInr: 99,
    note: "Best interactive 3D portfolio I have clicked through all year.",
    paymentId: "pay_tapri_meera02",
    timeLabel: "Yesterday",
    accentColor: "#6366F1",
  },
  {
    id: "seed-3",
    supporterName: "Secret Admirer",
    tierName: "Special Ooty Chai",
    quantity: 1,
    totalInr: 49,
    note: "Zero N+1 queries and extra elaichi — keep building!",
    paymentId: "pay_tapri_anon03",
    timeLabel: "2 days ago",
    accentColor: "#10B981",
  },
];

export default function ChaiPage() {
  const { isAutomated, ready } = useStyleProtection();
  const { triggerOverlayWave } = usePalette();
  const [selectedTier, setSelectedTier] = useState<ChaiTier>(CHAI_TIERS[1]); // Default highlight Masala Chai ₹29
  const [checkoutTier, setCheckoutTier] = useState<ChaiTier | null>(null);
  const [phase, setPhase] = useState<TapriPhase>("idle");
  const [speechBubble, setSpeechBubble] = useState<string>(
    "Hmm... Masala Chai ₹29 or royal Glenburn Darjeeling ₹99? Tap the 3D menu board or a card below!",
  );
  const [toast, setToast] = useState<ToastState>(null);
  const [cupsServed, setCupsServed] = useState(4);
  const [latestReceipt, setLatestReceipt] = useState<VerifiedChaiReceipt | null>(null);
  const [supporters, setSupporters] = useState<SupporterEntry[]>(INITIAL_SUPPORTERS);

  const timersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const showToast = (nextToast: NonNullable<ToastState>, durationMs = 6000) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(nextToast);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      clearTimers();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleOpenTier = (tier: ChaiTier) => {
    triggerHaptic("select");
    setSelectedTier(tier);
    setCheckoutTier(tier);
  };

  const handleSelectTierInModal = (tier: ChaiTier) => {
    setSelectedTier(tier);
    setCheckoutTier(tier);
  };

  const handlePaymentVerified = (receipt: VerifiedChaiReceipt) => {
    triggerHaptic("success");
    clearTimers();
    setCheckoutTier(null);
    setSelectedTier(receipt.tier);
    setLatestReceipt(receipt);
    setCupsServed((c) => c + receipt.quantity);

    // Fire celebratory diagonal background overlay wave across the entire geometric canvas
    triggerOverlayWave({ x: Math.min(180, window.innerWidth * 0.14), y: 74 });

    // Prepend verified supporter to the live Recent Chai Supporters wall
    setSupporters((prev) => [
      {
        id: `${receipt.paymentId}-${Date.now()}`,
        supporterName: receipt.supporterName,
        tierName: receipt.tier.name,
        quantity: receipt.quantity,
        totalInr: receipt.totalInr,
        note: receipt.note || receipt.tier.thankYouLine,
        paymentId: receipt.paymentId,
        timeLabel: "Just now",
        accentColor: receipt.tier.accentColor,
        isNew: true,
      },
      ...prev.map((item) => ({ ...item, isNew: false })),
    ]);

    const cupLabel = receipt.quantity === 1 ? receipt.tier.name : `${receipt.quantity}× ${receipt.tier.name}`;

    // Phase 1: Chai Wala lifts brass ketli & pours steaming chai
    setPhase("pouring");
    setSpeechBubble(
      `Payment verified! Chai Wala is pouring ${cupLabel} (₹${receipt.totalInr}) for ${receipt.supporterName}...`,
    );
    showToast({
      tone: "success",
      message: `₹${receipt.totalInr} (${cupLabel}) verified for ${receipt.supporterName}!`,
    });

    // Phase 2: Chai Wala hands cup across the counter after kettle finishes pouring
    const t1 = window.setTimeout(() => {
      setPhase("handing");
      setSpeechBubble("Ooh, smell that adrak & elaichi — passing the hot cup over now!");
    }, 3800);

    // Phase 3: Lokesh catches it, cheers & confetti bursts!
    const t2 = window.setTimeout(() => {
      setPhase("celebrating");
      const noteSuffix = receipt.note ? ` ("${receipt.note}")` : "";
      setSpeechBubble(`${receipt.supporterName}: ${receipt.tier.thankYouLine}${noteSuffix}`);
    }, 5300);

    // Phase 4: Calmly settle back to idle after celebration
    const t3 = window.setTimeout(() => {
      setPhase("idle");
    }, 11500);

    timersRef.current = [t1, t2, t3];
  };

  const handleCheckoutDismissed = () => {
    triggerHaptic("micro");
    showToast({
      tone: "info",
      message: "Checkout paused — the Chai Wala is keeping the stove warm whenever you're ready.",
      canRetry: true,
    });
  };

  const handleCheckoutError = (message: string) => {
    triggerHaptic("error");
    showToast({
      tone: "error",
      message,
      canRetry: true,
    });
  };

  return (
    <PageMotion>
      {/* Non-Intrusive Glassmorphic Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            data-testid="chai-toast"
            initial={{ opacity: 0, y: -24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className={`fixed top-20 left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-2.5 rounded-full border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-xl ${
              toast.tone === "success"
                ? "border-amber-400/50 bg-[#1B1430]/95 text-amber-100"
                : toast.tone === "error"
                  ? "border-rose-400/50 bg-[#25121B]/95 text-rose-100"
                  : "border-line bg-surface/95 text-ink"
            }`}
          >
            {toast.tone === "success" ? (
              <PartyPopper className="h-4 w-4 shrink-0 text-amber-400" />
            ) : toast.tone === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            ) : (
              <Coffee className="h-4 w-4 shrink-0 text-accent-text" />
            )}
            <span className="truncate">{toast.message}</span>
            {toast.canRetry && (
              <button
                type="button"
                onClick={() => {
                  setToast(null);
                  handleOpenTier(selectedTier);
                }}
                data-cursor="highlight"
                className="tactile-press ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold text-accent-ink"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <section className="shell pt-20 pb-6 md:pt-24">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <span className="eyebrow uppercase tracking-[0.18em]">
              Interactive 3D Indian Tapri · Razorpay INR
            </span>
            <KineticHeadline
              words={["Buy", "Lokesh", "a", "steaming", "Mumbai", "Chai."]}
              highlightIndices={[3, 5]}
              className="mt-2 !text-[clamp(2.1rem,4.2vw,3.35rem)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-line bg-surface/85 px-4 py-2 backdrop-blur-md">
              <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                Cups poured today
              </span>
              <span
                data-testid="chai-cups-count"
                className="font-display text-lg font-bold text-accent-text"
              >
                {cupsServed} {cupsServed === 1 ? "Cup" : "Cups"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleOpenTier(selectedTier)}
              data-cursor="highlight"
              className="tactile-press inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5"
            >
              <Coffee className="h-4 w-4" />
              <span>
                Order {selectedTier.shortLabel} — ₹{selectedTier.priceInr}
              </span>
            </button>
          </div>
        </div>

        {/* Lokesh's Live Witty Speech Bubble (Cleanly above the 3D Tapri) */}
        <motion.div
          key={speechBubble}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          data-testid="lokesh-speech-bubble"
          className={`mt-4 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-medium backdrop-blur-md transition-colors ${
            phase === "celebrating"
              ? "border-amber-400/60 bg-amber-500/12 text-ink"
              : "border-line bg-surface/85 text-ink"
          }`}
        >
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" />
          <p>
            <strong className="font-semibold text-accent-text">Lokesh says:</strong> &ldquo;
            {speechBubble}&rdquo;
          </p>
        </motion.div>

        {/* Giant Central Interactive 3D Chai Tapri Canvas */}
        <div className="mt-4">
          {ready && !isAutomated ? (
            <ChaiTapriScene
              activeTier={selectedTier}
              phase={phase}
              onSelectTier={handleOpenTier}
            />
          ) : ready && isAutomated ? (
            <article aria-label="Tapri Chai Menu" data-testid="plain-chai-fallback">
              <h2>Chai Tapri Menu</h2>
              <ul>
                {CHAI_TIERS.map((t) => (
                  <li key={t.id}>
                    {t.name} (₹{t.priceInr}) — {t.wittyPitch}
                  </li>
                ))}
              </ul>
            </article>
          ) : (
            <div className="flex h-[430px] w-full items-center justify-center rounded-3xl border border-line bg-[#1B1430] font-mono text-xs uppercase tracking-[0.16em] text-amber-200 sm:h-[500px] lg:h-[560px]">
              Lighting the Tapri stove...
            </div>
          )}
        </div>

        {/* Verified Confirmation Receipt Card (Slides in right below the 3D Tapri after Razorpay verify) */}
        <AnimatePresence>
          {latestReceipt && (
            <motion.div
              key={latestReceipt.paymentId}
              data-testid="chai-receipt-card"
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 280, damping: 24 }}
              className="relative mt-5 overflow-hidden rounded-3xl border border-accent/45 bg-surface/88 p-5 shadow-2xl backdrop-blur-xl sm:p-6"
              style={{
                backgroundImage:
                  "linear-gradient(135deg, hsl(var(--ui-accent) / 0.14), transparent 55%, hsl(var(--ui-accent-2) / 0.12))",
              }}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/35">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-400">
                        <Receipt className="h-3 w-3" />
                        <span>Verified Tapri Receipt</span>
                      </span>
                      {latestReceipt.mockMode && (
                        <span className="rounded-full border border-accent/35 bg-accent/10 px-2 py-0.5 font-mono text-[10px] font-medium text-accent-text">
                          Preview Mode
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-display text-xl font-bold text-ink">
                      Shukriya, {latestReceipt.supporterName}!
                    </h3>
                    <p className="mt-1 text-sm text-muted">{latestReceipt.tier.thankYouLine}</p>
                    {latestReceipt.note && (
                      <p className="mt-2 rounded-xl border border-line/70 bg-bg/70 px-3 py-2 text-xs italic text-ink">
                        &ldquo;{latestReceipt.note}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("micro");
                      setLatestReceipt(null);
                    }}
                    data-cursor="highlight"
                    aria-label="Dismiss receipt"
                    className="tactile-press hidden h-7 w-7 items-center justify-center rounded-full border border-line/70 bg-bg/70 text-muted transition-colors hover:border-accent hover:text-ink sm:flex"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                  <div className="rounded-2xl border border-line/80 bg-bg/75 px-4 py-2.5 text-left sm:text-right">
                    <p className="font-mono text-xs font-semibold text-ink">
                      {latestReceipt.quantity} × {latestReceipt.tier.name} —{" "}
                      <span className="text-accent-text">₹{latestReceipt.totalInr}</span>
                    </p>
                    <p
                      data-testid="chai-receipt-payment-id"
                      className="mt-0.5 font-mono text-[11px] text-muted"
                    >
                      Payment ID: {latestReceipt.paymentId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenTier(latestReceipt.tier)}
                    data-cursor="highlight"
                    className="tactile-press inline-flex items-center gap-1.5 rounded-full border border-accent/45 bg-accent/12 px-3.5 py-1.5 text-xs font-semibold text-accent-text transition-colors hover:bg-accent hover:text-accent-ink"
                  >
                    <Coffee className="h-3.5 w-3.5" />
                    <span>Order Another Cup</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* 4 Interactive INR Chai Tier Cards (Synced with 3D Menu Board) */}
      <section className="shell cv-auto pb-14 pt-6">
        <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="eyebrow uppercase tracking-[0.18em]">Tapri Menu (INR)</span>
            <h2 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">
              Pick a cup to trigger the 3D Chai Wala pour
            </h2>
          </div>
          <p className="font-mono text-[11px] text-muted">
            Click any card below or click the 3D menu plaques inside the scene.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CHAI_TIERS.map((tier, idx) => {
            const isSelected = selectedTier.id === tier.id;
            return (
              <motion.button
                key={tier.id}
                type="button"
                onClick={() => handleOpenTier(tier)}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -6 }}
                whileTap={{ scale: 0.98 }}
                transition={{
                  type: "spring",
                  stiffness: 330,
                  damping: 25,
                  delay: idx * 0.05,
                }}
                data-cursor="highlight"
                data-cursor-text="Pour"
                data-testid={`chai-tier-card-${tier.id}`}
                className={`tactile-press interactive-card group relative flex flex-col justify-between overflow-hidden rounded-3xl border bg-surface/85 p-6 text-left backdrop-blur-md transition-shadow hover:shadow-xl ${
                  isSelected ? "border-accent ring-2 ring-accent/25" : "border-line"
                }`}
              >
                <div
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-2"
                  style={{ backgroundColor: tier.accentColor }}
                />

                <div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm"
                      style={{ backgroundColor: tier.accentColor }}
                    >
                      <Coffee className="h-5 w-5" />
                    </span>
                    <span className="font-display text-2xl font-extrabold text-ink">
                      ₹{tier.priceInr}
                    </span>
                  </div>

                  <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-ink">
                    {tier.name}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{tier.wittyPitch}</p>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-line/80 pt-3.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-accent-text">
                  <span>Pay via Razorpay</span>
                  <span className="transition-transform group-hover:translate-x-1">→</span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* Live Recent Chai Supporters Wall */}
      <section className="shell cv-auto pb-24 pt-4">
        <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="eyebrow uppercase tracking-[0.18em]">Community Wall</span>
            <h2 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">
              Recent Chai Supporters
            </h2>
          </div>
          <p className="flex items-center gap-1.5 font-mono text-[11px] text-muted">
            <Heart className="h-3.5 w-3.5 text-accent-text" />
            <span>Verified chai pours appear live here right after checkout.</span>
          </p>
        </div>

        <div
          data-testid="chai-supporters-wall"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {supporters.map((entry) => (
            <motion.article
              key={entry.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              data-cursor="highlight"
              className={`relative flex flex-col justify-between overflow-hidden rounded-3xl border bg-surface/85 p-5 backdrop-blur-md transition-colors ${
                entry.isNew ? "border-accent ring-1 ring-accent/35" : "border-line/85"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                      style={{ backgroundColor: entry.accentColor }}
                    >
                      {entry.supporterName.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-ink">
                        {entry.supporterName}
                      </p>
                      <p className="font-mono text-[10px] text-muted">{entry.timeLabel}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-line/80 bg-bg/75 px-2.5 py-1 font-mono text-[11px] font-bold text-accent-text">
                    ₹{entry.totalInr}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-muted">
                  &ldquo;{entry.note}&rdquo;
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-2.5 font-mono text-[10px] text-muted">
                <span>
                  {entry.quantity} × {entry.tierName}
                </span>
                <span className="truncate pl-2 opacity-75">{entry.paymentId}</span>
              </div>
            </motion.article>
          ))}
        </div>
      </section>

      <ChaiCheckoutModal
        tier={checkoutTier}
        isOpen={Boolean(checkoutTier)}
        onClose={() => setCheckoutTier(null)}
        onSelectTier={handleSelectTierInModal}
        onVerified={handlePaymentVerified}
        onDismissed={handleCheckoutDismissed}
        onPaymentError={handleCheckoutError}
      />
    </PageMotion>
  );
}
