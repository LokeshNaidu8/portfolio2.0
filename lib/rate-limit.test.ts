import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, extractClientIp } from "./rate-limit";

test("createRateLimiter enforces maxRequests per window and recovers after window expiry", () => {
  const limiter = createRateLimiter({ maxRequests: 3, windowMs: 10_000 });

  assert.equal(limiter.check("1.2.3.4", 1000).allowed, true);
  assert.equal(limiter.check("1.2.3.4", 2000).allowed, true);
  const third = limiter.check("1.2.3.4", 3000);
  assert.equal(third.allowed, true);
  assert.equal(third.remaining, 0);

  const blocked = limiter.check("1.2.3.4", 4000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 1);

  // Different IP remains allowed independently
  assert.equal(limiter.check("5.6.7.8", 4000).allowed, true);

  // Window resets after expiry
  assert.equal(limiter.check("1.2.3.4", 11_001).allowed, true);
});

test("extractClientIp extracts first forwarded IP cleanly", () => {
  assert.equal(
    extractClientIp({ "x-forwarded-for": "203.0.113.10, 10.0.0.1" }),
    "203.0.113.10",
  );
  assert.equal(extractClientIp({ "x-real-ip": "198.51.100.7" }), "198.51.100.7");
  assert.equal(extractClientIp({}), "127.0.0.1");
});
