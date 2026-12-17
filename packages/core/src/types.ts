export type SearchMode = 'literal' | 'regex';

export interface LanguageStat {
  language: string;
  files: number;
  bytes: number;
}

export interface RepoStats {
  totalFiles: number;
  totalBytes: number;
  languages: LanguageStat[];
  scannedAt: string;
}

export interface RepoFile {
  relPath: string;
  absPath: string;
  size: number;
  language: string;
}

export interface ScanResult {
  root: string;
  files: RepoFile[];
  stats: RepoStats;
}

export interface SearchOptions {
  pattern: string;
  mode: SearchMode;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  language?: string;
  pathFilter?: string;
  contextLines?: number;
  maxResults?: number;
}

export interface SearchMatch {
  path: string;
  line: number;
  column: number;
  lineText: string;
  matchText: string;
  contextBefore: string[];
  contextAfter: string[];
}

export interface SearchResult {
  matches: SearchMatch[];
  totalMatches: number;
  filesScanned: number;
  filesMatched: number;
  truncated: boolean;
  elapsedMs: number;
}
