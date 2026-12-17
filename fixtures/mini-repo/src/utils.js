/**
 * Format a search result as a readable line.
 * A needle can hide in any haystack.
 */
export function formatResult(path, lineNumber, text) {
  return `${path}:${lineNumber}: ${text}`;
}
