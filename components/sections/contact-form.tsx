"use client";

import { useState } from "react";
import { SITE } from "@/lib/site";

const field =
  "w-full border-b border-line bg-transparent py-3 text-sm outline-none transition-colors placeholder:text-muted/70 focus:border-ink";

/**
 * No backend: submitting opens the user's mail client with the message
 * pre-composed. Swap `handleSubmit` for a fetch to /api/contact when you add one.
 */
export function ContactForm() {
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [message, setMessage] = useState("");

  const ready = name.trim() && from.trim() && message.trim();

  const handleSubmit = () => {
    if (!ready) return;
    const subject = encodeURIComponent(`Project enquiry — ${name}`);
    const body = encodeURIComponent(`${message}\n\n—\n${name}\n${from}`);
    window.location.href = `mailto:${SITE.email}?subject=${subject}&body=${body}`;
  };

  return (
    <div className="space-y-7">
      <div>
        <label htmlFor="name" className="eyebrow">
          Your name
        </label>
        <input
          id="name"
          className={field}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Priya Menon"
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
          onChange={(e) => setFrom(e.target.value)}
          placeholder="you@company.com"
        />
      </div>

      <div>
        <label htmlFor="message" className="eyebrow">
          The project
        </label>
        <textarea
          id="message"
          rows={5}
          className={`${field} resize-none`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="What it is, who it's for, and the deadline you're working to."
        />
      </div>

      <button
        onClick={handleSubmit}
        disabled={!ready}
        className="bg-accent px-6 py-3.5 font-mono text-[11px] uppercase tracking-[0.16em] text-accent-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Send message
      </button>

      {!ready && (
        <p className="font-mono text-[11px] text-muted">
          Fill in all three fields to send.
        </p>
      )}
    </div>
  );
}
