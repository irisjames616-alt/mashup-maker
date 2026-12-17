"use client";

// Contact: the message form is where the eye lands — beside it, what to
// write; below, the rest of the page's sections in the content's own order
// (wrong result, billing, privacy, feature requests, what we cannot help
// with). The form posts to the site's own Worker (/api/_site/contact), which
// stores the message in D1 and rate-limits repeats.

import { useState } from "react";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import { sanitizePageContent, type PageContent } from "@/lib/content";
import { richText } from "@/lib/rich-text";
import Link from "next/link";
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
      const res = await fetch("/api/_site/contact", {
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

  const reach = c.sections.find((s) => s.id === "reach-the-owner");
  const rest = c.sections.filter((s) => s.id !== "reach-the-owner");
  const refundCta = c.ctas.find((cta) => !cta.primary) ?? c.ctas[0];

  return (
    <>
      <SiteHeader config={siteConfig} strings={t} />
      <main id="main">
        <div className="container mm-page">
          <h1 className="mm-page-title">{c.h1}</h1>
          {/* The short "reach" section leads; the form follows full-measure
              below — no half-empty side column at desktop widths. */}
          {reach && (
            <div className="mm-contact-side">
              <section aria-labelledby={`contact-${reach.id}`} id={reach.id}>
                <h2 id={`contact-${reach.id}`}>{reach.title}</h2>
                <p className="mm-page-body">{richText(reach.body)}</p>
                {reach.items && reach.items.length > 0 && (
                  <ul className="mm-points">
                    {reach.items.map((item) => (
                      <li key={item.title}>
                        <strong>{item.title}.</strong> {richText(item.body)}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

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

          {rest.map((section) => (
            <section key={section.id} id={section.id} className="mm-doc-section" aria-labelledby={`contact-${section.id}`}>
              <h2 id={`contact-${section.id}`}>{section.title}</h2>
              {section.body && <p className="mm-page-body">{richText(section.body)}</p>}
              {section.items && section.items.length > 0 && (
                <dl className="mm-doc-items">
                  {section.items.map((item) => (
                    <div key={item.title} className="mm-doc-item">
                      <dt>{item.title}</dt>
                      <dd>{richText(item.body)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          ))}

          {refundCta && (
            <p className="mm-guide-cta-row">
              <Link className="mm-secondary" href={refundCta.href}>
                {refundCta.label}
              </Link>
            </p>
          )}
        </div>
      </main>
      <SiteFooter config={siteConfig} strings={t} />
    </>
  );
}
