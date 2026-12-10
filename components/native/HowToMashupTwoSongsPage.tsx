// The guide: a short answer first, then the six steps, then back to the tool.
// It links to the mixer rather than carrying it again.
import { Container, Section } from "@/components/Layout";
import { CopyText } from "@/components/copy";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";

type Props = { route: Route; content: PageContent; config: SiteConfig };

export default function HowToMashupTwoSongsPage({ route, content, config }: Props) {
  const strings = uiStringsFor(config.language ?? "en");
  const sections = content.sections ?? [];
  const answer = sections.find((s) => s.id === "answer");
  const steps = sections.find((s) => s.id === "steps");
  const rest = sections.filter((s) => s.id !== "answer" && s.id !== "steps");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Container>
          <Section id="top" title={content.h1 ?? content.title ?? ""} lead={content.heroText} level={1}>
            {answer ? (
              <Section id="answer" title={answer.title} level={2}>
                {answer.body ? <p className="doc-body"><CopyText text={answer.body} /></p> : null}
                {answer.items ? <p className="doc-body"><CopyText text={answer.items.map((i) => `- ${i.title}: ${i.body ?? ""}`).join("\n")} /></p> : null}
              </Section>
            ) : null}
            {steps?.steps ? (
              <Section id="steps" title={steps.title} level={2}>
                {steps.body ? <p className="lead"><CopyText text={steps.body} /></p> : null}
                <ol className="guide-steps">
                  {steps.steps.map((step) => (
                    <li key={step.title}>
                      <h3>{step.title}</h3>
                      {step.body ? <p><CopyText text={step.body} /></p> : null}
                    </li>
                  ))}
                </ol>
              </Section>
            ) : null}
            {rest.map((section) => (
              <Section key={section.id} id={section.id} title={section.title} level={2}>
                {section.body ? <p className="doc-body"><CopyText text={section.body} /></p> : null}
              </Section>
            ))}
            {content.faq?.length ? (
              <Section id="guide-faq" title={strings.faqHeading} level={2}>
                {content.faq.map((item) => (
                  <details key={item.question}>
                    <summary>{item.question}</summary>
                    <p className="doc-body"><CopyText text={item.answer} /></p>
                  </details>
                ))}
              </Section>
            ) : null}
            <p>
              <a className="link-quiet" href="/">
                Open the mixer and make your first mashup
              </a>
            </p>
          </Section>
        </Container>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
