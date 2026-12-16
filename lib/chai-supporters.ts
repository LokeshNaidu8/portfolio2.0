import {
  CHAI_PRICE_MAP,
  isValidChaiTierId,
  MAX_CHAI_QUANTITY,
  MIN_CHAI_QUANTITY,
  sanitizeNoteField,
  type ChaiTierId,
} from "./razorpay";

export const CHAI_SUPPORTERS_COLLECTION = "chai_supporters";
export const RETENTION_DAYS = 90;
export const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const PRUNE_THROTTLE_MS = 24 * 60 * 60 * 1000;
export const PRUNE_STORAGE_KEY = "loki_chai_wall_last_prune_at";
export const OWNER_ADMIN_EMAIL = "lokeshwaran8799@gmail.com";

export interface SupporterEntry {
  id: string;
  supporterName: string;
  tierId: ChaiTierId;
  tierName: string;
  quantity: number;
  totalInr: number;
  note: string;
  paymentId: string;
  orderId: string;
  accentColor: string;
  createdAtMs: number;
  expiresAtMs: number;
  timeLabel: string;
  isNew?: boolean;
}

export interface ChaiSupporterReceiptInput {
  tierId: string;
  quantity: number;
  supporterName: string;
  note: string;
  paymentId: string;
  orderId: string;
  accentColor: string;
  mockMode: boolean;
}

export interface BuiltChaiSupporterDoc {
  docId: string;
  expiresAtDate: Date;
  data: {
    supporterName: string;
    tierId: ChaiTierId;
    tierName: string;
    quantity: number;
    totalInr: number;
    note: string;
    paymentId: string;
    orderId: string;
    accentColor: string;
    visibility: "public";
  };
}

export function computeExpiryDate(createdAtMs: number = Date.now()): Date {
  return new Date(createdAtMs + RETENTION_MS);
}

export function computeMinValidExpiryDate(): Date {
  return new Date("2020-01-01T00:00:00.000Z");
}

export function isSupporterExpired(expiresAtMs: number, nowMs: number = Date.now()): boolean {
  if (!Number.isFinite(expiresAtMs)) return true;
  return expiresAtMs <= nowMs;
}

export function formatSupporterTimeLabel(createdAtMs: number, nowMs: number = Date.now()): string {
  if (!Number.isFinite(createdAtMs) || createdAtMs <= 0) {
    return "Earlier";
  }

  const diffMs = Math.max(0, nowMs - createdAtMs);
  const minuteMs = 60_000;
  const hourMs = 60 * minuteMs;
  const dayMs = 24 * hourMs;

  if (diffMs < minuteMs) {
    return "Just now";
  }
  if (diffMs < hourMs) {
    const mins = Math.floor(diffMs / minuteMs);
    return `${mins}m ago`;
  }

  const createdDate = new Date(createdAtMs);
  const nowDate = new Date(nowMs);
  const sameDay =
    createdDate.getFullYear() === nowDate.getFullYear() &&
    createdDate.getMonth() === nowDate.getMonth() &&
    createdDate.getDate() === nowDate.getDate();

  if (sameDay) {
    return "Earlier today";
  }

  if (diffMs < 2 * dayMs) {
    return "Yesterday";
  }

  if (diffMs < 14 * dayMs) {
    const days = Math.floor(diffMs / dayMs);
    return `${days} days ago`;
  }

  return createdDate.toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
  });
}

const VALID_HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const VALID_PAYMENT_ID_RE = /^pay_[a-zA-Z0-9_\-]+$/;
const VALID_ORDER_ID_RE = /^order_[a-zA-Z0-9_\-]+$/;

export function buildChaiSupporterWriteData(
  input: ChaiSupporterReceiptInput,
  nowMs: number = Date.now(),
): { ok: true; value: BuiltChaiSupporterDoc } | { ok: false; reason: string } {
  if (input.mockMode) {
    return {
      ok: false,
      reason: "Preview Mode pours are not saved to the live Firestore Community Wall.",
    };
  }

  if (!isValidChaiTierId(input.tierId)) {
    return { ok: false, reason: "Invalid chai tier." };
  }

  if (
    typeof input.quantity !== "number" ||
    !Number.isInteger(input.quantity) ||
    input.quantity < MIN_CHAI_QUANTITY ||
    input.quantity > MAX_CHAI_QUANTITY
  ) {
    return { ok: false, reason: "Invalid chai quantity." };
  }

  const paymentId = input.paymentId.trim();
  const orderId = input.orderId.trim();

  if (
    paymentId.length < 8 ||
    paymentId.length > 64 ||
    !VALID_PAYMENT_ID_RE.test(paymentId) ||
    paymentId.startsWith("pay_demo_")
  ) {
    return { ok: false, reason: "Only real verified Razorpay payment IDs can be persisted." };
  }

  if (
    orderId.length < 8 ||
    orderId.length > 64 ||
    !VALID_ORDER_ID_RE.test(orderId) ||
    orderId.startsWith("order_demo_")
  ) {
    return { ok: false, reason: "Only real verified Razorpay order IDs can be persisted." };
  }

  const tier = CHAI_PRICE_MAP[input.tierId];
  const supporterName = sanitizeNoteField(input.supporterName, 80) || "Secret Admirer";
  const note = sanitizeNoteField(input.note, 240);
  const accentColor = VALID_HEX_COLOR_RE.test(input.accentColor.trim())
    ? input.accentColor.trim().toUpperCase()
    : "#EC4899";

  return {
    ok: true,
    value: {
      docId: paymentId,
      expiresAtDate: computeExpiryDate(nowMs),
      data: {
        supporterName,
        tierId: tier.id,
        tierName: tier.name,
        quantity: input.quantity,
        totalInr: tier.priceInr * input.quantity,
        note,
        paymentId,
        orderId,
        accentColor,
        visibility: "public",
      },
    },
  };
}

export function filterAndSortSupporters(
  entries: SupporterEntry[],
  nowMs: number = Date.now(),
): SupporterEntry[] {
  const seen = new Set<string>();
  const active: SupporterEntry[] = [];

  for (const entry of entries) {
    if (isSupporterExpired(entry.expiresAtMs, nowMs)) continue;
    const dedupeKey = entry.paymentId || entry.id;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    active.push({
      ...entry,
      timeLabel: formatSupporterTimeLabel(entry.createdAtMs, nowMs),
    });
  }

  active.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return active;
}

export function computeTotalCupsServed(entries: Pick<SupporterEntry, "quantity">[]): number {
  let total = 0;
  for (const entry of entries) {
    if (typeof entry.quantity === "number" && Number.isFinite(entry.quantity) && entry.quantity > 0) {
      total += entry.quantity;
    }
  }
  return total;
}

export function shouldRunAutoPrune(
  lastRunMs: number | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (typeof lastRunMs !== "number" || !Number.isFinite(lastRunMs) || lastRunMs <= 0) {
    return true;
  }
  return nowMs - lastRunMs >= PRUNE_THROTTLE_MS;
}

export function isVerifiedOwnerEmail(
  email?: string | null,
  emailVerified?: boolean | null,
): boolean {
  if (!email || emailVerified !== true) return false;
  return email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}
