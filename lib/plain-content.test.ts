import test from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, renderPlainPortfolioHtml, sanitizeHref } from "./plain-content";

test("renderPlainPortfolioHtml outputs strictly bare semantic HTML with zero CSS, style, class, or script tags", () => {
  for (const path of ["/", "/work", "/about", "/connect", "/chai"]) {
    const html = renderPlainPortfolioHtml(path);

    assert.ok(html.includes("<!DOCTYPE html>"), `Missing doctype for ${path}`);
    assert.ok(html.includes("<h1>Lokesh Naidu</h1>"), `Missing H1 for ${path}`);
    assert.ok(html.includes("<main>"), `Missing main for ${path}`);

    assert.equal(/<style\b/i.test(html), false, `Found <style> in ${path}`);
    assert.equal(/<script\b/i.test(html), false, `Found <script> in ${path}`);
    assert.equal(/<link\b[^>]*stylesheet/i.test(html), false, `Found stylesheet link in ${path}`);
    assert.equal(/\sclass\s*=/i.test(html), false, `Found class attribute in ${path}`);
    assert.equal(/\sstyle\s*=/i.test(html), false, `Found style attribute in ${path}`);
  }
});

test("renderPlainPortfolioHtml includes verified portfolio details from lib/site.ts", () => {
  const home = renderPlainPortfolioHtml("/");
  assert.ok(home.includes("SearchIQ"));
  assert.ok(home.includes("Currently at SearchIQ · Software Developer"));
  assert.equal(/open to backend/i.test(home), false);
  assert.ok(home.includes("NotionCraft"));
  assert.ok(home.includes("Masala Chai"));
  assert.ok(home.includes("lokeshwaran8799@gmail.com"));

  const chai = renderPlainPortfolioHtml("/chai");
  assert.ok(chai.includes("Glenburn Chai from Darjeeling"));
  assert.ok(chai.includes("₹99"));
});

test("escapeHtml and sanitizeHref neutralize XSS payloads", () => {
  assert.equal(
    escapeHtml(`<script>alert("xss")</script>`),
    "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
  );
  assert.equal(sanitizeHref("javascript:alert(1)"), null);
  assert.equal(sanitizeHref("data:text/html,<script>"), null);
  assert.equal(sanitizeHref("//evil.com"), null);
  assert.equal(sanitizeHref("/work"), "/work");
  assert.equal(sanitizeHref("https://github.com/LokeshNaidu8"), "https://github.com/LokeshNaidu8");
});
