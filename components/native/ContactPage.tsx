"use client";

// Contact: the message form is the page's centre — what to write sits beside
// it, what we cannot help with below. The form posts to the site's own Worker
// (/api/contact), which stores the message in D1 and answers here.

import { useState } from "react";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import { sanitizePageContent, type PageContent } from "@/lib/content";
import { richText } from "@/lib/rich-text";
import rawContent from "@/content/contact.json";

export default function ContactPage() {
  const t = uiStringsFor(siteConfig.language);
  const c = sanitizePageContent(rawContent as unknown as PageContent);
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setSending(true);
    setStatus("");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          name: String(data.get("name") ?? ""),
          message: String(data.get("message") ?? ""),
          path: "/contact/",
        }),
      });
      if (res.ok) {
        setStatus("Your message was stored. We read every message and reply to the email you gave.");
        form.reset();
      } else {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setStatus(body.error ?? "Something went wrong storing your message. Please try again.");
      }
    } catch {
      setStatus("Network error — your message was not sent. Please try again.");
    } finally {
      setSending(false);
    }
  }

  const include = c.sections.find((s) => s.id === "what-to-write");
  const cannot = c.sections.find((s) => s.id === "what-we-cannot-help-with");

  return (
    <>
      <SiteHeader config={siteConfig} strings={t} />
      <main id="main">
        <div className="container mm-page">
          <h1 className="mm-page-title">{c.h1}</h1>
          <p className="mm-page-lede">{c.heroText}</p>

          <div className="mm-contact-grid">
            <form className="mm-form" data-shipsite-contact onSubmit={onSubmit}>
              <div className="mm-field">
                <label htmlFor="contact-name">Your name</label>
                <input
                  id="contact-name"
                  type="text"
                  name="name"
                  autoComplete="name"
                  placeholder="Your name (optional)"
                />
              </div>
              <div className="mm-field">
                <label htmlFor="contact-email">Your email</label>
                <input
                  id="contact-email"
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </div>
              <div className="mm-field">
                <label htmlFor="contact-message">Your message</label>
                <textarea
                  id="contact-message"
                  name="message"
                  required
                  rows={8}
                  placeholder="What you were doing, what you expected, and what happened."
                />
              </div>
              <button type="submit" className="mm-primary mm-form-submit" aria-busy={sending} disabled={sending}>
                {sending ? "Sending…" : "Send message"}
              </button>
              <p className="mm-form-status" data-shipsite-status role="status" aria-live="polite">
                {status}
              </p>
            </form>

            <div className="mm-contact-side">
              <section aria-labelledby="what-to-write" id="what-to-write">
                <h2 id="what-to-write">{include?.title}</h2>
                <p className="mm-page-body">{include?.body}</p>
                <ul className="mm-points">
                  {(include?.items ?? []).map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}.</strong> {richText(item.body)}
                    </li>
                  ))}
                </ul>
              </section>
              <section aria-labelledby="what-we-cannot-help-with" id="what-we-cannot-help-with">
                <h2 id="what-we-cannot-help-with">{cannot?.title}</h2>
                <p className="mm-page-body">{cannot?.body}</p>
              </section>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter config={siteConfig} strings={t} />
    </>
  );
}
