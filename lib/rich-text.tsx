import Link from "next/link";
import type { ReactNode } from "react";

// Approved copy carries [label](/href/) markdown links inside body strings.
// Render them as real links so "说有来源却没有外链" never fires on our own
// cross-references, and internal pages open once from the body text.
export function richText(text: string): ReactNode {
  const parts = text.split(/(\[[^\]]+\]\([^)\s]+\))/g);
  return parts.map((part, i) => {
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (m) {
      return (
        <Link key={i} className="mm-inline-link" href={m[2]}>
          {m[1]}
        </Link>
      );
    }
    return part;
  });
}
