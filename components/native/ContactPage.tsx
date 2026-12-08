"use client";

import { useState, type FormEvent } from "react";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Inline } from "./Inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

export default function ContactPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const [status, setStatus] = useState<"idle" | "sending" | "stored" | "error">("idle");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setStatus("stored");
      form.reset();
    } catch {
      setStatus("error");
    }
  }

  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="mm-shell mm-hero">
          <h1>{content.h1}</h1>
          {content.heroText ? <p className="mm-hero-lede"><Inline text={content.heroText} /></p> : null}
        </div>
        {content.sections.map((section) => (
          <section key={section.id} id={section.id} className="mm-section" aria-labelledby={`s-${section.id}`}>
            <div className="mm-shell">
              <h2 id={`s-${section.id}`}>{section.title}</h2>
              {section.body ? <p className="mm-section-lede"><Inline text={section.body} /></p> : null}
              {section.items?.length ? (
                <div className="mm-cards">
                  {section.items.map((item) => (
                    <div key={item.title} className="mm-card">
                      <h3>{item.title}</h3>
                      <p><Inline text={item.body} /></p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </section>
        ))}

        <section className="mm-section" aria-labelledby="contact-form-heading">
          <div className="mm-shell">
            <h2 id="contact-form-heading">{t.contactFormHeading}</h2>
            <form data-shipsite-contact onSubmit={submit} style={{ maxWidth: "74ch", display: "grid", gap: 14 }}>
              <label style={{ display: "grid", gap: 6 }}>
                {t.contactEmailLabel}
                <input
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  style={{
                    font: "inherit",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1px solid var(--mm-line)",
                    background: "var(--mm-surface)",
                  }}
                />
              </label>
              <label style={{ display: "grid", gap: 6 }}>
                {t.contactMessageLabel}
                <textarea
                  name="message"
                  required
                  rows={7}
                  style={{
                    font: "inherit",
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: "1px solid var(--mm-line)",
                    background: "var(--mm-surface)",
                    resize: "vertical",
                  }}
                />
              </label>
              <button
                type="submit"
                className="mm-btn mm-btn-primary"
                aria-busy={status === "sending"}
                disabled={status === "sending"}
              >
                {status === "sending" ? t.contactSending : t.contactSend}
              </button>
              <p
                data-shipsite-status
                role="status"
                aria-live="polite"
                style={{ margin: 0, color: "var(--mm-soft)" }}
              >
                {status === "stored"
                  ? t.contactStored
                  : status === "error"
                    ? t.contactFailed
                    : ""}
              </p>
            </form>
          </div>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
