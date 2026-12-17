import type { ReactNode } from 'react';

interface HighlightedLineProps {
  line: string;
  matchText: string;
  column: number;
}

export function HighlightedLine({ line, matchText, column }: HighlightedLineProps): ReactNode {
  if (!matchText) {
    return <>{line}</>;
  }

  let start = Math.max(0, column - 1);
  let end = start + matchText.length;
  if (line.slice(start, end) !== matchText) {
    const found = line.indexOf(matchText);
    if (found === -1) {
      return <>{line}</>;
    }
    start = found;
    end = found + matchText.length;
  }

  return (
    <>
      {line.slice(0, start)}
      <mark className="match-highlight">{line.slice(start, end)}</mark>
      {line.slice(end)}
    </>
  );
}
