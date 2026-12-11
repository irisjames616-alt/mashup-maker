"use client";

// Pricing: conventional, scannable — cards side by side, a monthly/annual
// toggle (both sets stay in the HTML), the comparison table and the FAQ.
// Every card's approved copy comes from content/pricing.json sections in
// order; each paid card's CTA goes straight to that tier's checkout in the
// pricing contract (pro, pro-annual, studio, studio-annual, pack-20).

import { useEffect, useState } from "react";
import Link from "next/link";
import { track } from "@/lib/track";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import { sanitizePageContent, type PageContent } from "@/lib/content";
import { richText } from "@/lib/rich-text";
import rawContent from "@/content/pricing.json";

type PlanItem = { title: string; body: string };

// Checkout plan ids from the pricing contract.
const CHECKOUT_BY_TITLE: Record<string, { plan: string; label: string }> = {
  Pro: { plan: "pro", label: "Get Pro monthly" },
  "Pro yearly": { plan: "pro-annual", label: "Get Pro yearly" },
  Studio: { plan: "studio", label: "Get Studio monthly" },
  "Studio yearly": { plan: "studio-annual", label: "Get Studio yearly" },
  "20 Renders": { plan: "pack-20", label: "Buy 20 renders once" },
};

const MONTHLY_TITLES = ["Free", "Pro", "Studio", "20 Renders"];
const YEARLY_TITLES = ["Free", "Pro yearly", "Studio yearly", "20 Renders"];

function checkoutHref(plan: string) {
  return `/api/pay/checkout?plan=${plan}`;
}

export default function PricingPage() {
  const t = uiStringsFor(siteConfig.language);
  const c = sanitizePageContent(rawContent as unknown as PageContent);
  const [period, setPeriod] = useState<"month" | "year">("month");

  // checkout_completed (owner-accounts.md): every upgrade CTA leads here, so
  // the completion check lives on the page the checkout returns to.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "complete") {
      track("checkout_completed", {
        tier: params.get("tier") ?? undefined,
        session: params.get("session_id") ?? undefined,
      });
    }
  }, []);

  const plans = c.sections.find((s) => s.id === "plans");
  const compare = c.sections.find((s) => s.id === "compare");
  const trust = c.sections.find((s) => s.id === "trust");
  const items = (plans?.items ?? []) as PlanItem[];

  const tierCard = (item: PlanItem, recommended: boolean) => {
    const checkout = CHECKOUT_BY_TITLE[item.title];
    const isFree = item.title === "Free";
    return (
      <article
        key={item.title}
        className={`mm-tier${recommended ? " is-recommended" : ""}`}
        data-plan={checkout ? checkout.plan : "free"}
      >
        {recommended && <p className="mm-tier-flag">Recommended</p>}
        <h3 className="mm-tier-name">{item.title}</h3>
        <p className="mm-tier-body">{richText(item.body)}</p>
        {isFree ? (
          <Link className="mm-secondary mm-tier-cta" href="/">
            Start mixing free
          </Link>
        ) : (
          <a
            className="mm-primary mm-tier-cta"
            href={checkoutHref(checkout.plan)}
            data-shipsite-checkout
            data-product={checkout.plan}
          >
            {checkout.label}
          </a>
        )}
      </article>
    );
  };

  const tierGroup = (titles: string[], hidden: boolean) => {
    const recommendedTitle =
      period === "month" ? "Pro" : "Pro yearly";
    return (
      <div
        className="mm-tiers"
        hidden={hidden}
        aria-hidden={hidden}
        data-period={period === "month" ? "monthly" : "yearly"}
      >
        {titles.map((title) => {
          const item = items.find((i) => i.title === title);
          if (!item) return null;
          return tierCard(item, title === recommendedTitle);
        })}
      </div>
    );
  };

  return (
    <>
      <SiteHeader config={siteConfig} strings={t} />
      <main id="main">
        <div className="container mm-page">
          <h1 className="mm-page-title">{c.h1}</h1>
          <p className="mm-page-lede">{c.heroText}</p>

          <section aria-labelledby="plans-title" id="plans" className="mm-pricing-plans">
            <h2 id="plans-title" className="mm-section-title">{plans?.title ?? "Plans"}</h2>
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
            {/* Both billing sets stay in the HTML; the toggle hides one. */}
            {tierGroup(MONTHLY_TITLES, period !== "month")}
            {tierGroup(YEARLY_TITLES, period !== "year")}
            {compare?.table && (
              <div id={compare.id} className="mm-table-wrap" role="region" aria-label="Plan comparison table" tabIndex={0}>
                <table className="mm-table">
                  {compare.table.caption && <caption>{compare.table.caption}</caption>}
                  <thead>
                    <tr>
                      <th scope="col">Plan</th>
                      {compare.table.columns.map((col) => (
                        <th key={col} scope="col">{col}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {compare.table.rows.map((row) => (
                      <tr key={row.cells[0]}>
                        <th scope="row">{row.cells[0]}</th>
                        {row.cells.slice(1).map((cell, i) => (
                          <td key={i}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {compare?.table?.lastCheckedAt && (
              <p className="mm-smallprint">
                Checked{" "}
                <time dateTime={compare.table.lastCheckedAt}>{compare.table.lastCheckedAt}</time>
              </p>
            )}
            {trust && (
              <p id={trust.id} className="mm-page-body mm-trust-line">{richText(trust.body)}</p>
            )}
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

          <p className="mm-closing">
            <a href="/#mix">Back to the mixer — start blending two songs now</a>
          </p>
        </div>
      </main>
      <SiteFooter config={siteConfig} strings={t} />
    </>
  );
}
