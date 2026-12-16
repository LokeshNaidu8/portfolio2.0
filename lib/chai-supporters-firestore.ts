"use client";

import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from "@/lib/firebase";
import {
  buildChaiSupporterWriteData,
  CHAI_SUPPORTERS_COLLECTION,
  computeMinValidExpiryDate,
  filterAndSortSupporters,
  formatSupporterTimeLabel,
  PRUNE_STORAGE_KEY,
  RETENTION_MS,
  shouldRunAutoPrune,
  type ChaiSupporterReceiptInput,
  type SupporterEntry,
} from "@/lib/chai-supporters";
import type { ChaiTierId } from "@/lib/razorpay";

function toMillis(value: unknown, fallbackMs: number): number {
  if (value && typeof value === "object" && "toMillis" in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === "function") return fn.call(value);
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return fallbackMs;
}

function mapDocToSupporter(
  docId: string,
  raw: Record<string, unknown>,
  nowMs: number,
): SupporterEntry | null {
  const supporterName = typeof raw.supporterName === "string" ? raw.supporterName : "";
  const tierId = typeof raw.tierId === "string" ? (raw.tierId as ChaiTierId) : "chai";
  const tierName = typeof raw.tierName === "string" ? raw.tierName : "Chai";
  const quantity = typeof raw.quantity === "number" ? raw.quantity : 1;
  const totalInr = typeof raw.totalInr === "number" ? raw.totalInr : 20;
  const note = typeof raw.note === "string" ? raw.note : "";
  const paymentId = typeof raw.paymentId === "string" ? raw.paymentId : docId;
  const orderId = typeof raw.orderId === "string" ? raw.orderId : "";
  const accentColor = typeof raw.accentColor === "string" ? raw.accentColor : "#EC4899";

  if (!supporterName || !paymentId) return null;

  const createdAtMs = toMillis(raw.createdAt, nowMs);
  const expiresAtMs = toMillis(raw.expiresAt, createdAtMs + RETENTION_MS);

  return {
    id: docId,
    supporterName,
    tierId,
    tierName,
    quantity,
    totalInr,
    note,
    paymentId,
    orderId,
    accentColor,
    createdAtMs,
    expiresAtMs,
    timeLabel: formatSupporterTimeLabel(createdAtMs, nowMs),
  };
}

export async function fetchActiveChaiSupporters(
  maxDocs = 30,
): Promise<SupporterEntry[]> {
  const nowMs = Date.now();
  // +60s buffer guarantees query stays strictly inside `expiresAt > request.time`
  const safeCutoff = Timestamp.fromMillis(nowMs + 60_000);
  const q = query(
    collection(db, CHAI_SUPPORTERS_COLLECTION),
    where("expiresAt", ">", safeCutoff),
    orderBy("expiresAt", "desc"),
    limit(Math.min(50, Math.max(1, maxDocs))),
  );

  try {
    const snapshot = await getDocs(q);
    const mapped: SupporterEntry[] = [];
    snapshot.forEach((docSnap) => {
      const entry = mapDocToSupporter(
        docSnap.id,
        docSnap.data() as Record<string, unknown>,
        nowMs,
      );
      if (entry) mapped.push(entry);
    });
    return filterAndSortSupporters(mapped, nowMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CHAI_SUPPORTERS_COLLECTION);
  }
}

export async function saveVerifiedChaiSupporter(
  input: ChaiSupporterReceiptInput,
): Promise<{ saved: true; entry: SupporterEntry } | { saved: false; reason: string }> {
  const nowMs = Date.now();
  const built = buildChaiSupporterWriteData(input, nowMs);
  if (!built.ok) {
    return { saved: false, reason: built.reason };
  }

  const docPath = `${CHAI_SUPPORTERS_COLLECTION}/${built.value.docId}`;
  try {
    await setDoc(doc(db, CHAI_SUPPORTERS_COLLECTION, built.value.docId), {
      ...built.value.data,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromDate(built.value.expiresAtDate),
    });

    return {
      saved: true,
      entry: {
        id: built.value.docId,
        supporterName: built.value.data.supporterName,
        tierId: built.value.data.tierId,
        tierName: built.value.data.tierName,
        quantity: built.value.data.quantity,
        totalInr: built.value.data.totalInr,
        note: built.value.data.note,
        paymentId: built.value.data.paymentId,
        orderId: built.value.data.orderId,
        accentColor: built.value.data.accentColor,
        createdAtMs: nowMs,
        expiresAtMs: built.value.expiresAtDate.getTime(),
        timeLabel: "Just now",
        isNew: true,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

function readLastPruneTimestamp(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PRUNE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeLastPruneTimestamp(ms: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PRUNE_STORAGE_KEY, String(ms));
  } catch {
    /* ignore storage quota failures */
  }
}

/**
 * Deletes supporter records older than 3 months (90 days) to keep Firestore storage
 * and read costs minimal. Throttled to once every 24h unless `force: true`.
 */
export async function pruneExpiredChaiSupporters(options?: {
  force?: boolean;
  maxBatch?: number;
}): Promise<{ ran: boolean; deletedCount: number }> {
  const nowMs = Date.now();
  const force = Boolean(options?.force);

  if (!force) {
    const lastRun = readLastPruneTimestamp();
    if (!shouldRunAutoPrune(lastRun, nowMs)) {
      return { ran: false, deletedCount: 0 };
    }
  }

  const batchLimit = Math.min(50, Math.max(1, options?.maxBatch ?? 20));
  // -60s safety margin guarantees every matched doc satisfies `existing().expiresAt <= request.time`
  const expiredBefore = Timestamp.fromMillis(nowMs - 60_000);
  const minValidExpiry = Timestamp.fromDate(computeMinValidExpiryDate());

  const expiredQuery = query(
    collection(db, CHAI_SUPPORTERS_COLLECTION),
    where("expiresAt", ">", minValidExpiry),
    where("expiresAt", "<=", expiredBefore),
    orderBy("expiresAt", "asc"),
    limit(batchLimit),
  );

  let expiredDocs;
  try {
    expiredDocs = await getDocs(expiredQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CHAI_SUPPORTERS_COLLECTION);
  }

  if (expiredDocs.empty) {
    writeLastPruneTimestamp(nowMs);
    return { ran: true, deletedCount: 0 };
  }

  try {
    const batch = writeBatch(db);
    expiredDocs.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    await batch.commit();
    writeLastPruneTimestamp(nowMs);
    return { ran: true, deletedCount: expiredDocs.size };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, CHAI_SUPPORTERS_COLLECTION);
  }
}

export async function deleteChaiSupporterByAdmin(supporterId: string): Promise<void> {
  const path = `${CHAI_SUPPORTERS_COLLECTION}/${supporterId}`;
  try {
    await deleteDoc(doc(db, CHAI_SUPPORTERS_COLLECTION, supporterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeOwnerAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function signInOwnerWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutOwner(): Promise<void> {
  await signOut(auth);
}
