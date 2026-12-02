import type { ReactNode } from "react";

// Approved copy carries a little markdown: [label](href) links and **bold**.
// Every page renders prose strings through this one shared helper, so the
// brackets never print as visible text and the links stay real links.
export function renderCopy(text: string): ReactNode {
  const nodes: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      nodes.push(
        <a key={`link-${index}`} href={match[2]}>
          {match[1]}
        </a>
      );
    } else {
      nodes.push(<strong key={`strong-${index}`}>{match[3]}</strong>);
    }
    index += 1;
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}
