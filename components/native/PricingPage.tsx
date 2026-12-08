import Link from "next/link";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Inline } from "./Inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

export default function PricingPage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  // Sales are paused for this build (publicSalesAllowed false, free first):
  // only informational CTAs render — never a checkout link.
  const ctas = (content.ctas ?? []).filter((cta) => !cta.href.startsWith("/api/pay/"));
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="mm-shell mm-hero">
          <h1>{content.h1}</h1>
          {content.heroText ? <p className="mm-hero-lede"><Inline text={content.heroText} /></p> : null}
          {ctas.length ? (
            <div className="mm-hero-ctas">
              {ctas.map((cta) => (
                <Link
                  key={cta.href + cta.label}
                  href={cta.href}
                  className={cta.primary ? "mm-btn mm-btn-primary" : "mm-btn mm-btn-secondary"}
                >
                  {cta.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>

        {content.sections.map((section) => (
          <section key={section.id} id={section.id} className="mm-section" aria-labelledby={`s-${section.id}`}>
            <div className="mm-shell">
              <h2 id={`s-${section.id}`}>{section.title}</h2>
              {section.body ? <p className="mm-section-lede"><Inline text={section.body} /></p> : null}
              {section.items?.length ? (
                <div className="mm-price-grid">
                  {section.items.map((item) => (
                    <div key={item.title} className="mm-price-card">
                      <span className="mm-price-name">{item.title}</span>
                      <p><Inline text={item.body} /></p>
                    </div>
                  ))}
                </div>
              ) : null}
              {section.table ? (
                <>
                  <div style={{ overflowX: "auto" }}>
                    <table>
                      <caption className="mm-price-note" style={{ captionSide: "top", textAlign: "left" }}>
                        {section.table.caption}
                      </caption>
                      <thead>
                        <tr>
                          {section.table.columns.map((col) => (
                            <th key={col} scope="col">{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {section.table.rows.map((row) => (
                          <tr key={row.cells.join("|")}>
                            {row.cells.map((cell, i) => (
                              <td key={i}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {section.table.lastCheckedAt ? (
                    <p className="mm-price-note">
                      <time dateTime={section.table.lastCheckedAt}>
                        Prices checked {section.table.lastCheckedAt}
                      </time>
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          </section>
        ))}

        {content.faq?.length ? (
          <section className="mm-section" aria-labelledby="pricing-faq">
            <div className="mm-shell">
              <h2 id="pricing-faq">{t.faqHeading}</h2>
              <div className="mm-faq">
                {content.faq.map((qa) => (
                  <details key={qa.question}>
                    <summary>{qa.question}</summary>
                    <p><Inline text={qa.answer} /></p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
