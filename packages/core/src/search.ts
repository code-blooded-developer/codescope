import { promises as fs } from 'node:fs';
import type { RepoFile, SearchMatch, SearchOptions, SearchResult } from './types.js';

export class SearchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SearchError';
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isWordChar(value: string | undefined): boolean {
  return value !== undefined && /[A-Za-z0-9_]/.test(value);
}

function globToPathRegExp(glob: string): RegExp {
  let out = '';
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i]!;
    if (char === '*') {
      if (glob[i + 1] === '*' && glob[i + 2] === '/') {
        out += '(?:.*/)?';
        i += 2;
      } else if (glob[i + 1] === '*') {
        out += '.*';
        i += 1;
      } else {
        out += '[^/]*';
      }
    } else if (char === '?') {
      out += '[^/]';
    } else {
      out += char.replace(/[.+^${}()|\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${out}$`);
}

function matchesPathFilter(relPath: string, filter: string | undefined): boolean {
  if (!filter || !filter.trim()) {
    return true;
  }
  const trimmed = filter.trim();
  if (/[*?]/.test(trimmed)) {
    const regex = globToPathRegExp(trimmed.replace(/^\/+/, ''));
    return regex.test(relPath);
  }
  return relPath.toLowerCase().includes(trimmed.toLowerCase());
}

interface LineMatch {
  index: number;
  text: string;
}

function findLiteralMatch(
  line: string,
  pattern: string,
  caseSensitive: boolean,
  wholeWord: boolean
): LineMatch | null {
  const haystack = caseSensitive ? line : line.toLowerCase();
  const needle = caseSensitive ? pattern : pattern.toLowerCase();
  if (!needle) {
    return null;
  }

  let fromIndex = 0;
  while (fromIndex <= haystack.length) {
    const index = haystack.indexOf(needle, fromIndex);
    if (index === -1) {
      return null;
    }
    if (!wholeWord) {
      return { index, text: line.slice(index, index + needle.length) };
    }
    const before = index > 0 ? line[index - 1] : undefined;
    const after = index + needle.length < line.length ? line[index + needle.length] : undefined;
    if (!isWordChar(before) && !isWordChar(after)) {
      return { index, text: line.slice(index, index + needle.length) };
    }
    fromIndex = index + 1;
  }
  return null;
}

export function buildSearchRegExp(options: SearchOptions): RegExp | null {
  const flags = options.caseSensitive ? '' : 'i';
  if (options.mode === 'literal') {
    return null;
  }

  const source = options.wholeWord ? `\\b(?:${options.pattern})\\b` : options.pattern;
  try {
    return new RegExp(source, flags);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid regular expression';
    throw new SearchError(`Invalid regular expression: ${message}`);
  }
}

export async function searchFiles(
  files: RepoFile[],
  options: SearchOptions
): Promise<SearchResult> {
  const startedAt = performance.now();

  if (!options.pattern) {
    throw new SearchError('Search query cannot be empty.');
  }

  const caseSensitive = options.caseSensitive === true;
  const wholeWord = options.wholeWord === true;
  const contextLines = Math.min(Math.max(Math.floor(options.contextLines ?? 1), 0), 10);
  const maxResults = Math.min(Math.max(Math.floor(options.maxResults ?? 500), 1), 5000);

  const regex = buildSearchRegExp(options);
  const matches: SearchMatch[] = [];
  const matchedFiles = new Set<string>();
  let totalMatches = 0;
  let filesScanned = 0;

  const candidates = files.filter((file) => {
    if (options.language && options.language !== 'all' && file.language !== options.language) {
      return false;
    }
    return matchesPathFilter(file.relPath, options.pathFilter);
  });

  for (const file of candidates) {
    let content: string;
    try {
      content = await fs.readFile(file.absPath, 'utf8');
    } catch {
      continue;
    }
    filesScanned += 1;
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]!;
      let found: LineMatch | null = null;

      if (options.mode === 'literal') {
        found = findLiteralMatch(line, options.pattern, caseSensitive, wholeWord);
      } else if (regex) {
        try {
          const execResult = regex.exec(line);
          if (execResult && execResult.index !== undefined) {
            found = {
              index: execResult.index,
              text: execResult[0]
            };
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Regex execution failed';
          throw new SearchError(`Regex execution failed: ${message}`);
        }
      }

      if (!found) {
        continue;
      }

      totalMatches += 1;
      matchedFiles.add(file.relPath);

      if (matches.length < maxResults) {
        matches.push({
          path: file.relPath,
          line: i + 1,
          column: found.index + 1,
          lineText: line,
          matchText: found.text,
          contextBefore: lines.slice(Math.max(0, i - contextLines), i),
          contextAfter: lines.slice(i + 1, Math.min(lines.length, i + 1 + contextLines))
        });
      }
    }
  }

  return {
    matches,
    totalMatches,
    filesScanned,
    filesMatched: matchedFiles.size,
    truncated: totalMatches > matches.length,
    elapsedMs: Math.round((performance.now() - startedAt) * 100) / 100
  };
}

export { escapeRegExp };
