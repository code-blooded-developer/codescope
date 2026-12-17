import { findNeedle, type SearchConfig } from './search';

export function handleRequest(query: string): string {
  const config: SearchConfig = { query, caseSensitive: false };
  const position = findNeedle('alpha beta needle', config);
  return position >= 0 ? `found at ${position}` : 'not found';
}

export function handleStats(paths: string[]): { total: number; first: string | undefined } {
  return { total: paths.length, first: paths[0] };
}
