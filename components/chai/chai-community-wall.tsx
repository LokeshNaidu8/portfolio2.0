"use client";

import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { motion } from "framer-motion";
import {
  Coffee,
  Heart,
  Loader2,
  LogOut,
  Shield,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  isVerifiedOwnerEmail,
  OWNER_ADMIN_EMAIL,
  RETENTION_DAYS,
  type SupporterEntry,
} from "@/lib/chai-supporters";
import {
  deleteChaiSupporterByAdmin,
  pruneExpiredChaiSupporters,
  signInOwnerWithGoogle,
  signOutOwner,
  subscribeOwnerAuth,
} from "@/lib/chai-supporters-firestore";
import { triggerHaptic } from "@/lib/haptics";
import type { ChaiTier } from "@/lib/site";

interface ChaiCommunityWallProps {
  supporters: SupporterEntry[];
  loading: boolean;
  error: string | null;
  selectedTier: ChaiTier;
  onOrderFirstChai: (tier: ChaiTier) => void;
  onRefreshWall: () => Promise<void>;
  onNotify: (tone: "success" | "info" | "error", message: string) => void;
}

export function ChaiCommunityWall({
  supporters,
  loading,
  error,
  selectedTier,
  onOrderFirstChai,
  onRefreshWall,
  onNotify,
}: ChaiCommunityWallProps) {
  const [ownerUser, setOwnerUser] = useState<User | null>(null);
  const [manageOpen, setManageOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeOwnerAuth((u) => setOwnerUser(u));
    return unsub;
  }, []);

  const isOwner = isVerifiedOwnerEmail(ownerUser?.email, ownerUser?.emailVerified);

  const handleToggleManage = () => {
    triggerHaptic("micro");
    setManageOpen((prev) => !prev);
  };

  const handleOwnerLogin = async () => {
    triggerHaptic("nav");
    setBusyAction("login");
    try {
      const signedIn = await signInOwnerWithGoogle();
      if (!isVerifiedOwnerEmail(signedIn.email, signedIn.emailVerified)) {
        await signOutOwner();
        onNotify(
          "error",
          `Owner controls are restricted to ${OWNER_ADMIN_EMAIL}. Signed back out.`,
        );
      } else {
        onNotify("success", "Signed in as wall owner. You can prune or manage supporters.");
      }
    } catch {
      onNotify("info", "Google sign-in was closed or cancelled.");
    } finally {
      setBusyAction(null);
    }
  };

  const handlePruneNow = async () => {
    triggerHaptic("nav");
    setBusyAction("prune");
    try {
      const res = await pruneExpiredChaiSupporters({ force: true, maxBatch: 50 });
      await onRefreshWall();
      onNotify(
        "success",
        res.deletedCount > 0
          ? `Cleaned up ${res.deletedCount} supporter record(s) older than ${RETENTION_DAYS} days.`
          : `All Firestore records are within the ${RETENTION_DAYS}-day window (0 expired).`,
      );
    } catch {
      onNotify("error", "Could not run expired cleanup right now. Please try again.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteEntry = async (entry: SupporterEntry) => {
    triggerHaptic("micro");
    setBusyAction(`delete:${entry.id}`);
    try {
      await deleteChaiSupporterByAdmin(entry.id);
      await onRefreshWall();
      onNotify("info", `Removed entry from ${entry.supporterName}.`);
    } catch {
      onNotify("error", "Could not remove supporter entry.");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="shell cv-auto pb-24 pt-4">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow uppercase tracking-[0.18em]">Community Wall</span>
          <h2 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">
            Recent Chai Supporters
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="flex items-center gap-1.5 font-mono text-[11px] text-muted">
            <Heart className="h-3.5 w-3.5 text-accent-text" />
            <span>
              Real verified pours · auto-cleared after 3 months.
            </span>
          </p>

          <button
            type="button"
            onClick={handleToggleManage}
            data-cursor="highlight"
            aria-expanded={manageOpen}
            aria-label="Toggle owner wall management"
            className={`tactile-press inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors ${
              isOwner
                ? "border-emerald-500/50 bg-emerald-500/12 text-emerald-400"
                : "border-line/80 bg-surface/75 text-muted hover:border-accent/50 hover:text-ink"
            }`}
          >
            <Shield className="h-3 w-3" />
            <span>{isOwner ? "Owner" : "Manage"}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Owner Firestore Management Drawer */}
      {manageOpen && (
        <div
          data-testid="chai-owner-panel"
          className="mb-5 flex flex-col gap-3 rounded-2xl border border-line/85 bg-surface/90 p-4 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="text-xs text-muted">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
              Firestore 3-Month Cost Control
            </p>
            <p className="mt-0.5">
              Entries older than {RETENTION_DAYS} days (3 months) are automatically removed to keep
              Firestore storage and costs minimal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isOwner ? (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handlePruneNow()}
                  data-cursor="highlight"
                  className="tactile-press inline-flex items-center gap-1.5 rounded-full border border-accent/45 bg-accent/12 px-3.5 py-1.5 font-mono text-[11px] font-semibold text-accent-text transition-colors hover:bg-accent hover:text-accent-ink disabled:opacity-50"
                >
                  {busyAction === "prune" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  <span>Prune &gt; 3 Months</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => {
                    triggerHaptic("micro");
                    void signOutOwner();
                  }}
                  data-cursor="highlight"
                  className="tactile-press inline-flex items-center gap-1.5 rounded-full border border-line bg-bg/75 px-3 py-1.5 font-mono text-[11px] text-muted hover:text-ink"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleOwnerLogin()}
                data-cursor="highlight"
                className="tactile-press inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-1.5 font-mono text-[11px] font-semibold text-accent-ink disabled:opacity-50"
              >
                {busyAction === "login" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Shield className="h-3.5 w-3.5" />
                )}
                <span>Owner Sign-In</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div
          data-testid="chai-supporters-loading"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="h-40 animate-pulse rounded-3xl border border-line/60 bg-surface/55 p-5"
            >
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-xl bg-line/60" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-28 rounded bg-line/60" />
                  <div className="h-2.5 w-16 rounded bg-line/50" />
                </div>
              </div>
              <div className="mt-5 h-3 w-full rounded bg-line/50" />
              <div className="mt-2 h-3 w-3/4 rounded bg-line/40" />
            </div>
          ))}
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div
          role="alert"
          data-testid="chai-supporters-error"
          className="rounded-3xl border border-rose-500/35 bg-surface/85 p-6 text-center backdrop-blur-md"
        >
          <p className="font-display text-base font-bold text-ink">{error}</p>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("micro");
              void onRefreshWall();
            }}
            className="tactile-press mt-3 inline-flex items-center gap-2 rounded-full border border-accent/45 bg-accent/12 px-4 py-2 font-mono text-xs font-semibold text-accent-text"
          >
            Retry Loading Wall
          </button>
        </div>
      )}

      {/* Honest Empty State (When No Verified Supporters Exist Yet) */}
      {!loading && !error && supporters.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          data-testid="chai-supporters-empty"
          className="relative overflow-hidden rounded-3xl border border-line/85 bg-surface/85 p-8 text-center backdrop-blur-md sm:p-10"
          style={{
            backgroundImage:
              "linear-gradient(135deg, hsl(var(--ui-accent) / 0.08), transparent 55%, hsl(var(--ui-accent-2) / 0.08))",
          }}
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/35 bg-accent/12 text-accent-text shadow-sm">
            <Coffee className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-display text-xl font-bold text-ink sm:text-2xl">
            No support yet — you can be the first supporter!
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            No one has poured a chai on the Tapri wall yet. Buy Lokesh a chai to encourage him
            and claim the first spot for the next 3 months.
          </p>
          <button
            type="button"
            onClick={() => onOrderFirstChai(selectedTier)}
            data-cursor="highlight"
            data-testid="chai-first-supporter-btn"
            className="tactile-press mt-6 inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink shadow-lg shadow-accent/25 transition-transform hover:-translate-y-0.5"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              Buy Lokesh a {selectedTier.shortLabel} — ₹{selectedTier.priceInr}
            </span>
          </button>
        </motion.div>
      )}

      {/* Real Firestore Supporters Grid */}
      {!loading && !error && supporters.length > 0 && (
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
                  <div className="flex min-w-0 items-center gap-2.5">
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
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-full border border-line/80 bg-bg/75 px-2.5 py-1 font-mono text-[11px] font-bold text-accent-text">
                      ₹{entry.totalInr}
                    </span>
                    {isOwner && (
                      <button
                        type="button"
                        disabled={busyAction === `delete:${entry.id}`}
                        onClick={() => void handleDeleteEntry(entry)}
                        aria-label={`Delete supporter entry from ${entry.supporterName}`}
                        className="tactile-press flex h-7 w-7 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 disabled:opacity-40"
                      >
                        {busyAction === `delete:${entry.id}` ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Trash2 className="h-3 w-3" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-muted">
                  &ldquo;{entry.note || "Cheers for the awesome work!"}&rdquo;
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
      )}
    </section>
  );
}
