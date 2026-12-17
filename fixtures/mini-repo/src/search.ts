export interface SearchConfig {
  query: string;
  caseSensitive: boolean;
}

// Find the first literal needle in a single line of text.
export function findNeedle(line: string, config: SearchConfig): number {
  const haystack = config.caseSensitive ? line : line.toLowerCase();
  const needle = config.caseSensitive ? config.query : config.query.toLowerCase();
  return haystack.indexOf(needle);
}

export const needlepointLabel = 'needlepoint';
export const haystackMessage = 'a needle in a haystack';
