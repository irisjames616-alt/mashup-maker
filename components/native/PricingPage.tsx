// Pricing: tiers side by side, comparison table, FAQ. No checkout control
// while the site launches free first — plans read as what is coming.
import { Container, Section, Cards, Points } from "@/components/Layout";
import { CopyText } from "@/components/copy";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";

type Props = { route: Route; content: PageContent; config: SiteConfig };
type TableSpec = {
  caption?: string;
  columns: readonly string[];
  rows: readonly { cells: readonly string[] }[];
};
type SectionWithTable = { table?: TableSpec };

export default function PricingPage({ route, content, config }: Props) {
  const strings = uiStringsFor(config.language ?? "en");
  const contentSections = content.sections ?? [];
  const plans = contentSections.find((s) => s.id === "plans");
  const rest = contentSections.filter((s) => s.id !== "plans");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Container>
          <Section id="top" title={content.h1 ?? content.title ?? ""} lead={content.heroText} level={1}>
            {plans ? (
              <div id="plans">
                <h2>{plans.title}</h2>
                {plans.body ? <p className="lead"><CopyText text={plans.body} /></p> : null}
                <Cards>
                  {plans.items?.map((item) => (
                    <article className="plan-card" key={item.title}>
                      <h3>{item.title}</h3>
                      <p><CopyText text={item.body ?? ""} /></p>
                    </article>
                  ))}
                </Cards>
                <p className="pricing-note"><CopyText text="Checkout for these plans opens soon. The free mixer needs no plan and runs entirely in your browser." /></p>
              </div>
            ) : null}
            {rest.map((section) => {
              const table = (section as SectionWithTable).table;
              return (
                <Section key={section.id} id={section.id} title={section.title} level={2}>
                  {section.body ? <p className="doc-body"><CopyText text={section.body} /></p> : null}
                  {section.items ? <Points items={section.items} /> : null}
                  {table ? (
                    <table className="compare-table">
                      {table.caption ? <caption>{table.caption}</caption> : null}
                      <thead>
                        <tr>{table.columns.map((cell) => <th key={cell}>{cell}</th>)}</tr>
                      </thead>
                      <tbody>
                        {table.rows.map((row) => (
                          <tr key={row.cells.join("|")}>
                            {row.cells.map((cell, i) => (i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i}><CopyText text={cell} /></td>))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                </Section>
              );
            })}
            {content.faq?.length ? (
              <Section id="pricing-faq" title={strings.faqHeading} level={2}>
                {content.faq.map((item) => (
                  <details key={item.question}>
                    <summary>{item.question}</summary>
                    <p className="doc-body"><CopyText text={item.answer} /></p>
                  </details>
                ))}
              </Section>
            ) : null}
          </Section>
        </Container>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
