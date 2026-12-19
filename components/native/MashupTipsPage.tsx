import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { siteConfig, type Route } from "@/lib/site-config";
import { loadPageContent } from "@/lib/content-loader";
import { richText } from "@/lib/rich-text";
import GuideTable from "./GuideTable";
import Link from "next/link";

// Technique guide page: same family as MashupGuidePage (same header, footer,
// reading column, section and FAQ components) — this page is content, not a
// tool, so it renders the copy agent's words through the shared guide layout.
export default async function MashupTipsPage({
  route,
  contentKey,
}: {
  route: Route;
  contentKey?: string;
}) {
  const t = uiStringsFor(siteConfig.language);
  const c = await loadPageContent(contentKey ?? route.contentKey);
  const primary = c.ctas.find((cta) => cta.primary) ?? c.ctas[0];
  return (
    <>
      <SiteHeader config={siteConfig} strings={t} />
      <main id="main">
        <div className="container mm-doc">
          <h1>{c.h1}</h1>
          {route.lastModified && (
            <p className="mm-last-updated">
              <time dateTime={route.lastModified}>
                {t.lastUpdated} {route.lastModified}
              </time>
            </p>
          )}
          <p className="mm-doc-lede">{richText(c.heroText)}</p>
          {primary && (
            <p className="mm-guide-cta-row">
              <span className="mm-guide-cta-note">{t.gotTwoSongs}</span>
              <Link className="mm-primary" href={primary.href}>
                {primary.label}
              </Link>
            </p>
          )}
          {(c.sections ?? []).map((section) => (
            <section key={section.id} id={section.id} className={`mm-doc-section${section.steps ? " mm-doc-section-wide" : ""}`} aria-labelledby={`doc-${section.id}`}>
              <h2 id={`doc-${section.id}`}>{section.title}</h2>
              {section.body && <p>{richText(section.body)}</p>}
              {section.image && (
                <figure className="mm-section-figure">
                  <img
                    src={typeof section.image === "string" ? section.image : section.image.src}
                    alt={(typeof section.image === "string" ? section.imageAlt : section.image.alt) ?? ""}
                    loading="lazy"
                    width={1200}
                    height={800}
                  />
                </figure>
              )}
              {section.steps && (
                <ol className="mm-doc-steps">
                  {section.steps.map((step) => (
                    <li key={step.title}>
                      <strong>{step.title}</strong>
                      <span>{richText(step.body)}</span>
                    </li>
                  ))}
                </ol>
              )}
              {section.items && (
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
          {c.faq && c.faq.length > 0 && (
            <section className="mm-doc-section" aria-labelledby="doc-faq">
              <h2 id="doc-faq">{t.questionsHeading}</h2>
              {c.faq.map((item) => (
                <details key={item.question} className="mm-faq-item">
                  <summary>{item.question}</summary>
                  <p>{richText(item.answer)}</p>
                </details>
              ))}
            </section>
          )}
        </div>
      </main>
      <SiteFooter config={siteConfig} strings={t} />
    </>
  );
}
