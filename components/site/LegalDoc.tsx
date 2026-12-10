import { Container, Section } from "@/components/Layout";
import { CopyText } from "@/components/copy";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type Props = { route: Route; content: PageContent; config: SiteConfig };

type WithSchema = { schema?: { dateModified?: string } };

// One legal-article layout: title, lede, dated sections, nothing decorative.
// Legal pages share it because their drafts draw the same article shape.
export default function LegalDoc({ route, content, config }: Props) {
  const schema = (content as unknown as WithSchema).schema;
  const updated = schema?.dateModified;
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Container>
          <Section id="top" title={content.h1 ?? content.title ?? ""} lead={content.heroText} level={1}>
            {updated ? (
              <p className="doc-updated">
                Updated <time dateTime={updated}>{updated}</time>
              </p>
            ) : null}
            {(content.sections ?? []).map((section) => (
              <Section key={section.id} id={section.id} title={section.title} level={2}>
                {section.body ? (
                  <p className="doc-body">
                    <CopyText text={section.body} />
                  </p>
                ) : null}
                {section.items ? <p className="doc-body"><CopyText text={section.items.map((i) => `- ${i.title}: ${i.body ?? ""}`).join("\n")} /></p> : null}
              </Section>
            ))}
          </Section>
        </Container>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
