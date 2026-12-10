"use client";

// Pricing: conventional, scannable — cards side by side, a monthly/annual
// toggle (both sets stay in the HTML), the comparison table, the note and the
// FAQ. Every price and every limit comes from content/pricing.json and the
// pricing contract; each paid card's CTA goes straight to that tier's
// checkout.

import { useEffect, useState } from "react";
import Link from "next/link";
import { track } from "@/lib/track";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import { sanitizePageContent, type PageContent } from "@/lib/content";
import { richText } from "@/lib/rich-text";
import rawContent from "@/content/pricing.json";

type Tier = {
  title: string;
  price: string;
  note?: string;
  strike?: string;
  body: string;
  cta: { label: string; href: string; checkout?: string } | null;
  recommended?: boolean;
};

const MONTHLY_TIERS: Tier[] = [
  {
    title: "Free",
    price: "$0",
    body: "For a first try. Load two songs, hear the crossfade, and keep what the browser tool gives you at no cost. Its limits are shown right in the tool.",
    cta: { label: "Use the free tool", href: "/" },
  },
  {
    title: "Creator",
    price: "$1",
    note: "for your first month, then $6/month",
    strike: "$6.00",
    body: "New customers only; cancel anytime. 60 mashups per month, songs up to 10 minutes each, MP3 320 kbps export, 20 saved projects.",
    cta: { label: "Start Creator for $1", href: "/api/pay/checkout?plan=creator", checkout: "creator" },
    recommended: true,
  },
  {
    title: "Pro",
    price: "$14/month",
    body: "For longer sources and cleaner results: 200 mashups per month, songs up to 20 minutes, WAV lossless plus MP3 320 kbps export, 100 saved projects.",
    cta: { label: "Start Pro", href: "/api/pay/checkout?plan=pro", checkout: "pro" },
  },
  {
    title: "Creator Lifetime",
    price: "$49 once",
    body: "Pay once, keep the full Creator plan's limits for good — the same allowances as the monthly plan above. No renewals.",
    cta: { label: "Buy Lifetime", href: "/api/pay/checkout?plan=lifetime", checkout: "lifetime" },
  },
];

const YEARLY_TIERS: Tier[] = [
  {
    title: "Creator yearly",
    price: "$5/month",
    note: "billed once: $60 a year instead of $72 — save 17%",
    body: "The same Creator plan billed once: $60 a year instead of $72. Save 17% — identical allowances, no monthly billing.",
    cta: { label: "Start Creator yearly", href: "/api/pay/checkout?plan=creator-annual", checkout: "creator-annual" },
    recommended: true,
  },
  {
    title: "Pro yearly",
    price: "$11.67/month",
    note: "billed once: $140 a year instead of $168 — save 17%",
    body: "Pro billed once a year: $140 instead of $168. Save 17%. Same 200 mashups, 20-minute songs, WAV and MP3 export, 100 saved projects.",
    cta: { label: "Start Pro yearly", href: "/api/pay/checkout?plan=pro-annual", checkout: "pro-annual" },
  },
];

export default function PricingPage() {
  const t = uiStringsFor(siteConfig.language);
  const c = sanitizePageContent(rawContent as unknown as PageContent);
  const [period, setPeriod] = useState<"month" | "year">("month");

  // checkout_completed (owner-accounts.md): every upgrade CTA in the tool
  // leads here, so the completion check lives on the page the checkout
  // returns to. When payments go live, the provider's return URL
  // (?checkout=complete&tier=…&session_id=…) lands on /pricing/ and this
  // fires once. It cannot fire today: payments are not connected — paid
  // plans show as coming soon, there is no checkout control and no link
  // into /api/pay — so nothing ever sets that marker yet.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "complete") {
      track("checkout_completed", {
        tier: params.get("tier") ?? undefined,
        session: params.get("session_id") ?? undefined,
      });
    }
  }, []);

  const tiers = period === "month" ? MONTHLY_TIERS : YEARLY_TIERS;
  const plans = c.sections.find((s) => s.id === "plans");
  const note = c.sections.find((s) => s.id === "compare-note");

  return (
    <>
      <SiteHeader config={siteConfig} strings={t} />
      <main id="main">
        <div className="container mm-page">
          <h1 className="mm-page-title">{c.h1}</h1>
          <p className="mm-page-lede">{c.heroText}</p>

          <section aria-labelledby="plans" id="plans" className="mm-pricing-plans">
            <h2 id="plans" className="mm-section-title">{plans?.title ?? "Plans"}</h2>
            <p className="mm-page-body">{plans?.body}</p>
            <div className="mm-toggle" role="group" aria-label="Billing period">
              <button
                type="button"
                aria-pressed={period === "month"}
                className="mm-toggle-btn"
                onClick={() => setPeriod("month")}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={period === "year"}
                className="mm-toggle-btn"
                onClick={() => setPeriod("year")}
              >
                Yearly
              </button>
            </div>
            <div className="mm-tiers">
              {tiers.map((tier) => (
                <article key={tier.title} className={`mm-tier${tier.recommended ? " is-recommended" : ""}`}>
                  {tier.recommended && <p className="mm-tier-flag">Recommended</p>}
                  <h3 className="mm-tier-name">{tier.title}</h3>
                  <p className="mm-tier-price">
                    {tier.strike && <s className="mm-tier-strike">{tier.strike}</s>}
                    <span className="mm-tier-amount">{tier.price}</span>
                    {tier.note && <span className="mm-tier-note"> {tier.note}</span>}
                  </p>
                  <p className="mm-tier-body">{richText(tier.body)}</p>
                  {tier.cta &&
                    (tier.cta.checkout ? (
                      // The site launches free first: payments are not connected,
                      // so paid plans show a quiet "Coming soon" tag instead of a
                      // checkout control. The full sentence is said once, in the
                      // plans intro above — not repeated on every card.
                      <p className="mm-tier-soon">Coming soon</p>
                    ) : (
                      <Link className="mm-secondary mm-tier-cta" href={tier.cta.href}>
                        {tier.cta.label}
                      </Link>
                    ))}
                </article>
              ))}
            </div>
            {plans?.table && (
              <div className="mm-table-wrap" role="region" aria-label="Plan comparison table" tabIndex={0}>
                <table className="mm-table">
                  <thead>
                    <tr>
                      {plans.table.columns.map((col) => (
                        <th key={col} scope="col">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {plans.table.rows.map((row) => (
                      <tr key={row.cells[0]}>
                        {row.cells.map((cell, i) => (
                          <td key={i}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {plans?.table?.lastCheckedAt && (
              <p className="mm-smallprint">
                <time dateTime={plans.table.lastCheckedAt}>{plans.table.lastCheckedAt}</time>
              </p>
            )}
          </section>

          <section aria-labelledby="compare-note" id="compare-note" className="mm-pricing-note">
            <h2 id="compare-note" className="mm-section-title">{note?.title}</h2>
            <p className="mm-page-body">{richText(note?.body ?? "")}</p>
          </section>

          <section aria-labelledby="faq-title" className="mm-faq">
            <h2 id="faq-title" className="mm-section-title">Questions</h2>
            {(c.faq ?? []).map((item) => (
              <details key={item.question} className="mm-faq-item">
                <summary>{item.question}</summary>
                <p>{richText(item.answer)}</p>
              </details>
            ))}
          </section>
        </div>
      </main>
      <SiteFooter config={siteConfig} strings={t} />
    </>
  );
}
