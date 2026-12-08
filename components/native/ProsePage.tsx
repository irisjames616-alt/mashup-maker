import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Inline } from "./Inline";
import type { NativeRouteProps } from "./registry";

// Shared skeleton for the legal/prose pages: h1, optional hero line, the
// approved sections in order, optional FAQ. Each route keeps its own thin
// component file so the registry names the page it mounts.
export function ProsePage({ content, config }: NativeRouteProps) {
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="mm-shell mm-hero">
          <h1>{content.h1}</h1>
          {content.heroText ? <p className="mm-hero-lede"><Inline text={content.heroText} /></p> : null}
        </div>
        <article className="mm-shell mm-section mm-prose">
          {content.sections.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`s-${section.id}`} style={{ marginBottom: 40 }}>
              <h2 id={`s-${section.id}`}>{section.title}</h2>
              {section.body ? (
                <p style={{ maxWidth: "74ch" }}>
                  <Inline text={section.body} />
                </p>
              ) : null}
              {section.items?.length ? (
                <ul style={{ maxWidth: "74ch", display: "grid", gap: 10 }}>
                  {section.items.map((item) => (
                    <li key={item.title}>
                      <strong>{item.title}</strong> — <Inline text={item.body} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
