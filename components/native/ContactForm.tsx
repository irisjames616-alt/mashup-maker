"use client";

import { useState } from "react";

// The site's contact form: posts to the Worker's /api/_site/contact, which
// stores the message in D1, and reports the result in the status line.
export default function ContactForm({ strings }: { strings: Record<string, string> }) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setStatus(null);
    try {
      const data = new FormData(form);
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { stored?: boolean; error?: string };
      if (response.ok && body.stored) {
        setStatus(strings.sentOk);
        form.reset();
      } else {
        setStatus(body.error ?? strings.sentError);
      }
    } catch {
      setStatus(strings.sentError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form data-shipsite-contact onSubmit={onSubmit}>
      <label htmlFor="contact-email">Your email</label>
      <input id="contact-email" type="email" name="email" required placeholder="you@example.com" />
      <label htmlFor="contact-message">Message</label>
      <textarea id="contact-message" name="message" rows={6} required placeholder="What happened, and which email did you pay with?" />
      <button type="submit" disabled={busy} aria-busy={busy}>
        {busy ? strings.sending : strings.send}
      </button>
      <p data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
