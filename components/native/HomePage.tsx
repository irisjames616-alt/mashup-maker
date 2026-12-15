import { Fragment } from "react";
import MashupTool from "./MashupTool";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { richText } from "@/lib/rich-text";
import { uiStringsFor } from "@/lib/ui-strings";
import { siteConfig } from "@/lib/site-config";
import type { NativeRouteProps } from "./registry";

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} strings={t} />
      <main id="main">
        <section className="mm-hero">
          <div className="container">
            <h1>{content.h1}</h1>
            {route.lastModified && (
              <p className="mm-last-updated">
                <time dateTime={route.lastModified}>{t.lastUpdated} {route.lastModified}</time>
              </p>
            )}
          </div>
        </section>
        <section className="mm-toolband" id="tool">
          <div className="container">
            <MashupTool strings={t} />
          </div>
          <div className="container">
            <p className="mm-hero-intro">{richText(content.heroText)}</p>
          </div>
        </section>
        <div className="mm-sections">
          {content.sections.map((section) => (
            <Fragment key={section.id}>
            {section.id === "start-mixing" && content.faq && content.faq.length > 0 && (
              <section className="mm-section" id="faq">
                <div className="container">
                  <h2>FAQ</h2>
                  <div className="mm-section-inner">
                    {content.faq.map((qa) => (
                      <details className="mm-faq-item" key={qa.question}>
                        <summary>{qa.question}</summary>
                        <p>{richText(qa.answer)}</p>
                      </details>
                    ))}
                  </div>
                </div>
              </section>
            )}
            <section className="mm-section" id={section.id}>
              <div className="container">
                <h2>{section.title}</h2>
                <div className="mm-section-inner">
                  <p className="mm-section-body">{richText(section.body)}</p>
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
                  {section.items && (
                    <ul className="mm-points">
                      {section.items.map((item) => (
                        <li key={item.title}>
                          <strong>{item.title}</strong>
                          <span>{richText(item.body)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {section.steps && (
                    <ol className="mm-steps">
                      {section.steps.map((step) => (
                        <li key={step.title}>
                          <strong>{step.title}</strong>
                          <span>{richText(step.body)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {section.table && (
                    <div className="mm-table-wrap">
                    <table className="mm-table">
                      <caption>{section.table.caption}</caption>
                      <thead>
                        <tr>
                          {section.table.columns.map((c) => (
                            <th key={c} scope="col">{c}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {section.table.rows.map((row, i) => (
                          <tr key={i}>
                            {row.cells.map((cell, j) => (
                              <td key={j}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  )}
                </div>
              </div>
            </section>
            </Fragment>
          ))}
          <section className="mm-closing">
            <div className="container">
              <p className="mm-closing-line">{content.description ?? content.h1}</p>
              <a className="mm-closing-link" href="#tool">{content.ctas[0]?.label ?? t.primaryReady}</a>
            </div>
          </section>
        </div>
      </main>
      <SiteFooter config={config} strings={t} />
    </>
  );
}
