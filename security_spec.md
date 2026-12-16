# Firestore Security Specification (`chai_supporters` & `admins`)

## 1. Data Invariants
1. **Default-Deny Catch-All**: All unmatched paths (`/{document=**}`) deny `read` and `write`.
2. **Idempotent, Immutable Payment Receipts**: Each `chai_supporters/{supporterId}` document ID must match its validated `paymentId` (`^pay_[a-zA-Z0-9_-]+$`, excluding `pay_demo_.*`), and `allow update` is strictly `false`.
3. **Authoritative Price & Tier Integrity**: `tierId`, `tierName`, `quantity` (`1..10`), and `totalInr` must match the server-canonical INR pricing (`20`, `29`, `49`, `99` * `quantity`).
4. **Temporal & Retention Integrity**: `createdAt` must equal `request.time`; `expiresAt` must be bounded strictly between `+89d` and `+93d` from `request.time` (3-month window).
5. **Protected Active Records / Safe Expiry Pruning**: Records cannot be deleted before `expiresAt` unless executed by a verified admin (`email == 'lokeshwaran8799@gmail.com' && email_verified == true` or `/admins/$(uid)`). Records past `expiresAt` (> 3 months old) can be pruned safely to keep storage and read costs minimal.
6. **Zero PII Exposure**: Supporter wall documents contain only public display name, tier metadata, note, and payment reference — never emails, phones, or private credentials.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Fail)
1. **Ghost Field Injection**: Creating a supporter with extra field `isAdmin: true` -> rejected by `keys().hasOnly(...)`.
2. **Demo/Preview Payment Spoofing**: Creating a doc with `paymentId: "pay_demo_123456"` or `orderId: "order_demo_123456"` -> rejected by `!matches('^pay_demo_.*')` / `!matches('^order_demo_.*')`.
3. **Price Tampering**: Creating `glenburn-chai` (`quantity: 1`) with `totalInr: 1` -> rejected by tier-price invariant.
4. **Out-of-Bounds Quantity**: Creating `quantity: 0` or `quantity: 99` -> rejected by `quantity >= 1 && quantity <= 10`.
5. **Resource Exhaustion / Giant String**: Creating `note` with 2,000 characters or `supporterId` > 128 chars -> rejected by `.size()` bounds and `isValidId`.
6. **Document ID Mismatch**: Creating doc ID `fake_doc_id` with `paymentId: "pay_real_123456"` -> rejected by `supporterId == incoming().paymentId`.
7. **Forged Creation Timestamp**: Creating doc with backdated `createdAt` -> rejected by `createdAt == request.time`.
8. **Unbounded Retention Bypass**: Setting `expiresAt` 10 years in the future -> rejected by `expiresAt <= request.time + duration.value(93, 'd')`.
9. **Unauthorized Mutation**: Calling `updateDoc` on an existing supporter card -> rejected by `allow update: if false`.
10. **Premature Deletion**: Anonymous user attempting `deleteDoc` on a supporter card less than 90 days old (`expiresAt > request.time`) -> rejected.
11. **Unverified Admin Email Spoof**: Signed-in user with `email == 'lokeshwaran8799@gmail.com'` and `email_verified: false` attempting admin delete -> rejected.
12. **Unbounded List Scrape**: Calling `getDocs` on `chai_supporters` without a `limit(<= 50)` or `expiresAt` filter -> rejected by `allow list`.
