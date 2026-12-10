// Mashup Maker — one copy renderer the pages share.
// Approved copy bodies carry inline markdown links ([text](/path/)); printing
// them as a bare expression shows the brackets. Every frozen prose string goes
// through this helper.

import type { ReactNode } from "react";

const INLINE = /\[([^\]]+)\]\(([^)]+)\)/g;

export function CopyText({ text }: { text: string }): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const start = m.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    parts.push(
      <a key={start} href={m[2]}>
        {m[1]}
      </a>,
    );
    last = start + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
