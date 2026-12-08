import Link from "next/link";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import MashupMakerTool from "./MashupMakerTool";
import { Inline } from "./Inline";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "./registry";

export default function HomePage({ content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="mm-shell mm-hero">
          <h1>{content.h1}</h1>
          <p className="mm-hero-lede"><Inline text={content.heroText} /></p>
          <div className="mm-hero-ctas">
            {(content.ctas ?? []).map((cta) => (
              <Link
                key={cta.href + cta.label}
                href={cta.href}
                className={cta.primary ? "mm-btn mm-btn-primary" : "mm-btn mm-btn-secondary"}
              >
                {cta.label}
              </Link>
            ))}
          </div>
          <MashupMakerTool strings={t} />
        </div>

        {content.sections.map((section) => {
          if (section.steps?.length) {
            return (
              <section key={section.id} id={section.id} className="mm-section" aria-labelledby={`s-${section.id}`}>
                <div className="mm-shell">
                  <h2 id={`s-${section.id}`}>{section.title}</h2>
                  {section.body ? <p className="mm-section-lede"><Inline text={section.body} /></p> : null}
                  <ol className="mm-steps">
                    {section.steps.map((step) => (
                      <li key={step.title} className="mm-step">
                        <span className="mm-step-num" aria-hidden="true">
                          {section.steps!.indexOf(step) + 1}
                        </span>
                        <div>
                          <h3>{step.title}</h3>
                          <p><Inline text={step.body} /></p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            );
          }
          if (section.items?.length) {
            return (
              <section key={section.id} id={section.id} className="mm-section" aria-labelledby={`s-${section.id}`}>
                <div className="mm-shell">
                  <h2 id={`s-${section.id}`}>{section.title}</h2>
                  {section.body ? <p className="mm-section-lede"><Inline text={section.body} /></p> : null}
                  <div className="mm-cards">
                    {section.items.map((item) => (
                      <div key={item.title} className="mm-card">
                        <h3>{item.title}</h3>
                        <p><Inline text={item.body} /></p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          }
          return (
            <section key={section.id} id={section.id} className="mm-section" aria-labelledby={`s-${section.id}`}>
              <div className="mm-shell">
                <div className="mm-closing">
                  <h2 id={`s-${section.id}`}>{section.title}</h2>
                  {section.body ? <p><Inline text={section.body} /></p> : null}
                  <p style={{ marginTop: 20 }}>
                    <Link href="/#tool" className="mm-btn mm-btn-primary">
                      {t.primaryCta}
                    </Link>
                  </p>
                </div>
              </div>
            </section>
          );
        })}

        {content.faq?.length ? (
          <section className="mm-section" aria-labelledby="home-faq">
            <div className="mm-shell">
              <h2 id="home-faq">{t.faqHeading}</h2>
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
