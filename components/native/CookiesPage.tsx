import LegalDoc from "@/components/site/LegalDoc";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

type Props = { route: Route; content: PageContent; config: SiteConfig };

export default function CookiesPage({ route, content, config }: Props) {
  return <LegalDoc route={route} content={content} config={config} />;
}
