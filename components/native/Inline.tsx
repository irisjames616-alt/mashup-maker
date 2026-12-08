import type { ReactNode } from "react";

// Renders the approved copy's inline markdown — [text](href) links and
// ~~struck~~ prices — without a markdown dependency.
export function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)|~~([^~]+)~~/g;
  let last = 0;
  let key = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      parts.push(
        <a key={key++} href={m[2]}>
          {m[1]}
        </a>,
      );
    } else {
      parts.push(<s key={key++}>{m[3]}</s>);
    }
    last = re.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}
