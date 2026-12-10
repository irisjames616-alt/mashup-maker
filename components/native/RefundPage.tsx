// Refunds and billing help: a triage page — steps first, timing, then the form.
import { Container, Section } from "@/components/Layout";
import { CopyText } from "@/components/copy";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type Props = { route: Route; content: PageContent; config: SiteConfig };

export default function RefundPage({ route, content, config }: Props) {
  const steps = (content.sections ?? []).find((s) => s.id === "steps");
  const rest = (content.sections ?? []).filter((s) => s.id !== "steps");
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Container>
          <Section id="top" title={content.h1 ?? content.title ?? ""} lead={content.heroText} level={1}>
            {steps?.steps ? (
              <ol className="refund-steps">
                {steps.steps.map((step) => (
                  <li key={step.title}>
                    <strong>{step.title}</strong>
                    {step.body ? (
                      <p>
                        <CopyText text={step.body} />
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            ) : null}
            {rest.map((section) => (
              <Section key={section.id} id={section.id} title={section.title} level={2}>
                {section.body ? (
                  <p className="doc-body">
                    <CopyText text={section.body} />
                  </p>
                ) : null}
              </Section>
            ))}
            <p>
              <CopyText text="Still stuck after these steps? Write to us on the [contact page](/contact/) — include the email you paid with and the date of the charge." />
            </p>
          </Section>
        </Container>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
