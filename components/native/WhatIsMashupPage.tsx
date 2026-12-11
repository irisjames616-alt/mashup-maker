import MashupGuidePage from "./MashupGuidePage";
import type { NativeRouteProps } from "./registry";

// Same guide family as /how-to-mashup-two-songs/ and /mashup-copyright-fair-use/:
// identical header, footer, doc layout and CTA rows, with this route's own
// approved content from content/what-is-a-mashup.json.
export default function WhatIsMashupPage({ route }: NativeRouteProps) {
  return <MashupGuidePage route={route} contentKey={route.contentKey} />;
}
