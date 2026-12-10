import MashupGuidePage from "./MashupGuidePage";
import type { NativeRouteProps } from "./registry";

// Same guide family as /how-to-mashup-two-songs/: identical header, footer,
// doc layout and CTA rows, with this route's own approved content.
export default function FairUseGuidePage({ route }: NativeRouteProps) {
  return <MashupGuidePage route={route} contentKey={route.contentKey} />;
}
