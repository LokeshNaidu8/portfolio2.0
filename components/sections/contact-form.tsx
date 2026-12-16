"use client";

import { useState } from "react";
import { triggerHaptic } from "@/lib/haptics";
import { SITE } from "@/lib/site";

const field =
  "w-full border-b border-line bg-transparent py-3 text-sm outline-none transition-colors placeholder:text-muted/70 focus:border-ink";

/**
 * No backend: submitting opens the user's mail client with the message
 * pre-composed and shows an inline confirmation with direct contact fallback.
 */
export function ContactForm() {
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const ready = Boolean(name.trim() && from.trim() && message.trim());

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ready) {
      triggerHaptic("error");
      return;
    }
    triggerHaptic("success");
    const subject = encodeURIComponent(`Enquiry for ${SITE.name} — ${name.trim()}`);
    const body = encodeURIComponent(`${message.trim()}\n\n—\n${name.trim()}`);
    setSubmitted(true);
    window.location.href = `mailto:${SITE.email}?subject=${subject}&body=${body}`;
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-7">
      <div>
        <label htmlFor="name" className="eyebrow">
          Your name
        </label>
        <input
          id="name"
          className={field}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (submitted) setSubmitted(false);
          }}
          placeholder="Your full name"
        />
      </div>

      <div>
        <label htmlFor="email" className="eyebrow">
          Reply-to
        </label>
        <input
          id="email"
          type="email"
          className={field}
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            if (submitted) setSubmitted(false);
          }}
          placeholder="you@company.com"
        />
      </div>

      <div>
        <label htmlFor="message" className="eyebrow">
          Project or message details
        </label>
        <textarea
          id="message"
          rows={5}
          className={`${field} resize-none`}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            if (submitted) setSubmitted(false);
          }}
          placeholder="Share the project, collaboration, or backend architecture challenge you'd like to discuss."
        />
      </div>

      <button
        type="submit"
        disabled={!ready}
        className="tactile-press bg-accent px-6 py-3.5 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Send message
      </button>

      {!ready && (
        <p className="font-mono text-[11px] text-muted">
          Fill in all three fields to send.
        </p>
      )}

      {submitted && (
        <p role="status" className="font-mono text-[11px] text-accent-text">
          Opening your mail client — you can also email {SITE.email} or call {SITE.phone} directly.
        </p>
      )}
    </form>
  );
}
