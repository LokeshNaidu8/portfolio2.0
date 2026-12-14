"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import { Coffee, Sparkles, PartyPopper } from "lucide-react";
import { KineticHeadline, PageMotion } from "@/components/ui/kinetic-text";
import type { TapriPhase } from "@/components/three/chai-tapri-scene";
import { ChaiCheckoutModal } from "@/components/chai/chai-checkout-modal";
import { CHAI_TIERS, type ChaiTier } from "@/lib/site";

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

export default function ChaiPage() {
  const [selectedTier, setSelectedTier] = useState<ChaiTier>(CHAI_TIERS[1]); // Default highlight Masala Chai ₹29
  const [checkoutTier, setCheckoutTier] = useState<ChaiTier | null>(null);
  const [phase, setPhase] = useState<TapriPhase>("idle");
  const [speechBubble, setSpeechBubble] = useState<string>(
    "Hmm... Masala Chai ₹29 or royal Glenburn Darjeeling ₹99? Tap the 3D menu board or a card below!",
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [cupsServed, setCupsServed] = useState(0);

  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const handleOpenTier = (tier: ChaiTier) => {
    setSelectedTier(tier);
    setCheckoutTier(tier);
  };

  const handlePaymentSuccess = ({
    tier,
    supporterName,
    note,
  }: {
    tier: ChaiTier;
    supporterName: string;
    note: string;
  }) => {
    clearTimers();
    setCheckoutTier(null);
    setSelectedTier(tier);
    setCupsServed((c) => c + 1);

    // Phase 1: Chai Wala lifts brass ketli & pours steaming chai
    setPhase("pouring");
    setSpeechBubble(`Order confirmed! Chai Wala is pouring a fresh ${tier.name} (₹${tier.priceInr})...`);
    setToastMessage(`₹${tier.priceInr} ${tier.name} ordered by ${supporterName}!`);

    // Phase 2: Chai Wala hands cup across the counter
    const t1 = window.setTimeout(() => {
      setPhase("handing");
      setSpeechBubble("Ooh, smell that adrak & elaichi — passing the hot cup over now!");
    }, 1850);

    // Phase 3: Lokesh catches it, cheers & confetti bursts!
    const t2 = window.setTimeout(() => {
      setPhase("celebrating");
      const noteSuffix = note ? ` ("${note}")` : "";
      setSpeechBubble(`${supporterName}: ${tier.thankYouLine}${noteSuffix}`);
    }, 3300);

    // Phase 4: Calmly settle back to idle after celebration
    const t3 = window.setTimeout(() => {
      setPhase("idle");
    }, 9500);

    // Auto-dismiss top toast cleanly
    const t4 = window.setTimeout(() => {
      setToastMessage(null);
    }, 6500);

    timersRef.current = [t1, t2, t3, t4];
  };

  return (
    <PageMotion>
      {/* Celebratory Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            role="status"
            initial={{ opacity: 0, y: -24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-amber-400/50 bg-[#1B1430] px-5 py-2.5 text-xs font-semibold text-amber-100 shadow-2xl"
          >
            <PartyPopper className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="whitespace-nowrap">{toastMessage}</span>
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
            <div className="rounded-2xl border border-line bg-surface px-4 py-2">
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
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5"
            >
              <Coffee className="h-4 w-4" />
              <span>Order {selectedTier.shortLabel} — ₹{selectedTier.priceInr}</span>
            </button>
          </div>
        </div>

        {/* Lokesh's Live Witty Speech Bubble (Cleanly above the 3D Tapri) */}
        <motion.div
          key={speechBubble}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          data-testid="lokesh-speech-bubble"
          className={`mt-4 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-medium transition-colors ${
            phase === "celebrating"
              ? "border-amber-400/60 bg-amber-500/12 text-ink"
              : "border-line bg-surface text-ink"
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
          <ChaiTapriScene
            activeTier={selectedTier}
            phase={phase}
            onSelectTier={handleOpenTier}
          />
        </div>
      </section>

      {/* 4 Interactive INR Chai Tier Cards (Synced with 3D Menu Board) */}
      <section className="shell cv-auto pb-24 pt-6">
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
                className={`interactive-card group relative flex flex-col justify-between overflow-hidden rounded-3xl border bg-surface p-6 text-left transition-shadow hover:shadow-xl ${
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
                  <span>Pour this cup</span>
                  <span className="transition-transform group-hover:translate-x-1">→</span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      <ChaiCheckoutModal
        tier={checkoutTier}
        isOpen={Boolean(checkoutTier)}
        onClose={() => setCheckoutTier(null)}
        onSuccess={handlePaymentSuccess}
      />
    </PageMotion>
  );
}
