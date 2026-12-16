import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAI_PRICE_MAP,
  formatRazorpayGatewayError,
  hslTokenToHex,
  normalizeEnvCredential,
  validateChaiOrderInput,
} from "./razorpay";
import {
  computeRazorpaySignature,
  verifyRazorpaySignature,
} from "./razorpay-server";

test("CHAI_PRICE_MAP enforces authoritative server-side INR pricing for all 4 tiers", () => {
  assert.equal(CHAI_PRICE_MAP["chai"].priceInr, 20);
  assert.equal(CHAI_PRICE_MAP["masala-chai"].priceInr, 29);
  assert.equal(CHAI_PRICE_MAP["ooty-chai"].priceInr, 49);
  assert.equal(CHAI_PRICE_MAP["glenburn-chai"].priceInr, 99);
});

test("validateChaiOrderInput computes exact INR & paise totals and sanitizes notes", () => {
  const res = validateChaiOrderInput({
    tierId: "masala-chai",
    quantity: 3,
    supporterName: "  Aarav\nfrom Pune  ",
    message: "Keep shipping\tawesome pipelines!",
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.tier.name, "Masala Chai");
    assert.equal(res.data.amountInr, 87);
    assert.equal(res.data.amountInPaise, 8700);
    assert.equal(res.data.supporterName, "Aarav from Pune");
    assert.equal(res.data.message, "Keep shipping awesome pipelines!");
  }
});

test("validateChaiOrderInput defaults empty supporter name to Secret Admirer and rejects invalid inputs", () => {
  const validDefault = validateChaiOrderInput({ tierId: "glenburn-chai", quantity: 1 });
  assert.equal(validDefault.ok, true);
  if (validDefault.ok) {
    assert.equal(validDefault.data.supporterName, "Secret Admirer");
    assert.equal(validDefault.data.amountInPaise, 9900);
  }

  assert.equal(validateChaiOrderInput({ tierId: "unknown-tea", quantity: 1 }).ok, false);
  assert.equal(validateChaiOrderInput({ tierId: "chai", quantity: 0 }).ok, false);
  assert.equal(validateChaiOrderInput({ tierId: "chai", quantity: 11 }).ok, false);
  assert.equal(validateChaiOrderInput({ tierId: "chai", quantity: 1.5 }).ok, false);
  assert.equal(validateChaiOrderInput({ tierId: "chai", quantity: "2" }).ok, false);
});

test("verifyRazorpaySignature validates HMAC-SHA256 in constant time and rejects tampering", () => {
  const secret = "test_razorpay_secret_key_12345";
  const orderId = "order_Q8x1234567890A";
  const paymentId = "pay_Q8x9876543210B";
  const validSig = computeRazorpaySignature(orderId, paymentId, secret);

  assert.equal(
    verifyRazorpaySignature({ orderId, paymentId, signature: validSig, secret }),
    true,
  );
  // Case-insensitive hex signature match
  assert.equal(
    verifyRazorpaySignature({ orderId, paymentId, signature: validSig.toUpperCase(), secret }),
    true,
  );
  // Tampered orderId
  assert.equal(
    verifyRazorpaySignature({ orderId: "order_tampered", paymentId, signature: validSig, secret }),
    false,
  );
  // Tampered paymentId
  assert.equal(
    verifyRazorpaySignature({ orderId, paymentId: "pay_tampered", signature: validSig, secret }),
    false,
  );
  // Wrong secret
  assert.equal(
    verifyRazorpaySignature({ orderId, paymentId, signature: validSig, secret: "wrong_secret" }),
    false,
  );
  // Short / malformed signature length (must return false without throwing)
  assert.equal(
    verifyRazorpaySignature({ orderId, paymentId, signature: "deadbeef", secret }),
    false,
  );
  // Missing fields
  assert.equal(
    verifyRazorpaySignature({ orderId: "", paymentId, signature: validSig, secret }),
    false,
  );
});

test("hslTokenToHex converts active theme CSS HSL tokens into valid #RRGGBB hex colors", () => {
  assert.equal(hslTokenToHex("0 100% 50%"), "#FF0000");
  assert.equal(hslTokenToHex("210 100% 50%"), "#007FFF");
  assert.equal(hslTokenToHex("", "#123456"), "#123456");
});

test("normalizeEnvCredential trims whitespace and wrapping quotes safely", () => {
  assert.equal(normalizeEnvCredential('  "rzp_test_abc123"  '), "rzp_test_abc123");
  assert.equal(normalizeEnvCredential("'rzp_live_xyz'"), "rzp_live_xyz");
  assert.equal(normalizeEnvCredential(undefined), "");
});

test("formatRazorpayGatewayError surfaces clear auth and validation guidance", () => {
  const authErr = formatRazorpayGatewayError(401, { description: "Authentication failed" });
  assert.equal(authErr.status, 502);
  assert.match(authErr.message, /authentication failed/i);

  const accessDenied = formatRazorpayGatewayError(400, { description: "Access Denied" });
  assert.equal(accessDenied.status, 400);
  assert.match(accessDenied.message, /Access Denied/i);
  assert.match(accessDenied.message, /rzp_test_/i);

  const badReq = formatRazorpayGatewayError(400, { description: "Invalid currency" });
  assert.equal(badReq.status, 400);
  assert.match(badReq.message, /Invalid currency/);
});
