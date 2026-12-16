import test from "node:test";
import assert from "node:assert/strict";
import {
  buildChaiSupporterWriteData,
  computeExpiryDate,
  computeTotalCupsServed,
  filterAndSortSupporters,
  formatSupporterTimeLabel,
  isSupporterExpired,
  isVerifiedOwnerEmail,
  RETENTION_DAYS,
  RETENTION_MS,
  shouldRunAutoPrune,
  type SupporterEntry,
} from "./chai-supporters";

test("computeExpiryDate sets retention window to exactly 90 days (3 months)", () => {
  const base = Date.UTC(2026, 0, 1, 12, 0, 0);
  const expiry = computeExpiryDate(base);
  assert.equal(RETENTION_DAYS, 90);
  assert.equal(expiry.getTime() - base, RETENTION_MS);
  assert.equal(isSupporterExpired(expiry.getTime(), base + RETENTION_MS - 1), false);
  assert.equal(isSupporterExpired(expiry.getTime(), base + RETENTION_MS), true);
  assert.equal(isSupporterExpired(expiry.getTime(), base + RETENTION_MS + 1000), true);
});

test("buildChaiSupporterWriteData rejects preview/demo transactions and enforces authoritative pricing", () => {
  const demoAttempt = buildChaiSupporterWriteData({
    tierId: "masala-chai",
    quantity: 2,
    supporterName: "Tester",
    note: "Hello",
    paymentId: "pay_demo_abc123",
    orderId: "order_demo_abc123",
    accentColor: "#EC4899",
    mockMode: true,
  });
  assert.equal(demoAttempt.ok, false);

  const spoofedDemoId = buildChaiSupporterWriteData({
    tierId: "masala-chai",
    quantity: 2,
    supporterName: "Tester",
    note: "Hello",
    paymentId: "pay_demo_abc123",
    orderId: "order_real123456",
    accentColor: "#EC4899",
    mockMode: false,
  });
  assert.equal(spoofedDemoId.ok, false);

  const validReal = buildChaiSupporterWriteData({
    tierId: "ooty-chai",
    quantity: 3,
    supporterName: "  Ananya\nBandra ",
    note: "Loved\t\tthe Tapri 3D scene!",
    paymentId: "pay_Q8x1234567890A",
    orderId: "order_Q8x9876543210B",
    accentColor: "#10b981",
    mockMode: false,
  });

  assert.equal(validReal.ok, true);
  if (validReal.ok) {
    assert.equal(validReal.value.docId, "pay_Q8x1234567890A");
    assert.equal(validReal.value.data.supporterName, "Ananya Bandra");
    assert.equal(validReal.value.data.tierName, "Special Ooty Chai");
    assert.equal(validReal.value.data.totalInr, 147);
    assert.equal(validReal.value.data.accentColor, "#10B981");
    assert.equal(validReal.value.data.visibility, "public");
  }
});

test("filterAndSortSupporters excludes expired (>3 months) entries, deduplicates, and sorts newest-first", () => {
  const now = Date.UTC(2026, 6, 1, 12, 0, 0);
  const sample: SupporterEntry[] = [
    {
      id: "pay_old_expired",
      supporterName: "Expired User",
      tierId: "chai",
      tierName: "Chai",
      quantity: 2,
      totalInr: 40,
      note: "Too old",
      paymentId: "pay_old_expired",
      orderId: "order_1",
      accentColor: "#F97316",
      createdAtMs: now - RETENTION_MS - 10_000,
      expiresAtMs: now - 10_000,
      timeLabel: "",
    },
    {
      id: "pay_older_valid",
      supporterName: "Earlier Supporter",
      tierId: "chai",
      tierName: "Chai",
      quantity: 1,
      totalInr: 20,
      note: "Still within 3 months",
      paymentId: "pay_older_valid",
      orderId: "order_2",
      accentColor: "#F97316",
      createdAtMs: now - 3 * 24 * 60 * 60 * 1000,
      expiresAtMs: now + 87 * 24 * 60 * 60 * 1000,
      timeLabel: "",
    },
    {
      id: "pay_newest_valid",
      supporterName: "Latest Supporter",
      tierId: "glenburn-chai",
      tierName: "Glenburn Chai from Darjeeling",
      quantity: 2,
      totalInr: 198,
      note: "Fresh pour!",
      paymentId: "pay_newest_valid",
      orderId: "order_3",
      accentColor: "#6366F1",
      createdAtMs: now - 20_000,
      expiresAtMs: now + RETENTION_MS - 20_000,
      timeLabel: "",
    },
  ];

  const active = filterAndSortSupporters(sample, now);
  assert.equal(active.length, 2);
  assert.equal(active[0]?.paymentId, "pay_newest_valid");
  assert.equal(active[0]?.timeLabel, "Just now");
  assert.equal(active[1]?.paymentId, "pay_older_valid");
  assert.equal(active[1]?.timeLabel, "3 days ago");
  assert.equal(computeTotalCupsServed(active), 3);
  assert.equal(computeTotalCupsServed([]), 0);
});

test("formatSupporterTimeLabel formats relative times cleanly", () => {
  const now = new Date(2026, 11, 16, 15, 0, 0).getTime();
  assert.equal(formatSupporterTimeLabel(now - 20_000, now), "Just now");
  assert.equal(formatSupporterTimeLabel(now - 10 * 60_000, now), "10m ago");
  assert.equal(formatSupporterTimeLabel(now - 3 * 60 * 60_000, now), "Earlier today");
  assert.equal(formatSupporterTimeLabel(now - 30 * 60 * 60_000, now), "Yesterday");
});

test("shouldRunAutoPrune throttles cleanup to once every 24h and isVerifiedOwnerEmail checks verification", () => {
  const now = Date.UTC(2026, 6, 10, 12, 0, 0);
  assert.equal(shouldRunAutoPrune(null, now), true);
  assert.equal(shouldRunAutoPrune(now - 60_000, now), false);
  assert.equal(shouldRunAutoPrune(now - 24 * 60 * 60 * 1000, now), true);

  assert.equal(isVerifiedOwnerEmail("lokeshwaran8799@gmail.com", true), true);
  assert.equal(isVerifiedOwnerEmail("lokeshwaran8799@gmail.com", false), false);
  assert.equal(isVerifiedOwnerEmail("other@gmail.com", true), false);
});
