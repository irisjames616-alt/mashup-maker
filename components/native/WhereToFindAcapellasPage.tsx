import MashupGuidePage from "./MashupGuidePage";
import type { NativeRouteProps } from "./registry";

// Same guide family as /what-is-a-mashup/ and /how-to-mashup-two-songs/:
// identical header, footer, doc layout and CTA rows, with this route's own
// approved content from content/where-to-find-acapellas-for-mashups.json.
export default function WhereToFindAcapellasPage({ route }: NativeRouteProps) {
  return <MashupGuidePage route={route} contentKey={route.contentKey} />;
}
