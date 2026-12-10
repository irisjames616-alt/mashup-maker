// Mashup Maker — home page: the mixer tool is the first screen.

import { Section, Points, Closing } from "@/components/Layout";
import { CopyText } from "@/components/copy";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import MixDesk from "./MixDesk";
import { uiStringsFor } from "@/lib/ui-strings";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type Props = { route: Route; content: PageContent; config: SiteConfig };

const ENTRY_OFFER = {
  id: "cloud-entry",
  tierId: "pack-20",
  button: "20 cloud renders — $6",
  terms: "One-off pack. Pro is $9/month with 40 renders, Studio $19/month with 120.",
  href: "/api/pay/checkout?plan=pack-20",
};

export default function HomePage({ route, content, config }: Props) {
  const strings = uiStringsFor(config.language ?? "en");
  const first = content.sections?.[0];
  const rest = (content.sections ?? []).slice(1);
  const toolId = "mixer";
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        {/* First screen: headline and one sentence on the left, the mixer on the right two-thirds. */}
        <Section id="tool" title={strings.mixTitle} className="home-first">
          <div className="home-first-grid">
            <div className="home-lede">
              <h1>{content.h1}</h1>
              <p className="home-hero">
                {content.heroText ? <CopyText text={content.heroText} /> : null}
              </p>
            </div>
            <div className="home-desk" id={toolId}>
              <MixDesk strings={strings} offer={ENTRY_OFFER} lang={config.language} />
            </div>
          </div>
        </Section>

        {first ? (
          <Section id={first.id} title={first.title}>
            <Points items={first.items ?? []} />
            {first.body ? (
              <p className="lead">
                <CopyText text={first.body} />
              </p>
            ) : null}
          </Section>
        ) : null}

        {rest.map((section) =>
          section.id === "closing-echo" ? (
            <Closing
              key={section.id}
              id={section.id}
              title={section.title}
              line={section.body ? <CopyText text={section.body} /> : undefined}
              action={<a className="btn btn-primary" href={`#${toolId}`}>{strings.startReady}</a>}
            />
          ) : (
            <Section key={section.id} id={section.id} title={section.title}>
              {section.steps ? (
                <ol className="ss-steps">
                  {section.steps.map((step: { title: string; body?: string }) => (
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
              {section.body ? (
                <p className="lead">
                  <CopyText text={section.body} />
                </p>
              ) : null}
              {section.items ? <Points items={section.items} /> : null}
              {section.id === "how-it-works" ? (
                <p>
                  <a className="link-quiet" href={`#${toolId}`}>
                    {strings.startReady}
                  </a>
                </p>
              ) : null}
            </Section>
          ),
        )}

        {content.faq?.length ? (
          <Section title="Questions about the mixer">
            <dl className="ss-faq">
              {content.faq.map((qa: { question: string; answer: string }) => (
                <div key={qa.question} className="ss-faq-item">
                  <dt>
                    <h3>{qa.question}</h3>
                  </dt>
                  <dd>{qa.answer}</dd>
                </div>
              ))}
            </dl>
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
