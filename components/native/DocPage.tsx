import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import { loadPageContent } from "@/lib/content-loader";
import { richText } from "@/lib/rich-text";

// A legal/document page: reading column, the page's sections in order,
// its FAQ as details. Each route gets its own thin file (PrivacyPage etc.)
// so the registry imports a default export per route.
export default async function DocPage({ contentKey }: { contentKey: string }) {
  const t = uiStringsFor(siteConfig.language);
  const c = await loadPageContent(contentKey);
  return (
    <>
      <SiteHeader config={siteConfig} strings={t} />
      <main id="main">
        <div className="container mm-doc">
          <h1>{c.h1}</h1>
          <p className="mm-doc-lede">{c.heroText}</p>
          {(c.sections ?? []).map((section) => (
            <section key={section.id} id={section.id} className="mm-doc-section" aria-labelledby={`doc-${section.id}`}>
              <h2 id={`doc-${section.id}`}>{section.title}</h2>
              {section.body && <p>{richText(section.body)}</p>}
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
