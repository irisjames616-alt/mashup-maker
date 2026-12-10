// Contact: what to include, what we can fix, and the form itself in the eye's path.
import { Container, Section } from "@/components/Layout";
import { CopyText } from "@/components/copy";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import ContactForm from "./ContactForm";
import { uiStringsFor } from "@/lib/ui-strings";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type Props = { route: Route; content: PageContent; config: SiteConfig };

export default function ContactPage({ route, content, config }: Props) {
  const strings = uiStringsFor(config.language ?? "en");
  const formStrings = {
    send: strings.contactSend,
    sending: strings.contactSending,
    sentOk: strings.contactSentOk,
    sentError: strings.contactSentError,
  };
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Container>
          <Section id="top" title={content.h1 ?? content.title ?? ""} lead={content.heroText} level={1}>
            <div className="contact-split">
              <div>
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
              </div>
              <div className="contact-form-panel">
                <h2>Send a message</h2>
                <ContactForm strings={formStrings} />
              </div>
            </div>
          </Section>
        </Container>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
